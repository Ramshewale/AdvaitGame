/**
 * Retro Web Audio sound effects generated right inside the browser!
 * No external MP3 or WAV files needed.
 */
export function createSoundSystem(initialEnabled = true) {
  let ctx = null;
  let enabled = initialEnabled;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playLaserShot() {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.12);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function playPaintSplat() {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function playJump() {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  function playLand() {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.12);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function playTone(type, startFreq, endFreq, duration, peakGain = 0.14, delay = 0) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.01);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  function playBotTag() {
    playTone('triangle', 523, 523, 0.09, 0.15, 0);
    playTone('triangle', 659, 659, 0.09, 0.15, 0.07);
    playTone('triangle', 784, 988, 0.14, 0.16, 0.14);
  }

  function playPickup() {
    playTone('sine', 659, 880, 0.1, 0.14, 0);
    playTone('sine', 880, 1175, 0.14, 0.15, 0.08);
  }

  function playPlayerHit() {
    playTone('sawtooth', 165, 70, 0.14, 0.14, 0);
  }

  function playVictory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, idx) => {
      playTone('triangle', freq, freq, 0.16, 0.16, idx * 0.11);
    });
  }

  function playDoubleSplat() {
    playTone('triangle', 659, 880, 0.08, 0.15, 0);
    playTone('triangle', 880, 1175, 0.12, 0.16, 0.07);
  }

  function playRooftopTag() {
    playTone('sine', 587, 880, 0.09, 0.14, 0);
    playTone('triangle', 880, 1318, 0.15, 0.16, 0.08);
  }

  function playShieldBreak() {
    playTone('sawtooth', 420, 110, 0.16, 0.16, 0);
    playTone('square', 220, 90, 0.12, 0.1, 0.05);
  }

  function playLevelUp() {
    const notes = [523, 659, 784, 988, 1046];
    notes.forEach((freq, idx) => {
      playTone('sine', freq, freq * 1.02, 0.12, 0.15, idx * 0.08);
    });
  }

  function setEnabled(next) {
    enabled = next;
  }

  function isEnabled() {
    return enabled;
  }

  return {
    playLaserShot,
    playPaintSplat,
    playJump,
    playLand,
    playBotTag,
    playPickup,
    playPlayerHit,
    playVictory,
    playDoubleSplat,
    playRooftopTag,
    playShieldBreak,
    playLevelUp,
    setEnabled,
    isEnabled,
  };
}
