// Every sound is synthesised live: a puttering engine, slipstream wind,
// gate chimes, a parcel thud and a small brass fanfare for a safe landing.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  wake() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a low filter, putter from an LFO.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.oscA = ctx.createOscillator(); this.oscA.type = "sawtooth";
    this.oscB = ctx.createOscillator(); this.oscB.type = "square";
    this.oscA.frequency.value = 62; this.oscB.frequency.value = 31;
    this.oscA.connect(this.engineFilter); this.oscB.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.oscA.start(); this.oscB.start();

    // Wind: looped noise, brightness follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.72 + (Math.random() * 2 - 1) * 0.28; data[i] = last; }
    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = buffer; this.windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass"; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSource.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSource.start();
  }

  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    const rpm = 46 + throttle * 88 + speed * 0.22;
    this.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.oscB.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.075 : 0, t, 0.12);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 13, t, 0.15);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.16, speed * 0.0019) : 0, t, 0.15);
  }

  tone(freq, at, dur, type = "sine", vol = 0.16) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(at); osc.stop(at + dur + 0.05);
  }

  chime(step = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const scale = [659.25, 783.99, 880, 1046.5, 1318.5];
    this.tone(scale[Math.min(step, scale.length - 1)], t, 0.55, "sine", 0.18);
    this.tone(scale[Math.min(step, scale.length - 1)] * 2, t, 0.3, "sine", 0.05);
  }

  thud(good) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(good ? 196 : 98, t, 0.4, "triangle", 0.24);
    if (good) { this.tone(392, t + 0.09, 0.4, "triangle", 0.16); this.tone(587.33, t + 0.18, 0.55, "sine", 0.15); }
  }

  fanfare() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, t + i * 0.14, 0.7, "triangle", 0.17));
  }

  alarm() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(1174.66, t, 0.14, "square", 0.045);
    this.tone(1174.66, t + 0.2, 0.14, "square", 0.045);
  }
}
