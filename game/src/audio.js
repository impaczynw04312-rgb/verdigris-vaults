// Verdigris Vaults — synthesized WebAudio cues. No audio files: every
// chime, sting and fanfare is an oscillator with a short envelope.
// Pollen chimes rise in pitch with the chain; the win fanfare lands
// the finish. `isSilent` lets the game mute or freeze cues for shots.
'use strict';

export function createSfx(isSilent) {
  let ac = null;
  function audio() {
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; }
    }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type, vol, slide, delay) {
    if (isSilent()) return;
    const ctx = audio(); if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(vol || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function sfx(name, arg) {
    if (isSilent()) return;
    switch (name) {
      case 'step': tone(180 + Math.random() * 60, 0.05, 'triangle', 0.03); break;
      case 'pollen': {
        const lift = Math.pow(1.059, Math.min(arg || 1, 12));
        tone(660 * lift, 0.16, 'sine', 0.1);
        tone(990 * lift, 0.2, 'sine', 0.05, null, 0.04);
        break;
      }
      case 'key': tone(880, 0.12, 'triangle', 0.12); tone(1318, 0.22, 'triangle', 0.12, null, 0.09); break;
      case 'gate': tone(196, 0.4, 'sawtooth', 0.06, 392); tone(523, 0.35, 'triangle', 0.1, null, 0.15); break;
      case 'locked': tone(140, 0.14, 'square', 0.06, 110); break;
      case 'hurt': tone(320, 0.25, 'sawtooth', 0.12, 90); break;
      case 'guardian': tone(98, 0.5, 'sawtooth', 0.1, 65); tone(147, 0.5, 'square', 0.05, 98, 0.05); break;
      case 'orchid': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'sine', 0.09, null, i * 0.08)); break;
      case 'oil': tone(440, 0.2, 'sine', 0.09, 660); break;
      case 'gear': tone(740, 0.1, 'square', 0.05); tone(988, 0.16, 'square', 0.05, null, 0.07); break;
      case 'buy': [784, 1046, 1318].forEach((f, i) => tone(f, 0.24, 'triangle', 0.09, null, i * 0.07)); break;
      case 'hint': [784, 988, 1174].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, null, i * 0.06)); break;
      case 'click': tone(520, 0.06, 'triangle', 0.05); break;
      case 'achieve': [659, 880].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, null, i * 0.1)); break;
      case 'dead': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.18)); break;
      case 'win': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.42, 'triangle', 0.11, null, i * 0.13)); break;
      case 'portal': [392, 587, 880, 1174].forEach((f, i) => tone(f, 0.34, 'sine', 0.09, f * 1.5, i * 0.07)); break;
      case 'relic': [1046, 1318, 1568].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.09)); break;
      case 'talk': tone(330, 0.12, 'triangle', 0.09); tone(415, 0.14, 'triangle', 0.09, null, 0.11); break;
      case 'quest': [523, 784, 1046, 1318].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, null, i * 0.11)); break;
      case 'weather': tone(587, 0.5, 'sine', 0.05, 880); break;
      case 'steam': tone(1200, 0.3, 'sawtooth', 0.025, 2400); break;
      case 'switch': tone(587, 0.14, 'square', 0.07); tone(880, 0.2, 'square', 0.07, null, 0.08); tone(1174, 0.3, 'sine', 0.09, null, 0.16); break;
      case 'beam': tone(1568, 0.22, 'sine', 0.06, 1046); break;
      case 'rival': [740, 587, 740].forEach((f, i) => tone(f, 0.16, 'square', 0.05, null, i * 0.11)); break;
      case 'racewin': [659, 784, 988, 1318, 1568].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.1)); break;
    }
  }
  return { sfx, unlockAudio: audio };
}
