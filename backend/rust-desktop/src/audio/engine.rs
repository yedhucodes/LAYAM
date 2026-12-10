use anyhow::{Context, Result};
use biquad::{Biquad, Coefficients, DirectForm1, ToHertz, Type, Q_BUTTERWORTH_F32};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use ringbuf::{
    traits::{Consumer, Observer, Producer, Split},
    HeapRb,
};
use rustfft::{num_complex::Complex, FftPlanner};
use serde::Serialize;
use std::{
    collections::HashSet,
    fs::File,
    path::Path,
    sync::{
        atomic::{AtomicBool, AtomicI64, AtomicU32, AtomicU64, Ordering},
        Arc,
    },
    thread,
    time::{Duration, Instant},
};
use symphonia::core::{
    audio::SampleBuffer,
    codecs::DecoderOptions,
    formats::{FormatOptions, SeekMode, SeekTo},
    io::MediaSourceStream,
    meta::MetadataOptions,
    probe::Hint,
    units::Time,
};
use tauri::{AppHandle, Emitter};

const EQ_FREQS_HZ: [f32; 10] = [
    32.0, 64.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputDeviceInfo {
    pub id: String,
    pub name: String,
    pub backend: String,
    pub max_sample_rate_hz: u32,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDiagnostics {
    pub generation_id: u64,
    pub open_ms: u64,
    pub decoder_ms: u64,
    pub device_ms: u64,
    pub first_frame_ms: u64,
    pub ring_ready_ms: u64,
    pub first_non_silent_cb_ms: u64,
    pub underruns: u64,
    pub overruns: u64,
    pub input_rate_hz: u32,
    pub output_rate_hz: u32,
    pub output_channels: u16,
    pub actual_mode: String,
}

pub struct EqBank {
    pub enabled: bool,
    pub gains_db: [f32; 10],
    filters_l: Vec<DirectForm1<f32>>,
    filters_r: Vec<DirectForm1<f32>>,
    sample_rate: f32,
}

impl EqBank {
    pub fn new(sample_rate: f32) -> Self {
        let mut bank = Self {
            enabled: true,
            gains_db: [0.0; 10],
            filters_l: Vec::with_capacity(10),
            filters_r: Vec::with_capacity(10),
            sample_rate: sample_rate.max(8000.0),
        };
        bank.rebuild_filters();
        bank
    }

    pub fn set_gains(&mut self, enabled: bool, gains: [f32; 10]) {
        self.enabled = enabled;
        self.gains_db = gains;
        self.rebuild_filters();
    }

    fn rebuild_filters(&mut self) {
        self.filters_l.clear();
        self.filters_r.clear();
        for (i, &freq) in EQ_FREQS_HZ.iter().enumerate() {
            let gain = self.gains_db[i].clamp(-12.0, 12.0);
            let coeffs = Coefficients::<f32>::from_params(
                Type::PeakingEQ(gain),
                self.sample_rate.hz(),
                freq.min(self.sample_rate * 0.45).hz(),
                Q_BUTTERWORTH_F32,
            )
            .unwrap_or_else(|_| {
                Coefficients::<f32>::from_params(
                    Type::PeakingEQ(0.0),
                    48000.0.hz(),
                    1000.0.hz(),
                    Q_BUTTERWORTH_F32,
                )
                .unwrap()
            });
            self.filters_l.push(DirectForm1::<f32>::new(coeffs));
            self.filters_r.push(DirectForm1::<f32>::new(coeffs));
        }
    }

    #[inline]
    pub fn process_stereo(&mut self, left: f32, right: f32) -> (f32, f32) {
        if !self.enabled {
            return (left, right);
        }
        let mut l = left;
        let mut r = right;
        for f in &mut self.filters_l {
            l = f.run(l);
        }
        for f in &mut self.filters_r {
            r = f.run(r);
        }
        (l, r)
    }
}

pub fn resolve_actual_mode(wasapi_exclusive: bool, exclusive_configured: bool) -> String {
    if exclusive_configured {
        "WASAPI Exclusive".to_string()
    } else if wasapi_exclusive {
        "WASAPI Shared (Fallback)".to_string()
    } else {
        "WASAPI Shared".to_string()
    }
}

fn device_max_sample_rate(device: &cpal::Device) -> u32 {
    if let Ok(ranges) = device.supported_output_configs() {
        let max_rate = ranges.map(|r| r.max_sample_rate().0).max();
        if let Some(rate) = max_rate {
            return rate;
        }
    }
    device
        .default_output_config()
        .map(|c| c.sample_rate().0)
        .unwrap_or(48_000)
}

pub fn list_output_devices() -> Vec<AudioOutputDeviceInfo> {
    let host = cpal::default_host();
    let default_name = host.default_output_device().and_then(|d| d.name().ok());
    let mut devices = Vec::new();
    let mut seen_ids = HashSet::new();

    if let Ok(iter) = host.output_devices() {
        for (idx, dev) in iter.enumerate() {
            let name = dev
                .name()
                .unwrap_or_else(|_| format!("Output Device {}", idx + 1));
            let id = if seen_ids.insert(name.clone()) {
                name.clone()
            } else {
                let unique = format!("{name} ({})", idx + 1);
                seen_ids.insert(unique.clone());
                unique
            };
            let is_default = default_name
                .as_deref()
                .map(|dn| dn == name)
                .unwrap_or(idx == 0);
            devices.push(AudioOutputDeviceInfo {
                id,
                name,
                backend: "WASAPI Shared".to_string(),
                max_sample_rate_hz: device_max_sample_rate(&dev),
                is_default,
            });
        }
    }

    if devices.is_empty() {
        if let Some(dev) = host.default_output_device() {
            let name = dev
                .name()
                .unwrap_or_else(|_| "System Default Output".to_string());
            devices.push(AudioOutputDeviceInfo {
                id: name.clone(),
                name,
                backend: "WASAPI Shared".to_string(),
                max_sample_rate_hz: device_max_sample_rate(&dev),
                is_default: true,
            });
        }
    }

    devices
}

fn select_output_device(host: &cpal::Host, device_id: Option<&str>) -> Result<cpal::Device> {
    if let Some(req_id) = device_id.map(str::trim).filter(|s| !s.is_empty()) {
        if let Ok(iter) = host.output_devices() {
            let mut seen_ids = HashSet::new();
            for (idx, dev) in iter.enumerate() {
                let name = dev
                    .name()
                    .unwrap_or_else(|_| format!("Output Device {}", idx + 1));
                let unique_id = if seen_ids.insert(name.clone()) {
                    name.clone()
                } else {
                    let unique = format!("{name} ({})", idx + 1);
                    seen_ids.insert(unique.clone());
                    unique
                };
                if unique_id == req_id || name == req_id {
                    return Ok(dev);
                }
            }
        }
    }
    host.default_output_device()
        .context("No Windows WASAPI output device found")
}

pub struct AudioEngine {
    paused: Arc<AtomicBool>,
    generation: Arc<AtomicU64>,
    volume_bits: Arc<AtomicU32>,
    seek_target_ms: Arc<AtomicI64>,
    eq_version: Arc<AtomicU64>,
    eq_enabled: Arc<AtomicBool>,
    eq_gains_bits: Arc<[AtomicU32; 10]>,
}

impl Default for AudioEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl AudioEngine {
    pub fn new() -> Self {
        Self {
            paused: Arc::new(AtomicBool::new(false)),
            generation: Arc::new(AtomicU64::new(0)),
            volume_bits: Arc::new(AtomicU32::new(0.78f32.to_bits())),
            seek_target_ms: Arc::new(AtomicI64::new(-1)),
            eq_version: Arc::new(AtomicU64::new(1)),
            eq_enabled: Arc::new(AtomicBool::new(true)),
            eq_gains_bits: Arc::new(std::array::from_fn(|_| {
                AtomicU32::new(0.0f32.to_bits())
            })),
        }
    }

    pub fn current_generation(&self) -> u64 {
        self.generation.load(Ordering::Acquire)
    }

    pub fn set_paused(&self, paused: bool) {
        self.paused.store(paused, Ordering::Relaxed);
    }

    pub fn set_volume(&self, vol: f32) {
        self.volume_bits
            .store(vol.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
    }

    pub fn seek_seconds(&self, sec: f64) {
        let ms = (sec.max(0.0) * 1000.0) as i64;
        self.seek_target_ms.store(ms, Ordering::Release);
    }

    pub fn set_eq(&self, enabled: bool, gains: [f32; 10]) {
        self.eq_enabled.store(enabled, Ordering::Release);
        for (slot, gain) in self.eq_gains_bits.iter().zip(gains.iter()) {
            slot.store(gain.to_bits(), Ordering::Release);
        }
        self.eq_version.fetch_add(1, Ordering::Release);
    }

    pub fn read_eq_snapshot(&self) -> (bool, [f32; 10]) {
        let enabled = self.eq_enabled.load(Ordering::Acquire);
        let gains = std::array::from_fn(|i| f32::from_bits(self.eq_gains_bits[i].load(Ordering::Acquire)));
        (enabled, gains)
    }

    pub fn stop(&self) {
        self.paused.store(false, Ordering::Relaxed);
        self.seek_target_ms.store(-1, Ordering::Release);
        self.generation.fetch_add(1, Ordering::AcqRel);
    }

    pub fn play_file(
        &self,
        app: AppHandle,
        path: String,
        wasapi_exclusive: bool,
        device_id: Option<String>,
    ) -> Result<()> {
        // Increment generation atomically so any prior decode thread exits immediately
        let session_gen = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
        self.paused.store(false, Ordering::Relaxed);
        self.seek_target_ms.store(-1, Ordering::Release);

        let paused = Arc::clone(&self.paused);
        let generation = Arc::clone(&self.generation);
        let volume_bits = Arc::clone(&self.volume_bits);
        let seek_target_ms = Arc::clone(&self.seek_target_ms);
        let eq_version = Arc::clone(&self.eq_version);
        let eq_enabled = Arc::clone(&self.eq_enabled);
        let eq_gains_bits = Arc::clone(&self.eq_gains_bits);

        thread::spawn(move || {
            if let Err(err) = run_playback_loop(
                app.clone(),
                Path::new(&path),
                wasapi_exclusive,
                device_id.as_deref(),
                session_gen,
                Arc::clone(&generation),
                paused,
                volume_bits,
                seek_target_ms,
                eq_version,
                eq_enabled,
                eq_gains_bits,
            ) {
                if generation.load(Ordering::Acquire) == session_gen {
                    let _ = app.emit("audio:error", serde_json::json!({ "generationId": session_gen, "error": format!("{err}") }));
                }
                eprintln!("Audio playback error: {err:?}");
            }
        });

        Ok(())
    }
}

fn select_output_config(device: &cpal::Device, desired_rate: u32) -> Result<cpal::StreamConfig> {
    if let Ok(ranges) = device.supported_output_configs() {
        let mut fallback: Option<cpal::StreamConfig> = None;
        for range in ranges {
            if range.channels() >= 2 {
                let min_r = range.min_sample_rate().0;
                let max_r = range.max_sample_rate().0;
                if desired_rate >= min_r && desired_rate <= max_r {
                    return Ok(cpal::StreamConfig {
                        channels: 2,
                        sample_rate: cpal::SampleRate(desired_rate),
                        buffer_size: cpal::BufferSize::Default,
                    });
                }
                if fallback.is_none() {
                    let chosen_rate = 48000.clamp(min_r, max_r);
                    fallback = Some(cpal::StreamConfig {
                        channels: 2,
                        sample_rate: cpal::SampleRate(chosen_rate),
                        buffer_size: cpal::BufferSize::Default,
                    });
                }
            }
        }
        if let Some(cfg) = fallback {
            return Ok(cfg);
        }
    }

    let def = device
        .default_output_config()
        .context("No supported Windows audio output config found")?;
    Ok(cpal::StreamConfig {
        channels: def.channels().min(2).max(1),
        sample_rate: def.sample_rate(),
        buffer_size: cpal::BufferSize::Default,
    })
}

#[allow(clippy::too_many_arguments)]
fn run_playback_loop(
    app: AppHandle,
    path: &Path,
    wasapi_exclusive: bool,
    device_id: Option<&str>,
    session_gen: u64,
    generation: Arc<AtomicU64>,
    paused: Arc<AtomicBool>,
    volume_bits: Arc<AtomicU32>,
    seek_target_ms: Arc<AtomicI64>,
    eq_version: Arc<AtomicU64>,
    eq_enabled: Arc<AtomicBool>,
    eq_gains_bits: Arc<[AtomicU32; 10]>,
) -> Result<()> {
    let t0 = Instant::now();
    let file = File::open(path).context("Failed to open audio file")?;
    let open_ms = t0.elapsed().as_millis() as u64;

    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
        .context("Unsupported audio container")?;

    let mut format = probed.format;
    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != symphonia::core::codecs::CODEC_TYPE_NULL)
        .context("No decodable audio track found")?;

    let track_id = track.id;
    let in_rate = track.codec_params.sample_rate.unwrap_or(48000);
    let in_channels = track
        .codec_params
        .channels
        .map(|c| c.count())
        .unwrap_or(2)
        .max(1);

    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .context("Failed to initialize Symphonia decoder")?;
    let decoder_ms = t0.elapsed().as_millis() as u64;

    let host = cpal::default_host();
    let device = select_output_device(&host, device_id)?;
    let out_config = select_output_config(&device, in_rate)?;
    let out_rate = out_config.sample_rate.0;
    let out_channels = out_config.channels as usize;
    let actual_mode = resolve_actual_mode(wasapi_exclusive, false);
    let device_ms = t0.elapsed().as_millis() as u64;

    // Ring buffer capacity defined explicitly in frames (2s of output frames)
    let rb_frames = (out_rate as usize) * 2;
    let rb = HeapRb::<f32>::new(rb_frames * out_channels);
    let (mut producer, mut consumer) = rb.split();

    let underruns = Arc::new(AtomicU64::new(0));
    let first_non_silent_cb_ms = Arc::new(AtomicU64::new(u64::MAX));
    let cpal_paused = Arc::clone(&paused);
    let cpal_vol = Arc::clone(&volume_bits);
    let cpal_underruns = Arc::clone(&underruns);
    let cpal_first_cb = Arc::clone(&first_non_silent_cb_ms);

    let stream = device.build_output_stream(
        &out_config,
        move |data: &mut [f32], _| {
            if cpal_paused.load(Ordering::Relaxed) {
                data.fill(0.0);
                return;
            }
            let vol = f32::from_bits(cpal_vol.load(Ordering::Relaxed));
            let mut missed = false;
            let mut had_non_zero = false;
            for sample in data.iter_mut() {
                match consumer.try_pop() {
                    Some(s) => {
                        let out = s * vol;
                        if out.abs() > 1e-6 {
                            had_non_zero = true;
                        }
                        *sample = out;
                    }
                    None => {
                        *sample = 0.0;
                        missed = true;
                    }
                }
            }
            if had_non_zero && cpal_first_cb.load(Ordering::Relaxed) == u64::MAX {
                let elapsed = t0.elapsed().as_millis() as u64;
                let _ = cpal_first_cb.compare_exchange(
                    u64::MAX,
                    elapsed,
                    Ordering::Relaxed,
                    Ordering::Relaxed,
                );
            }
            if missed {
                cpal_underruns.fetch_add(1, Ordering::Relaxed);
            }
        },
        |err| eprintln!("CPAL stream error: {err}"),
        None,
    )?;

    // Thread-local EQ & reusable buffers (zero per-sample locks or per-packet allocations)
    let mut local_eq = EqBank::new(out_rate as f32);
    let mut seen_eq_ver = 0u64;
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(64);
    let mut fft_ring = vec![Complex { re: 0.0, im: 0.0 }; 64];
    let mut fft_scratch = vec![Complex { re: 0.0, im: 0.0 }; 64];
    let mut reusable_sbuf: Option<SampleBuffer<f32>> = None;
    let mut batch_buf: Vec<f32> = Vec::with_capacity(8192);

    let mut decoded_frames: u64 = 0;
    let mut last_emit_frames: u64 = 0;
    let mut first_frame_ms: Option<u64> = None;
    let mut stream_started = false;
    let prefill_target_samples = ((out_rate as usize) / 8) * out_channels; // ~125 ms
    let mut prefilled_samples = 0usize;
    let mut overruns: u64 = 0;
    let mut reached_eof = false;

    let ratio = (in_rate as f64) / (out_rate as f64);

    while generation.load(Ordering::Acquire) == session_gen {
        let pending_seek = seek_target_ms.swap(-1, Ordering::AcqRel);
        if pending_seek >= 0 {
            let secs = (pending_seek as u64) / 1000;
            let frac = ((pending_seek as u64) % 1000) as f64 / 1000.0;
            if format
                .seek(
                    SeekMode::Accurate,
                    SeekTo::Time {
                        time: Time::new(secs, frac),
                        track_id: Some(track_id),
                    },
                )
                .is_ok()
            {
                decoder.reset();
                decoded_frames = ((pending_seek as f64 / 1000.0) * out_rate as f64) as u64;
                last_emit_frames = decoded_frames;
            }
        }

        let cur_eq_ver = eq_version.load(Ordering::Acquire);
        if cur_eq_ver != seen_eq_ver {
            let enabled = eq_enabled.load(Ordering::Acquire);
            let gains = std::array::from_fn(|i| {
                f32::from_bits(eq_gains_bits[i].load(Ordering::Acquire))
            });
            local_eq.set_gains(enabled, gains);
            seen_eq_ver = cur_eq_ver;
        }

        if paused.load(Ordering::Relaxed) && stream_started {
            thread::sleep(Duration::from_millis(25));
            continue;
        }

        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(_) => {
                reached_eof = true;
                break;
            }
        };
        if packet.track_id() != track_id {
            continue;
        }

        if let Ok(decoded) = decoder.decode(&packet) {
            if first_frame_ms.is_none() {
                first_frame_ms = Some(t0.elapsed().as_millis() as u64);
            }
            let spec = *decoded.spec();
            let needed = decoded.capacity() as u64;
            let sbuf = match reusable_sbuf.as_mut() {
                Some(buf) if (buf.capacity() as u64) >= needed => buf,
                _ => {
                    reusable_sbuf = Some(SampleBuffer::<f32>::new(needed, spec));
                    reusable_sbuf.as_mut().unwrap()
                }
            };
            sbuf.copy_interleaved_ref(decoded);
            let samples = sbuf.samples();
            let in_frames = samples.len() / in_channels;
            if in_frames == 0 {
                continue;
            }

            batch_buf.clear();
            if in_rate == out_rate && in_channels == 2 && out_channels == 2 {
                // 1:1 stereo fast-path (no resampling or channel expansion)
                batch_buf.reserve(in_frames * 2);
                for frame in samples.chunks_exact(2) {
                    let (pl, pr) = local_eq.process_stereo(frame[0], frame[1]);
                    batch_buf.push(pl);
                    batch_buf.push(pr);

                    let fft_slot = (decoded_frames as usize) % 64;
                    fft_ring[fft_slot] = Complex {
                        re: (pl + pr) * 0.5,
                        im: 0.0,
                    };
                    decoded_frames += 1;
                }
            } else {
                let out_frames = if in_rate == out_rate {
                    in_frames
                } else {
                    ((in_frames as f64) / ratio).ceil() as usize
                };

                for of in 0..out_frames {
                    let src_pos = (of as f64) * ratio;
                    let i0 = (src_pos.floor() as usize).min(in_frames - 1);
                    let i1 = (i0 + 1).min(in_frames - 1);
                    let frac = (src_pos - (i0 as f64)) as f32;

                    let l0 = samples[i0 * in_channels];
                    let l1 = samples[i1 * in_channels];
                    let l = l0 + (l1 - l0) * frac;

                    let r = if in_channels > 1 {
                        let r0 = samples[i0 * in_channels + 1];
                        let r1 = samples[i1 * in_channels + 1];
                        r0 + (r1 - r0) * frac
                    } else {
                        l
                    };

                    let (pl, pr) = local_eq.process_stereo(l, r);
                    batch_buf.push(pl);
                    if out_channels > 1 {
                        batch_buf.push(pr);
                    }

                    let fft_slot = (decoded_frames as usize) % 64;
                    fft_ring[fft_slot] = Complex {
                        re: (pl + pr) * 0.5,
                        im: 0.0,
                    };
                    decoded_frames += 1;
                }
            }

            // Batch-push into ring buffer to avoid per-sample spin/sleep
            let mut offset = 0usize;
            while offset < batch_buf.len() {
                if generation.load(Ordering::Acquire) != session_gen {
                    return Ok(());
                }
                let pushed = producer.push_slice(&batch_buf[offset..]);
                offset += pushed;
                prefilled_samples += pushed;

                if !stream_started && prefilled_samples >= prefill_target_samples {
                    stream.play()?;
                    stream_started = true;
                    let ring_ready_ms = t0.elapsed().as_millis() as u64;
                    let cb_ms = first_non_silent_cb_ms.load(Ordering::Relaxed);
                    let _ = app.emit(
                        "audio:diagnostics",
                        AudioDiagnostics {
                            generation_id: session_gen,
                            open_ms,
                            decoder_ms,
                            device_ms,
                            first_frame_ms: first_frame_ms.unwrap_or(ring_ready_ms),
                            ring_ready_ms,
                            first_non_silent_cb_ms: if cb_ms == u64::MAX { ring_ready_ms } else { cb_ms },
                            underruns: underruns.load(Ordering::Relaxed),
                            overruns,
                            input_rate_hz: in_rate,
                            output_rate_hz: out_rate,
                            output_channels: out_channels as u16,
                            actual_mode: actual_mode.clone(),
                        },
                    );
                }

                if offset < batch_buf.len() {
                    overruns += 1;
                    thread::sleep(Duration::from_millis(3));
                }
            }

            if decoded_frames - last_emit_frames >= (out_rate as u64 / 20) {
                last_emit_frames = decoded_frames;
                fft_scratch.copy_from_slice(&fft_ring);
                fft.process(&mut fft_scratch);
                let bins: Vec<f32> = fft_scratch
                    .iter()
                    .take(32)
                    .map(|c| (c.norm() / 16.0).clamp(0.05, 1.0))
                    .collect();
                let _ = app.emit("audio:fft", serde_json::json!({ "generationId": session_gen, "bins": bins }));
                let pos_sec = (decoded_frames as f64) / (out_rate as f64);
                let _ = app.emit("audio:tick", serde_json::json!({ "generationId": session_gen, "positionSec": pos_sec }));
            }
        }
    }

    if reached_eof && generation.load(Ordering::Acquire) == session_gen {
        if !stream_started {
            let _ = stream.play();
        }
        let drain_start = Instant::now();
        while !producer.is_empty()
            && generation.load(Ordering::Acquire) == session_gen
            && drain_start.elapsed() < Duration::from_millis(2200)
        {
            thread::sleep(Duration::from_millis(15));
        }
        if generation.load(Ordering::Acquire) == session_gen {
            let _ = app.emit("audio:ended", serde_json::json!({ "generationId": session_gen }));
        }
    } else if !stream_started && generation.load(Ordering::Acquire) == session_gen {
        let _ = stream.play();
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn eq_bank_clamps_and_processes_stereo_without_panicking() {
        let mut bank = EqBank::new(44100.0);
        bank.set_gains(true, [24.0, -24.0, 0.0, 3.0, 0.0, 0.0, 0.0, 0.0, 0.0, 6.0]);
        let (l, r) = bank.process_stereo(0.25, -0.25);
        assert!(l.is_finite());
        assert!(r.is_finite());
    }

    #[test]
    fn audio_engine_lock_free_eq_and_seek_update_atomically() {
        let engine = AudioEngine::new();
        assert_eq!(engine.current_generation(), 0);
        let initial_ver = engine.eq_version.load(Ordering::Acquire);
        let expected_gains = [-6.0, -3.0, 0.0, 1.5, 3.0, 4.5, 2.0, 0.0, -1.5, 6.0];
        engine.set_eq(false, expected_gains);
        assert_eq!(engine.eq_version.load(Ordering::Acquire), initial_ver + 1);
        let (enabled, actual_gains) = engine.read_eq_snapshot();
        assert!(!enabled);
        assert_eq!(actual_gains, expected_gains);

        engine.seek_seconds(12.5);
        assert_eq!(engine.seek_target_ms.load(Ordering::Acquire), 12500);
    }

    #[test]
    fn audio_engine_stop_increments_generation_and_resets_state() {
        let engine = AudioEngine::new();
        assert_eq!(engine.current_generation(), 0);
        engine.set_paused(true);
        engine.seek_seconds(42.0);
        engine.stop();
        assert_eq!(engine.current_generation(), 1);
        assert!(!engine.paused.load(Ordering::Relaxed));
        assert_eq!(engine.seek_target_ms.load(Ordering::Acquire), -1);
        engine.stop();
        assert_eq!(engine.current_generation(), 2);
    }

    #[test]
    fn list_output_devices_returns_valid_entries() {
        let devices = list_output_devices();
        for dev in &devices {
            assert!(!dev.id.is_empty());
            assert!(!dev.name.is_empty());
            assert!(dev.max_sample_rate_hz > 0);
            assert_eq!(dev.backend, "WASAPI Shared");
        }
        if !devices.is_empty() {
            assert!(devices.iter().any(|d| d.is_default));
        }
    }

    #[test]
    fn resolve_actual_mode_is_truthful() {
        assert_eq!(resolve_actual_mode(false, false), "WASAPI Shared");
        assert_eq!(resolve_actual_mode(true, false), "WASAPI Shared (Fallback)");
        assert_eq!(resolve_actual_mode(true, true), "WASAPI Exclusive");
    }
}
