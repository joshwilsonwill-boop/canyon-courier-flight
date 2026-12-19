// Procedural WebAudio: engine hum tied to throttle, wind rush tied to
// airspeed, gate chimes, stall warning beeps and the touchdown thump.
// Everything is synthesised; no audio files. Starts on first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 72;
    const subOsc = ctx.createOscillator();
    subOsc.type = 'square';
    subOsc.frequency.value = 36;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    engineOsc.connect(engineFilter);
    subOsc.connect(subGain);
    subGain.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    subOsc.start();
    engineOsc._sub = subOsc;

    // Wind: filtered noise, louder as airspeed builds.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    noise.start();
  }

  function update(plane, flying) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const rpm = 58 + plane.throttle * 96 + plane.speed * 0.24;
    engineOsc.frequency.setTargetAtTime(rpm, now, 0.08);
    if (engineOsc._sub) engineOsc._sub.frequency.setTargetAtTime(rpm / 2, now, 0.08);
    engineFilter.frequency.setTargetAtTime(320 + plane.throttle * 760, now, 0.1);
    const engineLevel = flying && plane.fuel > 0 ? 0.028 + plane.throttle * 0.05 : 0;
    engineGain.gain.setTargetAtTime(engineLevel, now, 0.12);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.055, plane.speed * 0.00065) : 0, now, 0.15);
  }

  function tone(freq, seconds, type = 'sine', level = 0.12, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  function thump(level = 0.3) {
    if (!ctx || muted) return;
    tone(74, 0.34, 'sine', level, 34);
    tone(150, 0.12, 'triangle', level * 0.4, 70);
  }

  return {
    ensureStarted,
    update,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (ctx && muted) {
        engineGain.gain.value = 0;
        windGain.gain.value = 0;
      }
      return muted;
    },
    ring(centred) {
      tone(centred ? 1180 : 880, 0.32, 'sine', 0.13);
      tone(centred ? 1770 : 1320, 0.42, 'sine', 0.09, null, 0.07);
      if (centred) tone(2360, 0.5, 'sine', 0.06, null, 0.14);
    },
    fuelRing() {
      tone(660, 0.22, 'triangle', 0.13);
      tone(990, 0.3, 'triangle', 0.11, null, 0.1);
    },
    miss() { tone(300, 0.3, 'sawtooth', 0.05, 190); },
    stallWarn() { tone(1560, 0.13, 'square', 0.045); },
    scrape() { tone(220, 0.24, 'sawtooth', 0.08, 120); },
    bounce() { thump(0.2); },
    touchdown() { thump(0.32); tone(880, 0.4, 'sine', 0.08, null, 0.18); },
    crash() { thump(0.5); tone(110, 0.8, 'sawtooth', 0.12, 40); },
    click() { tone(740, 0.07, 'triangle', 0.07); },
  };
}
