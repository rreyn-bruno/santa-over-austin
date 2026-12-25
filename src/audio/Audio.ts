import { hz, parse, SONGS, type Chord, type Note } from './songs';

type Scene = 'title' | 'play' | 'special' | 'ending';
interface Playing { notes: Note[]; chords: Chord[]; beats: number; bpm: number; swing: boolean; per: number }

/**
 * Everything you hear, synthesised with the Web Audio API: no samples and nothing to download.
 * The context is only created by unlock(), which must run inside a user gesture.
 */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private sfx!: GainNode; private wet!: GainNode;
  private noise!: AudioBuffer;
  private plucks = new Map<number, AudioBuffer>();
  private on = true;
  private scn: Scene = 'title'; private paused = false;
  // sequencer
  private song = -1; private cur: Playing | null = null; private t0 = 0; private ni = 0; private ci = 0;
  // ambience
  private bellClock = 0; private barkClock = 1; private wind!: GainNode; private windF!: BiquadFilterNode;

  /* ---------------- lifecycle ---------------- */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const c = (this.ctx = new Ctor());
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(c.destination);
    const gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.master = gain(this.on ? 1.15 : 0, comp);
    this.music = gain(0.5, this.master); this.sfx = gain(0.8, this.master);
    // a snowy, spacious hall
    const n = c.sampleRate, imp = c.createBuffer(2, n * 2.4, n);
    for (let ch = 0; ch < 2; ch++) { const d = imp.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; }
    const rev = c.createConvolver(); rev.buffer = imp; rev.connect(gain(0.32, this.master));
    this.wet = gain(1, rev);
    this.noise = c.createBuffer(1, n * 2, n);
    const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // rushing air
    const w = c.createBufferSource(); w.buffer = this.noise; w.loop = true;
    this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 420; this.windF.Q.value = 0.7;
    this.wind = gain(0, this.sfx); w.connect(this.windF).connect(this.wind); w.start();
    window.setInterval(() => this.schedule(), 90);
    this.nextSong(0.35);
  }
  setEnabled(on: boolean) {
    this.on = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 1.15 : 0, this.ctx.currentTime, 0.06);
  }
  /** Tab hidden / shown. */
  suspend(hidden: boolean) { if (this.ctx) void (hidden ? this.ctx.suspend() : this.ctx.resume()); }
  pause(on: boolean) { this.paused = on; this.duck(on ? 0.16 : 0.5, 0.2); if (on && this.ctx) this.wind.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); }
  scene(s: Scene) {
    this.scn = s; this.paused = false;
    if (!this.ctx) return;
    if (s === 'special') this.duck(0.2, 0.5);
    else this.duck(0.5, 0.8);
    if (s === 'ending') { this.fanfare(); this.play(4, 3.4); } // Joy to the World
  }
  private duck(v: number, tc: number) { if (this.ctx) this.music.gain.setTargetAtTime(v, this.ctx.currentTime, tc); }

  /* ---------------- instruments ---------------- */
  /** Karplus-Strong plucked string, rendered once per pitch. */
  private pluck(m: number): AudioBuffer {
    let b = this.plucks.get(m);
    if (b) return b;
    const c = this.ctx!, sr = c.sampleRate, f = hz(m), period = Math.max(2, Math.round(sr / f)), len = Math.floor(sr * 1.9);
    b = c.createBuffer(1, len, sr);
    const d = b.getChannelData(0), ring = new Float32Array(period);
    let last = 0;
    for (let i = 0; i < period; i++) { last = last * 0.45 + (Math.random() * 2 - 1) * 0.55; ring[i] = last; }
    const loss = 0.4985 - Math.max(0, (m - 60) * 0.00006);
    for (let i = 0, p = 0; i < len; i++) { const q = (p + 1) % period; d[i] = ring[p]; ring[p] = (ring[p] + ring[q]) * loss; p = q; }
    for (let i = 0; i < 2000; i++) d[len - 1 - i] *= i / 2000;
    this.plucks.set(m, b);
    return b;
  }
  private guitar(t: number, m: number, vol: number, pan = 0) {
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.pluck(m); g.gain.value = vol; p.pan.value = pan;
    s.connect(g).connect(p); p.connect(this.music); p.connect(this.wet); s.start(t);
  }
  /** Sine-based voice with attack/decay; the building block for bells, boxes and bass. */
  private tone(t: number, f: number, vol: number, dur: number, o: { type?: OscillatorType; to?: number; attack?: number; out?: AudioNode; wet?: number; hold?: boolean } = {}) {
    const c = this.ctx!, osc = c.createOscillator(), g = c.createGain(), a = o.attack ?? 0.004;
    osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
    if (o.hold) g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, dur));
    osc.connect(g); g.connect(o.out ?? this.sfx);
    if (o.wet !== 0) { const w = c.createGain(); w.gain.value = o.wet ?? 0.6; g.connect(w).connect(this.wet); }
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  private box(t: number, m: number, vol: number, out: AudioNode = this.music) {
    const f = hz(m);
    this.tone(t, f, vol, 1.5, { out }); this.tone(t, f * 3.01, vol * 0.24, 0.5, { out }); this.tone(t, f * 5.4, vol * 0.1, 0.18, { out });
  }
  private hiss(t: number, vol: number, dur: number, freq: number, q: number, o: { type?: BiquadFilterType; to?: number; out?: AudioNode; attack?: number } = {}) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack ?? 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(o.out ?? this.sfx); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  private jingle(t: number, vol: number, out: AudioNode = this.sfx) {
    this.hiss(t, vol, 0.13, 8200, 5, { out });
    for (const f of [4210, 5390, 6730]) this.tone(t + Math.random() * 0.012, f * (0.985 + Math.random() * 0.03), vol * 0.16, 0.16, { out, wet: 0.15 });
  }

  /* ---------------- music ---------------- */
  private nextSong(delay: number) { this.play((this.song + 1) % SONGS.length, delay); }
  private play(i: number, delay: number) {
    const s = SONGS[i]; this.song = i;
    this.cur = { ...parse(s), bpm: s.bpm, swing: s.swing, per: s.beats };
    this.t0 = this.ctx!.currentTime + delay; this.ni = this.ci = 0;
  }
  private at(beat: number) {
    const c = this.cur!, w = Math.floor(beat), f = beat - w;
    // Western-swing feel: off-beats land late
    return this.t0 + ((w + (c.swing && Math.abs(f - 0.5) < 0.01 ? 0.62 : f)) * 60) / c.bpm;
  }
  private schedule() {
    const c = this.ctx, p = this.cur;
    if (!c || !p || c.state !== 'running') return;
    const until = c.currentTime + 0.3, lead = this.scn === 'title' ? 0 : 1;
    while (this.ni < p.notes.length && this.at(p.notes[this.ni].beat) < until) {
      const n = p.notes[this.ni++], t = Math.max(c.currentTime, this.at(n.beat)), up = n.midi < 72 ? 12 : 0;
      this.box(t, n.midi + up, 0.13);
      this.guitar(t, n.midi - (n.midi >= 72 ? 12 : 0), 0.3, -0.2);
      if (n.len >= 2) { this.guitar(t + 0.03, n.midi - 12, 0.12, 0.3); }
    }
    while (this.ci < p.chords.length && this.at(p.chords[this.ci].beat) < until) {
      const h = p.chords[this.ci++];
      for (let b = 0; b < h.len; b++) {
        const t = Math.max(c.currentTime, this.at(h.beat + b)), root = b === 0, fifth = p.per === 4 && b === 2;
        if (root || fifth) this.tone(t, hz(h.tones[fifth ? 2 : 0] - 12), 0.3, 0.55, { type: 'triangle', out: this.music, wet: 0.1 });
        // fingerpicked pattern through the chord
        const pick = [0, 2, 1, 3][b % 4];
        this.guitar(t, h.tones[pick] + 12, 0.13, 0.35);
        this.guitar(this.at(h.beat + b + 0.5), h.tones[[2, 3, 2, 1][b % 4]] + 12, 0.09, 0.45);
        if (lead && !root) this.jingle(t, 0.012, this.music);
      }
      // soft pedal-steel swell
      const t = this.at(h.beat), d = (h.len * 60) / p.bpm;
      for (const n of [h.tones[1] + 12, h.tones[2] + 12]) this.tone(t, hz(n) * 0.985, 0.022, d * 1.05, { type: 'triangle', to: hz(n), attack: d * 0.3, out: this.music, wet: 1 });
    }
    if (this.at(p.beats) < c.currentTime + 0.2) this.nextSong(1.6);
  }

  /* ---------------- moments ---------------- */
  private get now() { return this.ctx ? this.ctx.currentTime + 0.01 : 0; }
  private get mute() { return !this.ctx || this.ctx.state !== 'running'; }

  ready() { if (this.mute) return; const t = this.now; this.box(t, 79, 0.07, this.sfx); this.box(t + 0.09, 84, 0.08, this.sfx); }
  drop(special: boolean) {
    if (this.mute) return;
    const t = this.now;
    this.tone(t, 1250, 0.09, 1, { to: 420, attack: 0.05 });
    this.jingle(t, 0.12); this.jingle(t + 0.12, 0.09);
    if (special) for (let i = 0; i < 6; i++) this.box(t + 0.1 + i * 0.15, 84 - i * 2, 0.05, this.sfx);
  }
  delivered(special: boolean) {
    if (this.mute) return;
    const t = this.now;
    this.tone(t, 150, 0.4, 0.22, { to: 60, wet: 0.1 }); // soft landing
    if (!special) {
      [67, 71, 74, 79, 83, 86, 91].forEach((m, i) => this.box(t + 0.04 + i * 0.065, m, 0.16, this.sfx));
      for (const m of [55, 62, 67, 71]) this.guitar(t + 0.05 + (m - 55) * 0.004, m, 0.22);
      this.hiss(t, 0.08, 0.9, 6000, 0.8, { type: 'highpass', attack: 0.15 });
      for (let i = 0; i < 4; i++) this.jingle(t + i * 0.13, 0.1);
      return;
    }
    // Cotton Street: a warm choir swell under a long spiral of bells, ending on a big open G chord
    const swell = (at: number, tones: number[], d: number, v: number) => {
      for (const m of tones) for (const k of [0.997, 1.004]) this.tone(at, hz(m) * k, v, d, { type: 'triangle', attack: d * 0.3, wet: 1.2, hold: true });
    };
    swell(t, [55, 59, 62, 67], 2.7, 0.05); swell(t + 2.2, [48, 55, 60, 64, 67], 2.7, 0.05); swell(t + 4.4, [50, 57, 62, 66, 69], 2.2, 0.05); swell(t + 6.2, [43, 55, 59, 62, 67, 71], 4.6, 0.055);
    [79, 83, 86, 91, 86, 83, 84, 88, 91, 96, 91, 88, 81, 86, 90, 93, 90, 86, 83, 86, 91, 95, 98, 103].forEach((m, i) => this.box(t + 0.15 + i * 0.262, m, 0.085, this.sfx));
    // the opening of Silent Night, on guitar, tucked inside it
    ([[74, 0], [76, 0.75], [74, 1], [71, 1.5], [74, 3], [76, 3.75], [74, 4], [71, 4.5]] as const).forEach(([m, b]) => this.guitar(t + 6.4 + b * 0.62, m, 0.34));
    for (let i = 0; i < 26; i++) this.jingle(t + i * 0.3, 0.07);
    for (let i = 0; i < 9; i++) this.bark(t + 0.5 + i * 0.42 + Math.random() * 0.2, i % 3, 0.8);
  }
  star(streak: number) {
    if (this.mute) return;
    const scale = [79, 81, 83, 86, 88, 91, 93, 95], m = scale[Math.min(streak - 1, scale.length - 1)];
    this.box(this.now, m, 0.11, this.sfx); this.box(this.now + 0.05, m + 12, 0.05, this.sfx);
  }
  /** A quick bluegrass lick for finding an Austin easter egg. */
  egg() { if (!this.mute) { const t = this.now; [67, 70, 71, 74, 76, 79, 76, 79, 83].forEach((m, i) => this.guitar(t + i * 0.085, m, 0.5, i % 2 ? 0.3 : -0.3)); this.box(t + 0.8, 91, 0.13, this.sfx); } }
  whoosh() { if (!this.mute) { const t = this.now; this.hiss(t, 0.22, 0.8, 500, 0.9, { to: 3200, attack: 0.12 }); [84, 88, 91, 96].forEach((m, i) => this.box(t + i * 0.05, m, 0.05, this.sfx)); } }
  firework() {
    if (this.mute) return;
    const t = this.now + 0.12, v = 0.5 + Math.random() * 0.5;
    this.tone(t, 120, 0.3 * v, 0.6, { to: 38, wet: 0.8 }); this.hiss(t, 0.16 * v, 0.7, 900, 0.5, { to: 160, type: 'lowpass' });
    for (let i = 0; i < 7; i++) this.hiss(t + 0.25 + Math.random() * 0.7, 0.03 * v, 0.05, 5200, 2);
  }
  private fanfare() {
    const t = this.now + 0.1;
    const horn = (at: number, m: number, d: number) => { for (const k of [0.996, 1.003]) this.tone(at, hz(m) * k, 0.045, d, { type: 'sawtooth', attack: 0.04, wet: 1, hold: true }); };
    ([[55, 0, 0.3], [60, 0.3, 0.3], [64, 0.6, 0.3], [67, 0.9, 0.7], [64, 1.6, 0.25], [67, 1.9, 1.7]] as const).forEach(([m, b, d]) => { horn(t + b, m, d); horn(t + b, m + 4 - (m === 60 ? 0 : 1), d); });
    for (let i = 0; i < 14; i++) { this.box(t + 1.9 + i * 0.07, 72 + [0, 4, 7, 12, 16, 19, 24][i % 7], 0.08, this.sfx); this.jingle(t + i * 0.24, 0.09); }
  }
  /** who: 0 Boston terrier (snappy), 1 black doodle (deep), 2 golden doodle (bright). */
  private bark(t: number, who: number, vol: number) {
    const f = [520, 235, 330][who] * (0.94 + Math.random() * 0.12), d = [0.09, 0.17, 0.14][who], c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain(), form = c.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.8, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + d * 0.3); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d);
    form.type = 'bandpass'; form.frequency.setValueAtTime(f * 2, t); form.frequency.linearRampToValueAtTime(f * 3.6, t + d * 0.35); form.frequency.linearRampToValueAtTime(f * 1.6, t + d); form.Q.value = 1.6;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3 * vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(form).connect(g); g.connect(this.sfx); const w = c.createGain(); w.gain.value = 0.35; g.connect(w).connect(this.wet);
    o.start(t); o.stop(t + d + 0.03);
    this.hiss(t, 0.07 * vol, d * 0.8, f * 4, 1.2);
  }

  /** Per-frame ambience: bells that keep step with the reindeer, wind, and dogs when Cotton Street is close. */
  update(dt: number, speed: number, boost: boolean, dogDist: number) {
    if (this.mute || this.paused) return;
    const t = this.now;
    this.bellClock -= dt * (0.7 + speed * 1.9);
    if (this.bellClock <= 0 && speed > 0.12 && this.scn !== 'title') { this.bellClock = 1; this.jingle(t, 0.022 + speed * 0.016); this.jingle(t + 0.16 / (0.5 + speed), 0.012 + speed * 0.01); }
    this.wind.gain.setTargetAtTime(this.scn === 'title' ? 0.008 : 0.008 + speed * 0.022 + (boost ? 0.05 : 0), t, 0.25);
    this.windF.frequency.setTargetAtTime(320 + speed * 330 + (boost ? 500 : 0), t, 0.3);
    if (dogDist < 80) {
      this.barkClock -= dt;
      if (this.barkClock <= 0) {
        const near = 1 - dogDist / 80, who = Math.floor(Math.random() * 3);
        this.barkClock = 0.5 + Math.random() * (2.2 - near * 1.3);
        this.bark(t, who, 0.18 + near * 0.6);
        if (Math.random() < 0.6) this.bark(t + 0.2 + who * 0.03, who, 0.15 + near * 0.55);
      }
    }
  }
}
