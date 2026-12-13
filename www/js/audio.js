/*
 * Hana's Snack Stack - procedural music and sound effects (Web Audio API, no audio files).
 * A small lookahead scheduler plays a looping 8-bar tune: pad chords + bass + lead + soft percussion.
 * Each time of day has its own theme (key, tempo, chords, lead sound). Merge sounds use the notes of
 * the chord that is playing right now, and climb higher with every combo.
 */
(function () {
'use strict';
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const QUAL = { maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], add9: [0, 4, 7, 14], sus2: [0, 2, 7], dom7: [0, 4, 7, 10] };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

// key = MIDI note of the tonic (around middle C). prog = one chord per bar: [semitones from key, quality].
const THEMES = [
  { name: 'Sunrise Street', key: 60, bpm: 86, prog: [[0, 'add9'], [9, 'min7'], [5, 'maj7'], [7, 'sus2']], lead: 'marimba', drums: 0, bass: [0, 10], density: .45, seed: 3 },
  { name: 'Lunch Rush', key: 65, bpm: 100, prog: [[0, 'maj'], [7, 'maj'], [9, 'min7'], [5, 'maj7']], lead: 'marimba', drums: 1, bass: [0, 6, 8, 14], density: .55, seed: 11 },
  { name: 'Breezy Afternoon', key: 67, bpm: 92, prog: [[0, 'maj7'], [9, 'min7'], [5, 'maj7'], [7, 'add9']], lead: 'flute', drums: 1, bass: [0, 8, 11], density: .5, seed: 23 },
  { name: 'Golden Hour', key: 62, bpm: 80, prog: [[5, 'maj7'], [4, 'min7'], [2, 'min7'], [0, 'add9']], lead: 'epiano', drums: 0, bass: [0, 7, 10], density: .4, seed: 41 },
  { name: 'Festival Night', key: 58, bpm: 106, prog: [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']], lead: 'bell', drums: 2, bass: [0, 3, 6, 8, 11, 14], density: .6, seed: 57 }
];
const MODES = {
  play:     { pad: 1, bass: 1, lead: 1, drums: 1, duck: 1 },
  quiz:     { pad: .85, bass: .45, lead: 0, drums: 0, duck: .42 },   // calm while a customer asks a question
  tense:    { pad: 1, bass: 1, lead: .35, drums: .8, duck: .9 },     // grill almost full
  story:    { pad: 1, bass: .7, lead: .6, drums: 0, duck: .75 },
  paused:   { pad: 0, bass: 0, lead: 0, drums: 0, duck: 0 }
};

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Rhythm cells (16 steps per bar); 1 = a note starts here.
const RHYTHMS = [
  [1,0,0,0, 1,0,1,0, 0,0,1,0, 0,0,0,0],
  [1,0,1,0, 0,0,1,0, 1,0,0,0, 1,0,0,0],
  [0,0,1,0, 1,0,0,0, 1,0,0,0, 0,0,0,0],
  [1,0,0,0, 0,0,0,0, 1,0,1,0, 1,0,0,0],
  [1,0,0,1, 0,0,1,0, 0,0,1,0, 0,0,0,0]
];
function makeMelody(th) {
  // Phrase A (bars 0-3) and A' (bars 4-7, same rhythm, resolves home). Returns [bar][step] = midi | 0, plus lengths.
  const r = rng(th.seed), bars = [];
  let last = th.key + 7;
  for (let b = 0; b < 8; b++) {
    const src = b % 4, rhythm = RHYTHMS[Math.floor(rng(th.seed + src)() * RHYTHMS.length)];
    const [root, q] = th.prog[b % th.prog.length];
    const tones = QUAL[q].map(i => th.key + root + i);
    const row = new Array(16).fill(0), len = new Array(16).fill(0);
    const rest = src === 3 && b < 4 ? true : r() > th.density + .35; // breathing room
    if (!rest) {
      for (let s = 0; s < 16; s++) {
        if (!rhythm[s]) continue;
        let n;
        if (s % 4 === 0) { // strong beat: chord tone near the last note
          n = tones.map(t => { while (t < th.key) t += 12; while (t > th.key + 14) t -= 12; return t; })
            .sort((a, c) => Math.abs(a - last) - Math.abs(c - last))[Math.floor(r() * 2)];
        } else { // weak beat: step along the scale
          const deg = MAJOR.map(i => th.key + i).concat(MAJOR.map(i => th.key + 12 + i));
          let idx = deg.findIndex(d => d >= last); if (idx < 0) idx = deg.length - 1;
          idx = Math.max(0, Math.min(deg.length - 1, idx + (r() < .5 ? -1 : 1) * (r() < .7 ? 1 : 2)));
          n = deg[idx];
        }
        row[s] = n; last = n;
      }
    }
    if (b === 7) { row.fill(0); row[0] = th.key + 12; row[8] = th.key + 7; row[12] = th.key; }
    // note length = gap to the next onset (max one bar)
    for (let s = 0; s < 16; s++) if (row[s]) { let g = 1; while (s + g < 16 && !row[s + g]) g++; len[s] = Math.min(g, 6); }
    bars.push({ row, len });
  }
  return bars;
}
THEMES.forEach(t => { t.melody = makeMelody(t); });
// Orchestral recordings of the themes (js/bgm.js), by theme: file name and loop length in seconds (16 bars).
// The code music keeps its clock running underneath (merge notes follow its chords) but goes silent while a file plays.
const BGM_IDS = ['sunrise', 'lunch', 'breezy', 'golden', 'festival'];
const BGM_FILES = {"end_win": 10.815, "end_lose": 11.833, "sunrise": 178.6047, "lunch": 153.6, "breezy": 166.9565, "golden": 192.0, "festival": 153.9623};

function create(store) {
  const S = Object.assign({ music: .7, sfx: .85 }, store.get('audio', {}));
  let muted = !!store.get('muted', false);
  let ac = null, master, musicG, duckG, sfxG, revIn, layers = {}, noise;
  let theme = THEMES[0], pendingTheme = null, mode = 'play', step = 0, nextT = 0, timer = null;
  let running = false, hidden = false, chordLog = [], fileOn = false, fileName = null;
  const save = () => store.set('audio', { music: S.music, sfx: S.sfx });

  function build() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = muted ? 0 : 1;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    master.connect(comp).connect(ac.destination);
    // Reverb: impulse response built from decaying noise.
    const len = Math.floor(ac.sampleRate * 2.2), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    const conv = ac.createConvolver(); conv.buffer = ir;
    revIn = ac.createGain(); revIn.gain.value = .32; revIn.connect(conv).connect(master);
    duckG = ac.createGain(); duckG.connect(master);
    musicG = ac.createGain(); musicG.gain.value = S.music * .5; musicG.connect(duckG);
    sfxG = ac.createGain(); sfxG.gain.value = S.sfx * .8; sfxG.connect(master);
    ['pad', 'bass', 'lead', 'drums'].forEach(k => { const g = ac.createGain(); g.connect(musicG); layers[k] = g; });
    layers.pad.connect(revIn); layers.lead.connect(revIn);
    const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    noise = nb;
    applyMode(true);
    if (window.BGM) BGM.init(ac, musicG, BGM_FILES, 'media/music/');
  }
  function applyMode(now) {
    if (!ac) return; const m = MODES[mode] || MODES.play, t = ac.currentTime, tc = now ? .01 : .35;
    Object.keys(layers).forEach(k => layers[k].gain.setTargetAtTime(fileOn ? 0 : m[k] * (k === 'drums' ? theme.drums ? 1 : .6 : 1), t, tc));
    duckG.gain.setTargetAtTime(m.duck, t, tc);
  }

  // ---- instruments ----
  function env(g, t, a, peak, d, sus, rel, end) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(peak * sus, t + a, d); g.gain.setTargetAtTime(0.0001, end, rel);
  }
  function osc(type, f, t, end, dest, detune) {
    if (f > 15000) return null; // inaudible overtone: skip (avoids clamping warnings)
    const o = ac.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(end); return o;
  }
  function pad(t, notes, dur) {
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = theme.lead === 'bell' ? 1700 : 1200; f.Q.value = .5;
    const g = ac.createGain(); env(g, t, .45, .05, .8, .8, .45, t + dur); g.connect(f).connect(layers.pad);
    notes.forEach(n => { osc('triangle', mtof(n), t, t + dur + 2.5, g); osc('sawtooth', mtof(n), t, t + dur + 2.5, g, 7); });
  }
  function bass(t, n, dur) {
    const g = ac.createGain(); env(g, t, .01, .22, .18, .55, .08, t + dur);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; g.connect(f).connect(layers.bass);
    osc('triangle', mtof(n), t, t + dur + .6, g); osc('sine', mtof(n - 12), t, t + dur + .6, g);
  }
  function voice(kind, t, n, dur, dest, vel) {
    const v = vel || 1, g = ac.createGain(), f0 = mtof(n); g.connect(dest);
    if (kind === 'marimba') {
      env(g, t, .004, .16 * v, .16, .0001, .05, t + .6);
      osc('sine', f0, t, t + .9, g);
      const h = ac.createGain(); h.gain.setValueAtTime(.35, t); h.gain.exponentialRampToValueAtTime(.001, t + .08); h.connect(g); osc('sine', f0 * 4, t, t + .12, h);
    } else if (kind === 'bell') {
      env(g, t, .003, .11 * v, .45, .0001, .2, t + 1.4);
      osc('sine', f0, t, t + 2, g);
      const h = ac.createGain(); h.gain.value = .28; h.connect(g); osc('sine', f0 * 2.76, t, t + 1.2, h); osc('sine', f0 * 5.4, t, t + .4, h);
    } else if (kind === 'flute') {
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(g);
      env(g, t, .06, .1 * v, .3, .7, .12, t + dur);
      const o = osc('triangle', f0, t, t + dur + .8, lp);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 5; lg.gain.value = f0 * .006; lfo.connect(lg).connect(o.frequency); lfo.start(t + .15); lfo.stop(t + dur + .8);
    } else if (kind === 'epiano') {
      env(g, t, .006, .13 * v, .5, .25, .25, t + dur);
      osc('sine', f0, t, t + dur + 1.5, g);
      const h = ac.createGain(); h.gain.setValueAtTime(.25, t); h.gain.exponentialRampToValueAtTime(.001, t + .5); h.connect(g); osc('sine', f0 * 2, t, t + .6, h);
    } else { // pluck (merge sounds)
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(900, t + .35); lp.connect(g);
      env(g, t, .003, .2 * v, .12, .0001, .05, t + .5);
      osc('triangle', f0, t, t + .7, lp); const h = ac.createGain(); h.gain.value = .3; h.connect(lp); osc('sine', f0 * 2, t, t + .5, h);
    }
  }
  function noiseHit(t, dest, type, freq, q, peak, decay) {
    const s = ac.createBufferSource(); s.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.0005, t + decay);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * .5); s.stop(t + decay + .02);
  }
  function kick(t, v) {
    const g = ac.createGain(); g.gain.setValueAtTime(.32 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .28); g.connect(layers.drums);
    const o = ac.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(48, t + .2); o.connect(g); o.start(t); o.stop(t + .3);
  }

  // ---- scheduler ----
  function chordNotes(th, bar) {
    const [root, q] = th.prog[bar % th.prog.length];
    return QUAL[q].map(i => { let n = th.key - 12 + root + i; while (n < th.key - 7) n += 12; while (n > th.key + 9) n -= 12; return n; }).sort((a, b) => a - b);
  }
  function schedule(st, t) {
    const sd = 60 / theme.bpm / 4, s = st % 16;
    if (s === 0 && pendingTheme) { theme = pendingTheme; pendingTheme = null; applyMode(); }
    const bar = Math.floor(st / 16) % 8, th = theme;
    const [root] = th.prog[bar % th.prog.length];
    if (s === 0) { chordLog.push({ t, notes: th.prog[bar % th.prog.length], key: th.key }); if (chordLog.length > 4) chordLog.shift(); syncFile(t, bar, sd); }
    if (fileOn) return; // the recording is playing: keep the clock, skip the notes
    if (s === 0) pad(t, chordNotes(th, bar), sd * 16);
    // bass: root on the listed steps, the fifth on off-steps for bouncier themes
    if (th.bass.includes(s)) { const n = th.key - 24 + root + (s === 0 || s === 8 ? 0 : (s % 4 === 2 ? 7 : 12)); bass(t, n, sd * (s === 0 ? 3 : 1.6)); }
    const mel = th.melody[bar]; if (mel.row[s]) voice(th.lead, t, mel.row[s] + (th.lead === 'bell' ? 12 : 0), mel.len[s] * sd, layers.lead, .9);
    // percussion (soft)
    if (s % 4 === 2) noiseHit(t, layers.drums, 'bandpass', 6500, 1.2, .05, .05);              // shaker
    if (th.drums >= 1 && (s === 0 || s === 8 || (th.drums === 2 && s === 10))) kick(t, th.drums === 2 ? 1 : .7);
    if (th.drums === 2 && (s === 4 || s === 12)) { [0, .012, .024].forEach(o => noiseHit(t + o, layers.drums, 'bandpass', 1500, .9, .09, .07)); }
    if (mode === 'tense' && s % 2 === 1) noiseHit(t, layers.drums, 'highpass', 8000, .7, .025, .03);
  }
  // Start (or keep) the theme's recording, lined up with the code music's bar count so chords match.
  function syncFile(t, bar, sd) {
    if (!window.BGM) return;
    const name = BGM_IDS[THEMES.indexOf(theme)];
    if (name === fileName) return;
    fileName = name;
    if (!BGM.has(name)) { if (fileOn) { fileOn = false; applyMode(); } BGM.stop(.8); return; }
    if (!BGM.bufs[name] && fileOn) { fileOn = false; applyMode(); } // not downloaded yet: code music fills in
    BGM.play(name, { when: t - bar * sd * 16, fadeIn: .6, fadeOut: .8,
      onStart: () => { if (fileName === name) { fileOn = true; applyMode(); } },
      onFail: () => { if (fileName === name) { fileOn = false; applyMode(); } } });
  }
  function loop() {
    if (!ac) return;
    const sd = 60 / theme.bpm / 4;
    if (nextT < ac.currentTime) nextT = ac.currentTime + .05;
    while (nextT < ac.currentTime + .14) { schedule(step, nextT); nextT += sd; step++; }
  }
  function startLoop() { if (timer || hidden || muted || S.music <= 0 || !ac) return; nextT = ac.currentTime + .06; timer = setInterval(loop, 30); loop(); running = true; }
  // (the recording stops too; it restarts on the beat when the clock does)
  function stopLoop() { clearInterval(timer); timer = null; running = false; if (window.BGM && fileName) { BGM.stop(.3); fileName = null; } }

  // ---- public API ----
  const api = {
    themes: THEMES,
    unlock() {
      try {
        if (!ac) build();
        if (ac.state === 'suspended' && !hidden) ac.resume();
        startLoop();
      } catch (e) {}
    },
    setTheme(i) { const th = THEMES[Math.max(0, Math.min(THEMES.length - 1, i))]; if (th === theme && !pendingTheme) return; if (!running) theme = th; else pendingTheme = th; },
    setMode(m) { if (mode === m) return; mode = m; applyMode(); },
    // pause the music while an ending card plays its own song, then pick it up again
    hold(on) { if (!ac) return; if (on) stopLoop(); else startLoop(); },
    get mode() { return mode; },
    get settings() { return { music: S.music, sfx: S.sfx, muted }; },
    setVolume(kind, v) { S[kind] = v; save(); if (!ac) return; if (kind === 'music') { musicG.gain.setTargetAtTime(v * .5, ac.currentTime, .05); if (v > 0) startLoop(); else stopLoop(); } else sfxG.gain.setTargetAtTime(v * .8, ac.currentTime, .05); },
    setMuted(m) { muted = m; store.set('muted', m); if (!ac) return; master.gain.setTargetAtTime(m ? 0 : 1, ac.currentTime, .05); if (m) stopLoop(); else startLoop(); },
    setHidden(h) {
      hidden = h; if (!ac) return;
      if (h) { stopLoop(); ac.suspend().catch(() => {}); } else { ac.resume().catch(() => {}); startLoop(); }
    },
    // Combo-aware merge note: n-th merge climbs up the tones of the chord that is playing now.
    merge(combo, level) {
      if (!ac || muted || S.sfx <= 0) return;
      const t = ac.currentTime + .005, now = chordLog.filter(c => c.t <= t + .05).pop() || { notes: theme.prog[0], key: theme.key };
      const tones = QUAL[now.notes[1]].slice(0, 4).map(i => now.key + 12 + now.notes[0] + i).map(n => (n > now.key + 24 ? n - 12 : n)).sort((a, b) => a - b);
      const n = tones[combo % tones.length] + 12 * Math.min(2, Math.floor(combo / tones.length));
      voice('pluck', t, n, .3, sfxG, 1);
      const send = ac.createGain(); send.gain.value = .5; send.connect(revIn); voice('bell', t, n + 12, .3, send, .5);
      if (level >= 64) { const g = ac.createGain(); g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); g.connect(sfxG); const o = ac.createOscillator(); o.frequency.setValueAtTime(mtof(now.key - 12 + now.notes[0]), t); o.connect(g); o.start(t); o.stop(t + .3); }
    },
    sfx(kind) {
      if (!ac || muted || S.sfx <= 0) return;
      const t = ac.currentTime + .005, k = theme.key;
      const seq = (kindV, notes, gap, v) => notes.forEach((n, i) => voice(kindV, t + i * gap, n, .25, sfxG, v));
      switch (kind) {
        case 'slide': noiseHit(t, sfxG, 'bandpass', 700, 1.4, .05, .09); break;
        case 'bump': { const g = ac.createGain(); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .12); g.connect(sfxG); osc('sine', 150, t, t + .14, g); break; }
        case 'bell': seq('bell', [k + 19, k + 24], .14, .9); break;
        case 'good': seq('marimba', [k + 12, k + 16, k + 19, k + 24], .07, 1.3); seq('bell', [k + 31], .3, .6); break;
        case 'bad': seq('epiano', [k + 7, k + 4], .16, .8); break;   // soft, not a buzzer
        case 'coin': seq('bell', [k + 28, k + 31, k + 36], .05, .7); break;
        case 'tap': seq('marimba', [k + 24], 0, .5); break;
        case 'pop': { const g = ac.createGain(); g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .12); g.connect(sfxG); const o = ac.createOscillator(); o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(900, t + .1); o.connect(g); o.start(t); o.stop(t + .13); break; }
        case 'chapter': seq('marimba', [k, k + 4, k + 7, k + 12, k + 16, k + 19, k + 24], .075, 1.2); seq('bell', [k + 24, k + 28], .5, .7); break;
        case 'firework': noiseHit(t, sfxG, 'lowpass', 900, .5, .12, .5); seq('bell', [k + 36 + Math.floor(Math.random() * 5) * 2], 0, .25); break;
        case 'drive': { const g = ac.createGain(); env(g, t, .2, .05, .5, .8, .3, t + 1.6); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; g.connect(lp).connect(sfxG); osc('sawtooth', 55, t, t + 2.4, g); osc('sawtooth', 56.5, t, t + 2.4, g); break; }
      }
    }
  };
  document.addEventListener('visibilitychange', () => api.setHidden(document.hidden));
  return api;
}
window.HSSAudio = { create };
})();
