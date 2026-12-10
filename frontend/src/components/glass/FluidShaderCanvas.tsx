import { useEffect, useRef } from "react";
import { getLiveBassEnergy } from "../../services/webAudioDsp";
import { getLiveVideoBassEnergy } from "../../services/videoAudioEnergy";
import { advanceBeatPulse, createBeatPulseState } from "../../services/beatPulse";

interface FluidShaderCanvasProps {
  colors: [string, string, string];
  audioSource?: "audio" | "video";
  isPlaying: boolean;
  intensity?: number;
}

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  if (Number.isNaN(num)) return [0.22, 0.74, 0.97];
  return [(num >> 16) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform float u_bass;
uniform float u_beat;
uniform float u_intensity;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform vec2 u_res;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.02 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float t = u_time * 0.14;
  float drive = min(1.0, u_bass * 2.8);
  float kick = u_beat;
  // The whole color field breathes with bass; detected beats give it a sharper push.
  p *= 1.0 - drive * 0.06 - kick * 0.11;
  float energy = 0.25 + drive * 0.28 + kick * 0.16;

  vec2 beatShift = vec2(kick * 0.26, -kick * 0.19);
  float q = fbm(p * 1.4 + vec2(t, -t * 0.6) + beatShift);
  float r = fbm(p * 1.8 + q * 1.3 + vec2(-t * 0.5, t * 0.8) - beatShift);

  float blob1 = smoothstep(0.75, 0.05, length(p - vec2(-0.35 + sin(t) * 0.18, 0.22 + cos(t * 0.8) * 0.15) - beatShift));
  float blob2 = smoothstep(0.85, 0.08, length(p - vec2(0.42 + cos(t * 0.7) * 0.16, -0.25 + sin(t * 0.9) * 0.14) + beatShift));

  float dispersion = 0.025 + kick * 0.045;
  float cR = pow(max(0.0, 1.0 - abs(q - r + dispersion) * 3.1), 3.0) * energy;
  float cG = pow(max(0.0, 1.0 - abs(q - r) * 3.1), 3.0) * energy;
  float cB = pow(max(0.0, 1.0 - abs(q - r - dispersion) * 3.1), 3.0) * energy;
  vec3 chromaticCaustic = vec3(cR, cG, cB) * (u_c3 * 0.45 + vec3(0.18, 0.24, 0.36));

  vec3 base = vec3(0.02, 0.024, 0.04);
  vec3 col = base;
  col += u_c1 * blob1 * (0.42 + drive * 0.18 + kick * 0.18) * u_intensity;
  col += u_c2 * blob2 * (0.38 + drive * 0.15 + kick * 0.16) * u_intensity;
  col += u_c3 * smoothstep(1.25, 0.1, length(p - vec2(0.0, -0.15))) * 0.24 * u_intensity;
  col += chromaticCaustic * u_intensity;

  // Gentle vignette so entire screen radiates ambient color
  float vig = smoothstep(1.65, 0.2, length(p));
  col *= mix(0.65, 1.0, vig);

  outColor = vec4(col, 1.0);
}`;

export function FluidShaderCanvas({
  colors,
  audioSource = "audio",
  isPlaying,
  intensity = 0.85,
}: FluidShaderCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ colors, audioSource, isPlaying, intensity });
  stateRef.current = { colors, audioSource, isPlaying, intensity };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, "u_time");
    const uBass = gl.getUniformLocation(prog, "u_bass");
    const uBeat = gl.getUniformLocation(prog, "u_beat");
    const uIntensity = gl.getUniformLocation(prog, "u_intensity");
    const uC1 = gl.getUniformLocation(prog, "u_c1");
    const uC2 = gl.getUniformLocation(prog, "u_c2");
    const uC3 = gl.getUniformLocation(prog, "u_c3");
    const uRes = gl.getUniformLocation(prog, "u_res");

    let raf = 0;
    let timeAcc = 0;
    let last = performance.now();
    let lastDraw = 0;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lowPower = window.matchMedia("(max-width: 760px)").matches ||
      (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);
    const frameMs = reducedMotion ? 250 : lowPower ? 1000 / 30 : 0;
    let smoothedBass = 0;
    let beatState = createBeatPulseState();
    let previousSource = stateRef.current.audioSource;
    let curC1 = hexToRgbNorm(stateRef.current.colors[0]);
    let curC2 = hexToRgbNorm(stateRef.current.colors[1]);
    let curC3 = hexToRgbNorm(stateRef.current.colors[2]);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.5);
      const width = Math.max(1, Math.floor(window.innerWidth * dpr));
      const height = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    const lerp3 = (
      a: [number, number, number],
      b: [number, number, number],
      t: number
    ): [number, number, number] => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];

    const render = (now: number) => {
      if (document.hidden) {
        last = now;
        raf = requestAnimationFrame(render);
        return;
      }
      if (frameMs && now - lastDraw < frameMs) {
        raf = requestAnimationFrame(render);
        return;
      }
      lastDraw = now;

      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const {
        colors: c,
        audioSource: source,
        isPlaying: playing,
        intensity: inten,
      } = stateRef.current;

      const liveBass = playing
        ? source === "video" ? getLiveVideoBassEnergy() : getLiveBassEnergy()
        : 0;
      const targetBass = reducedMotion || !playing ? 0 : liveBass;

      timeAcc += reducedMotion || !playing ? 0 : dt;
      smoothedBass += (targetBass - smoothedBass) * (1 - Math.exp(-dt * 16));
      if (reducedMotion || !playing || source !== previousSource) {
        beatState = createBeatPulseState();
      } else {
        beatState = advanceBeatPulse(beatState, targetBass, dt, now);
      }
      previousSource = source;

      const colorSmooth = 1 - Math.exp(-dt * 3.5);
      curC1 = lerp3(curC1, hexToRgbNorm(c[0]), colorSmooth);
      curC2 = lerp3(curC2, hexToRgbNorm(c[1]), colorSmooth);
      curC3 = lerp3(curC3, hexToRgbNorm(c[2]), colorSmooth);

      gl.uniform1f(uTime, timeAcc);
      gl.uniform1f(uBass, smoothedBass);
      gl.uniform1f(uBeat, beatState.pulse);
      gl.uniform1f(uIntensity, inten);
      gl.uniform3f(uC1, curC1[0], curC1[1], curC1[2]);
      gl.uniform3f(uC2, curC2[0], curC2[1], curC2[2]);
      gl.uniform3f(uC3, curC3[0], curC3[1], curC3[2]);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 -z-10 h-full w-full pointer-events-none"
    />
  );
}
