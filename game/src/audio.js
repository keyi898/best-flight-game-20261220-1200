// audio.js — engine, wind and chimes synthesised with WebAudio.
// No audio files: a low sawtooth putter, filtered noise for slipstream,
// and small two-note chimes when a job is done. M toggles mute.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null;
  let wind = null, windGain = null, muted = false;

  function start() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engine.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engine.start();

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    wind.connect(windFilter).connect(windGain).connect(ctx.destination);
    wind.start();
  }

  function update(plane, flying) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const rpm = flying ? 42 + plane.throttle * 88 : 0;
    engine.frequency.setTargetAtTime(rpm, t, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.05 : 0, t, 0.1);
    windGain.gain.setTargetAtTime(
      flying ? Math.min(0.09, plane.speed / 900) : 0, t, 0.15);
  }

  function chime(kind) {
    if (!ctx || muted) return;
    const notes = kind === "complete" ? [880, 1318] :
      kind === "crash" ? [160, 90] : [659, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const at = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.55);
    });
  }

  return {
    start, update, chime,
    toggleMute() {
      muted = !muted;
      if (ctx && muted) {
        engineGain.gain.value = 0;
        windGain.gain.value = 0;
      }
      return muted;
    },
    get muted() { return muted; },
  };
}
