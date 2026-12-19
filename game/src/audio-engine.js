"use strict";
/* Procedural WebAudio: engine growl, wind rush, ring chimes, touchdown thud,
   stall horn and storm thunder. No audio files, everything synthesised. */

const AUDIO = { ctx: null, engineOsc: null, engineGain: null, windGain: null, master: null, muted: false };

function ensureAudioStarted() {
  if (AUDIO.ctx) {
    if (AUDIO.ctx.state === "suspended") AUDIO.ctx.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  const ctx = new AudioCtor();
  AUDIO.ctx = ctx;
  AUDIO.master = ctx.createGain();
  AUDIO.master.gain.value = AUDIO.muted ? 0 : 0.85;
  AUDIO.master.connect(ctx.destination);

  /* Engine: two detuned saws through a lowpass, pitch follows throttle. */
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = "lowpass"; engineFilter.frequency.value = 420;
  AUDIO.engineGain = ctx.createGain(); AUDIO.engineGain.gain.value = 0;
  engineFilter.connect(AUDIO.engineGain); AUDIO.engineGain.connect(AUDIO.master);
  AUDIO.engineOsc = [];
  for (const detune of [0, 7, -5]) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth"; osc.frequency.value = 62; osc.detune.value = detune;
    osc.connect(engineFilter); osc.start();
    AUDIO.engineOsc.push(osc);
  }
  AUDIO.engineFilter = engineFilter;

  /* Wind: looped noise buffer, gain follows airspeed. */
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noiseBuffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const windSource = ctx.createBufferSource();
  windSource.buffer = noiseBuffer; windSource.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass"; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
  AUDIO.windGain = ctx.createGain(); AUDIO.windGain.gain.value = 0;
  windSource.connect(windFilter); windFilter.connect(AUDIO.windGain);
  AUDIO.windGain.connect(AUDIO.master);
  windSource.start();
  AUDIO.noiseBuffer = noiseBuffer;
}

function updateEngineAndWindSound(plane, flying) {
  if (!AUDIO.ctx) return;
  const now = AUDIO.ctx.currentTime;
  const rpm = plane.engineOut ? 0.06 : 0.25 + plane.throttle * 0.95;
  for (const osc of AUDIO.engineOsc) {
    osc.frequency.setTargetAtTime(46 + rpm * 88, now, 0.08);
  }
  AUDIO.engineFilter.frequency.setTargetAtTime(260 + plane.throttle * 760, now, 0.1);
  AUDIO.engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.075 : 0, now, 0.12);
  AUDIO.windGain.gain.setTargetAtTime(flying ? clampNumber(plane.speedKt / 150, 0, 1) * 0.11 : 0, now, 0.15);
}

function playTone(freq, durationSec, type, gainPeak, delaySec, slideTo) {
  if (!AUDIO.ctx) return;
  const ctx = AUDIO.ctx, start = ctx.currentTime + (delaySec || 0);
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + durationSec);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(gainPeak || 0.16, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + durationSec);
  osc.connect(gain); gain.connect(AUDIO.master);
  osc.start(start); osc.stop(start + durationSec + 0.05);
}
function playNoiseBurst(durationSec, filterFreq, gainPeak, type) {
  if (!AUDIO.ctx) return;
  const ctx = AUDIO.ctx;
  const source = ctx.createBufferSource();
  source.buffer = AUDIO.noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type || "lowpass"; filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + durationSec);
  source.connect(filter); filter.connect(gain); gain.connect(AUDIO.master);
  source.start(); source.stop(ctx.currentTime + durationSec + 0.05);
}

function soundRingChime(streak) {
  const base = 660 + Math.min(streak, 8) * 55;
  playTone(base, 0.34, "sine", 0.18);
  playTone(base * 1.5, 0.42, "sine", 0.13, 0.07);
}
function soundDropRelease() { playTone(880, 0.5, "sine", 0.12, 0, 320); }
function soundTouchdownThud(sinkMs, verdict) {
  playNoiseBurst(0.32, 180, clampNumber(0.12 + sinkMs * 0.07, 0.12, 0.5));
  if (verdict === "greased") { playTone(523, 0.3, "triangle", 0.14, 0.1); playTone(784, 0.45, "triangle", 0.14, 0.24); }
  if (verdict === "crash") { playNoiseBurst(0.9, 320, 0.55); playTone(96, 0.8, "sawtooth", 0.2, 0, 42); }
}
function soundStallHorn() { playTone(392, 0.16, "square", 0.045); }
function soundThunder() { playNoiseBurst(1.6, 140, 0.34); playNoiseBurst(0.5, 900, 0.1, "bandpass"); }
function soundClick() { playTone(740, 0.07, "triangle", 0.08); }
function soundEngineQuit() { playTone(220, 0.9, "sawtooth", 0.12, 0, 55); playNoiseBurst(0.4, 500, 0.12); }
function setAudioMuted(muted) {
  AUDIO.muted = muted;
  if (AUDIO.master) AUDIO.master.gain.value = muted ? 0 : 0.85;
}
