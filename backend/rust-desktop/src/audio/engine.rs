use anyhow::{Context, Result};
use biquad::{Biquad, Coefficients, DirectForm1, ToHertz, Type, Q_BUTTERWORTH_F32};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use ringbuf::{
    traits::{Consumer, Producer, Split},
    HeapRb,
};
use rustfft::{num_complex::Complex, FftPlanner};
use std::{
    fs::File,
    path::Path,
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        Arc, Mutex,
    },
    thread,
    time::Duration,
};
use symphonia::core::{
    audio::SampleBuffer,
    codecs::DecoderOptions,
    formats::FormatOptions,
    io::MediaSourceStream,
    meta::MetadataOptions,
    probe::Hint,
};
use tauri::{AppHandle, Emitter};

const EQ_FREQS_HZ: [f32; 10] = [
    32.0, 64.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];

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
            sample_rate,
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

pub struct AudioEngine {
    paused: Arc<AtomicBool>,
    stop_signal: Arc<AtomicBool>,
    volume_bits: Arc<AtomicU32>,
    eq_bank: Arc<Mutex<EqBank>>,
}

impl AudioEngine {
    pub fn new() -> Self {
        Self {
            paused: Arc::new(AtomicBool::new(false)),
            stop_signal: Arc::new(AtomicBool::new(false)),
            volume_bits: Arc::new(AtomicU32::new(0.78f32.to_bits())),
            eq_bank: Arc::new(Mutex::new(EqBank::new(48000.0))),
        }
    }

    pub fn set_paused(&self, paused: bool) {
        self.paused.store(paused, Ordering::Relaxed);
    }

    pub fn set_volume(&self, vol: f32) {
        self.volume_bits
            .store(vol.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
    }

    pub fn set_eq(&self, enabled: bool, gains: [f32; 10]) {
        if let Ok(mut bank) = self.eq_bank.lock() {
            bank.set_gains(enabled, gains);
        }
    }

    pub fn play_file(&self, app: AppHandle, path: String, _wasapi_exclusive: bool) -> Result<()> {
        self.stop_signal.store(true, Ordering::SeqCst);
        thread::sleep(Duration::from_millis(20));
        self.stop_signal.store(false, Ordering::SeqCst);
        self.paused.store(false, Ordering::Relaxed);

        let paused = Arc::clone(&self.paused);
        let stop_signal = Arc::clone(&self.stop_signal);
        let volume_bits = Arc::clone(&self.volume_bits);
        let eq_bank = Arc::clone(&self.eq_bank);

        thread::spawn(move || {
            if let Err(err) = run_playback_loop(
                app,
                Path::new(&path),
                paused,
                stop_signal,
                volume_bits,
                eq_bank,
            ) {
                eprintln!("Audio playback error: {err:?}");
            }
        });

        Ok(())
    }
}

fn run_playback_loop(
    app: AppHandle,
    path: &Path,
    paused: Arc<AtomicBool>,
    stop_signal: Arc<AtomicBool>,
    volume_bits: Arc<AtomicU32>,
    eq_bank: Arc<Mutex<EqBank>>,
) -> Result<()> {
    let file = File::open(path).context("Failed to open audio file")?;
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
    let sample_rate = track.codec_params.sample_rate.unwrap_or(48000);
    let channels = track
        .codec_params
        .channels
        .map(|c| c.count())
        .unwrap_or(2)
        .max(1);

    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .context("Failed to initialize Symphonia decoder")?;

    if let Ok(mut bank) = eq_bank.lock() {
        let gains = bank.gains_db;
        let enabled = bank.enabled;
        *bank = EqBank::new(sample_rate as f32);
        bank.set_gains(enabled, gains);
    }

    // Lock-free ring buffer: ~2 seconds of stereo f32 samples
    let rb = HeapRb::<f32>::new((sample_rate as usize) * channels * 2);
    let (mut producer, mut consumer) = rb.split();

    let host = cpal::default_host();
    let device = host
        .default_output_device()
        .context("No Windows WASAPI output device found")?;

    let config = cpal::StreamConfig {
        channels: channels as u16,
        sample_rate: cpal::SampleRate(sample_rate),
        buffer_size: cpal::BufferSize::Default,
    };

    let cpal_paused = Arc::clone(&paused);
    let cpal_vol = Arc::clone(&volume_bits);

    let stream = device.build_output_stream(
        &config,
        move |data: &mut [f32], _| {
            if cpal_paused.load(Ordering::Relaxed) {
                data.fill(0.0);
                return;
            }
            let vol = f32::from_bits(cpal_vol.load(Ordering::Relaxed));
            for sample in data.iter_mut() {
                *sample = consumer.try_pop().unwrap_or(0.0) * vol;
            }
        },
        |err| eprintln!("CPAL stream error: {err}"),
        None,
    )?;

    stream.play()?;

    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(64);
    let mut fft_buf = vec![Complex { re: 0.0, im: 0.0 }; 64];
    let mut decoded_frames: u64 = 0;
    let mut last_emit_frames: u64 = 0;

    while !stop_signal.load(Ordering::Relaxed) {
        if paused.load(Ordering::Relaxed) {
            thread::sleep(Duration::from_millis(25));
            continue;
        }

        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(_) => break,
        };
        if packet.track_id() != track_id {
            continue;
        }

        if let Ok(decoded) = decoder.decode(&packet) {
            let spec = *decoded.spec();
            let mut sbuf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
            sbuf.copy_interleaved_ref(decoded);
            let samples = sbuf.samples();

            let mut idx = 0;
            while idx < samples.len() {
                let l = samples[idx];
                let r = if channels > 1 && idx + 1 < samples.len() {
                    samples[idx + 1]
                } else {
                    l
                };

                let (pl, pr) = if let Ok(mut bank) = eq_bank.lock() {
                    bank.process_stereo(l, r)
                } else {
                    (l, r)
                };

                while producer.try_push(pl).is_err() {
                    if stop_signal.load(Ordering::Relaxed) {
                        return Ok(());
                    }
                    thread::sleep(Duration::from_millis(5));
                }
                if channels > 1 {
                    while producer.try_push(pr).is_err() {
                        if stop_signal.load(Ordering::Relaxed) {
                            return Ok(());
                        }
                        thread::sleep(Duration::from_millis(5));
                    }
                }

                let fft_slot = (decoded_frames as usize) % 64;
                fft_buf[fft_slot] = Complex {
                    re: (pl + pr) * 0.5,
                    im: 0.0,
                };
                decoded_frames += 1;
                idx += channels;
            }

            if decoded_frames - last_emit_frames >= (sample_rate as u64 / 20) {
                last_emit_frames = decoded_frames;
                let mut spectrum = fft_buf.clone();
                fft.process(&mut spectrum);
                let bins: Vec<f32> = spectrum
                    .iter()
                    .take(32)
                    .map(|c| (c.norm() / 16.0).clamp(0.05, 1.0))
                    .collect();
                let _ = app.emit("audio:fft", bins);
                let pos_sec = (decoded_frames as f64) / (sample_rate as f64);
                let _ = app.emit("audio:tick", pos_sec);
            }
        }
    }

    Ok(())
}
