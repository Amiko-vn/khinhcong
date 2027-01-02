/** Âm thanh tổng hợp hoàn toàn bằng WebAudio: gió, tiếng áo, đàn tranh ngũ cung ngẫu hứng. */
export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private music!: GainNode; private wind!: GainNode; private windF!: BiquadFilterNode; private fall!: GainNode; private noise!: AudioBuffer; private hum!: GainNode; private rumble!: GainNode; private next = 0; private deg = 7; muted = false;

  start() {
    if (this.c) { void this.c.resume(); return; }
    const c = this.c = new AudioContext(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.7; this.out.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(); return [g, b] as const; };
    [this.wind, this.windF] = loop('bandpass', 420, 0.7); [this.fall] = loop('lowpass', 900, 0.3);
    [this.rumble] = loop('lowpass', 95, 0.6);
    this.hum = c.createGain(); this.hum.gain.value = 0; this.hum.connect(this.out); for (const [f, v] of [[73.4, 0.5], [110, 0.34], [146.9, 0.3], [147.5, 0.24], [220.4, 0.12]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.value = v; o.connect(g).connect(this.hum); o.start(); }
    this.music = c.createGain(); this.music.gain.value = 0.34; this.music.connect(this.out);
    const dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(); dl.delayTime.value = 0.41; fb.gain.value = 0.46; lp.frequency.value = 1900; this.music.connect(dl).connect(lp).connect(fb).connect(dl); lp.connect(this.out);
    this.next = c.currentTime + 1;
  }
  suspend() { void this.c?.suspend(); }
  toggle() { this.muted = !this.muted; if (this.c) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.c.currentTime, 0.05); return this.muted; }

  private pluck(f: number, t: number, v: number) {
    const c = this.c!; if (c.state !== 'running') return; // tiếng còn bị trình duyệt khoá: bỏ qua, kẻo lúc mở khoá dồn hết ra một lượt
    const n = Math.floor(c.sampleRate / f), L = Math.floor(c.sampleRate * 2.4), b = c.createBuffer(1, L, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - Math.abs(i / n - 0.5));
    for (let i = n; i < L; i++) d[i] = (d[i - n] * 0.52 + d[i - n + 1] * 0.476) * 0.9995;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.setValueAtTime(1, t); if (Math.random() < 0.25) { s.playbackRate.setValueAtTime(0.944, t); s.playbackRate.linearRampToValueAtTime(1, t + 0.13); }
    g.gain.value = v; s.connect(g).connect(this.music); s.start(t);
  }
  private hz(k: number) { const S = [0, 2, 4, 7, 9]; return 146.83 * 2 ** ((S[((k % 5) + 5) % 5] + Math.floor(k / 5) * 12) / 12); }
  private burst(f0: number, f1: number, dur: number, v: number, q = 1.2) {
    const c = this.c; if (c?.state !== 'running') return; const t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = q;
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur + 0.05);
  }
  event(e: string) {
    if (!this.c) return;
    const m: Record<string, [number, number, number, number]> = { step: [900, 300, 0.07, 0.05], jump: [500, 1500, 0.22, 0.2], air1: [600, 2100, 0.28, 0.26], air2: [700, 2500, 0.32, 0.28], air3: [800, 3100, 0.42, 0.32], dash: [2600, 420, 0.5, 0.5], leap: [220, 2800, 0.75, 0.6], land: [420, 140, 0.16, 0.3], hardland: [300, 60, 0.4, 0.75], kick: [700, 260, 0.1, 0.2], vault: [600, 1700, 0.2, 0.2], eave: [600, 2300, 0.4, 0.3], tree: [2400, 4200, 0.32, 0.26], splash: [1500, 600, 0.26, 0.26], drown: [900, 120, 0.7, 0.6], glide: [500, 900, 0.5, 0.14], mount: [900, 5200, 0.5, 0.3], file: [500, 2600, 0.7, 0.22], unmount: [4200, 800, 0.4, 0.2],
      palm1: [500, 1300, 0.16, 0.16], palm2: [560, 1500, 0.16, 0.16], palm3: [320, 1100, 0.3, 0.2], palm4: [420, 1900, 0.42, 0.3], palm5: [180, 1500, 0.72, 0.3], palm9: [140, 1300, 0.9, 0.34], palm10: [90, 900, 1.4, 0.4], palm11: [1600, 70, 1.3, 0.4], hit11: [60, 1500, 1.5, 0.8], hit9: [900, 90, 0.8, 0.8], palm16: [120, 900, 0.95, 0.34], palm17: [160, 1800, 1.2, 0.34], palm18: [2200, 300, 0.8, 0.3], palm19: [300, 3600, 1.1, 0.34], hit16: [700, 60, 0.6, 0.7], hit17: [240, 2400, 0.9, 0.6], hit18: [3200, 120, 0.7, 0.7], hit19: [5200, 160, 1.6, 0.6], hit10: [700, 45, 1.3, 1], hit1: [1500, 260, 0.26, 0.42], hit2: [1700, 300, 0.26, 0.42], hit3: [1300, 150, 0.45, 0.62], hit4: [2100, 300, 0.6, 0.5], hit5: [1100, 70, 0.95, 0.9] };
    if (m[e]) this.burst(...m[e]);
    if (e === 'hit3' || e === 'hit5' || e === 'hit10') this.burst(130, 42, e === 'hit3' ? 0.35 : 0.7, 0.9, 2.5);
    if (e === 'empty') this.burst(260, 200, 0.12, 0.2, 5);
    const t = this.c.currentTime; if (e.startsWith('air')) this.pluck(this.hz(9 + +e[3] * 2), t, 0.5); if (e === 'file') [9, 11, 14, 16].forEach((k, i) => this.pluck(this.hz(k), t + i * 0.09, 0.4)); if (e === 'mount') [12, 16, 19].forEach((k, i) => this.pluck(this.hz(k), t + i * 0.045, 0.5)); if (e === 'soar') [7, 11, 14, 16].forEach((k, i) => this.pluck(this.hz(k), t + i * 0.06, 0.4)); if (e === 'leap') [5, 7, 9, 12].forEach((k, i) => this.pluck(this.hz(k), t + i * 0.05, 0.5));
  }
  /** Hái (`true`) hay gieo tiên thảo. */
  herb(got: boolean) { if (!this.c) return; this.burst(got ? 1700 : 500, got ? 3600 : 240, 0.16, 0.16); (got ? [9, 12, 14] : [5, 7]).forEach((k, j) => this.pluck(this.hz(k), this.c!.currentTime + 0.12 + j * 0.07, 0.55)); }
  /** Mỗi câu nói của một đạo hữu mở đầu bằng hai nốt riêng của người đó. */
  word(who: string) { if (!this.c) return; const k = { hac: 9, nhuoc: 11, lang: 5, huyen: 7, yen: 8, chu: 4, man: 13, quy: 2, kiem: 3, mon: 10, coco: 3, lacthan: 12, loitrach: 1, nude: 6, ngu: 5, nghiem: 2, dao: 12, trieu: 6, tuyet: 9, phong: 4, cung: 1, diep: 13, hoa: 10, lien: 11, phi: 12, tinh: 8, long: 14, phuong: 7, nguyet: 6 }[who] ?? 9; [k, k + 2].forEach((d, j) => this.pluck(this.hz(d), this.c!.currentTime + j * 0.11, 0.4)); }
  /** Một nốt cổ cầm trầm, `v` to nhỏ theo khoảng cách. */
  qin(v: number) { if (!this.c) return; this.tone = Math.max(-3, Math.min(9, this.tone + [-3, -2, -1, 1, 1, 2, 3][Math.floor(Math.random() * 7)])); const t = this.c.currentTime; this.pluck(this.hz(this.tone), t, 0.9 * v); if (Math.random() < 0.22) this.pluck(this.hz(this.tone - 5), t + 0.02, 0.6 * v); }
  private tone = 3;
  /** Một hơi sáo trúc dài `len` giây: tiếng trong, có hơi thở và rung nhẹ về cuối. */
  flute(v: number, len: number) {
    const c = this.c; if (c?.state !== 'running' || v < 0.01) return; this.air = Math.max(4, Math.min(14, this.air + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)])); const t = c.currentTime + 0.01, f = this.hz(this.air), g = c.createGain(), lfo = c.createOscillator(), dep = c.createGain(), br = c.createBufferSource(), bf = c.createBiquadFilter(), bg = c.createGain(), T = len * 0.96;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.30 * v, t + 0.09); g.gain.setTargetAtTime(0.20 * v, t + 0.12, 0.25); g.gain.setTargetAtTime(0.0001, t + T, 0.10); lfo.frequency.value = 5.1; dep.gain.setValueAtTime(0, t); dep.gain.linearRampToValueAtTime(f * 0.007, t + Math.max(0.3, T * 0.8)); lfo.connect(dep); for (const [k, a] of [[1, 1], [2, 0.20], [3, 0.07]]) { const o = c.createOscillator(), h = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * k * 0.985, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.07); dep.connect(o.frequency); h.gain.value = a; o.connect(h).connect(g); o.start(t); o.stop(t + T + 0.6); }
    br.buffer = this.noise; br.loop = true; bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 2.5; bg.gain.value = 0.16; br.connect(bf).connect(bg).connect(g); br.start(t, Math.random() * 2); br.stop(t + T + 0.6); g.connect(this.music); lfo.start(t); lfo.stop(t + T + 0.6);
  }
  private air = 9;
  /** Tiếng chuông đồng lớn của tông môn: ngân rất lâu, các bồi âm lệch nhau nên tiếng cứ lượn sóng. */
  toll(v: number) {
    const c = this.c; if (c?.state !== 'running' || v < 0.01) return; const t = c.currentTime + 0.02; this.burst(420, 130, 0.12, 0.35 * v, 1.5);
    for (const [k, a, d] of [[0.5, 0.55, 9], [1, 1, 7.5], [1.004, 0.6, 7], [1.19, 0.5, 5], [1.5, 0.34, 4], [2, 0.42, 3.4], [2.52, 0.22, 2.2], [3.02, 0.16, 1.6], [4.1, 0.10, 0.9]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 110 * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * a * v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.out); o.start(t); o.stop(t + d + 0.1); }
  }
  chime(i: number) { if (this.c) [0, 2, 4, 7].forEach((k, j) => this.pluck(this.hz(10 + (i % 5) + k), this.c!.currentTime + j * 0.09, 0.85)); }
  /** Tiếng ngân lúc tĩnh toạ (`sit`) và tiếng trời gầm lúc độ kiếp (`dark`), 0 tới 1. */
  mood(sit: number, dark: number) { const c = this.c; if (!c || c.state !== 'running') return; this.hum.gain.setTargetAtTime(sit * 0.20, c.currentTime, 0.6); this.rumble.gain.setTargetAtTime(dark * 0.9, c.currentTime, 0.5); }
  /** Sấm: `v` to nhỏ, `late` chậm mấy giây sau tia chớp. */
  thunder(v: number, late: number) {
    const c = this.c; if (c?.state !== 'running') return; const t = c.currentTime + late;
    for (const [type, f0, f1, dur, k] of [['highpass', 2600, 900, 0.16, 0.5], ['lowpass', 1500, 160, 0.7, 1.1], ['lowpass', 320, 45, 2.6, 1.5]] as [BiquadFilterType, number, number, number, number][]) {
      const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, v * k * 0.6), t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 0.3, dur + 0.05);
    }
  }
  /** Thiên lôi đang tụ: tiếng rít cao dần tới lúc đánh. */
  charge(dur: number) { const c = this.c; if (c?.state !== 'running') return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(1250, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + dur * 0.9); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02); }
  /** Một giọng thú: `f` các mốc cao độ, `rough` độ khàn, qua hai khoang cộng hưởng `res`. */
  private voice(f: number[], dur: number, v: number, type: OscillatorType, rough: number, res: number[]) {
    const c = this.c; if (c?.state !== 'running' || v < 0.02) return; const t = c.currentTime, g = c.createGain(), o = c.createOscillator(), o2 = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), n = c.createBufferSource(), ng = c.createGain();
    o.type = o2.type = type; const step = dur / (f.length - 1); f.forEach((x, i) => { if (i) { o.frequency.exponentialRampToValueAtTime(x, t + i * step); o2.frequency.exponentialRampToValueAtTime(x * 1.497, t + i * step); } else { o.frequency.setValueAtTime(x, t); o2.frequency.setValueAtTime(x * 1.497, t); } });
    lfo.frequency.value = 27 + rough * 14; lg.gain.value = f[0] * rough * 0.35; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); n.buffer = this.noise; ng.gain.value = 0.5 + rough;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.12); g.gain.setTargetAtTime(v * 0.75, t + dur * 0.15, dur * 0.2); g.gain.setTargetAtTime(0.0001, t + dur * 0.62, dur * 0.12);
    for (const r of res) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = r; b.Q.value = 1.6; o.connect(b); o2.connect(b); n.connect(ng).connect(b); b.connect(g); } g.connect(this.out); for (const s of [o, o2, lfo]) { s.start(t); s.stop(t + dur * 1.3); } n.start(t, Math.random(), dur * 1.3);
  }
  /** Tiếng điêu rít, `v` to nhỏ. */
  screech(v: number) { const k = 0.94 + Math.random() * 0.14; this.voice([1750 * k, 2750 * k, 2350 * k, 1500 * k], 0.85, v * 0.16, 'sawtooth', 0.10, [2300, 3600]); }
  /** Thanh Loan gọi: trong, ngân, lên rồi xuống. */
  trill(v: number) { const k = 0.96 + Math.random() * 0.08; this.voice([1180 * k, 1760 * k, 1570 * k, 2090 * k], 0.62, v * 0.11, 'sine', 0.05, [1700, 2900]); this.voice([590 * k, 880 * k, 785 * k, 1045 * k], 0.70, v * 0.07, 'sine', 0.05, [900, 1700]); }
  /** Tiếng giao long gầm. */
  roar(v: number, low = 1) { const k = (0.92 + Math.random() * 0.16) * low; this.voice([62 * k, 118 * k, 96 * k, 48 * k], 1.9, v * 0.75, 'sawtooth', 0.55, [210, 620, 1250]); this.burst(420, 90, 1.5, v * 0.45, 0.8); }
  /** Sói tru: ngân dài, vút lên rồi buông xuống. */
  howl(v: number) { const k = 0.92 + Math.random() * 0.16; this.voice([210 * k, 415 * k, 440 * k, 432 * k, 405 * k, 290 * k], 2.9, v * 0.34, 'triangle', 0.05, [430, 880]); this.voice([212 * k, 418 * k, 446 * k, 428 * k, 398 * k, 262 * k], 3.1, v * 0.16, 'sawtooth', 0.04, [460, 1300]); }
  /** Gằn trong cổ họng. */
  growl(v: number) { const k = 0.9 + Math.random() * 0.2; this.voice([84 * k, 96 * k, 90 * k, 78 * k], 0.95, v * 0.5, 'sawtooth', 0.8, [260, 700]); }
  /** Bò rừng rống: đục, dồn hơi. */
  bellow(v: number) { const k = 0.92 + Math.random() * 0.16; this.voice([98 * k, 152 * k, 138 * k, 82 * k], 1.6, v * 0.7, 'sawtooth', 0.32, [190, 470, 980]); this.burst(300, 120, 1.2, v * 0.3, 0.9); }
  /** Tiếng côn ca: dài, trầm, ngân lên rồi lả xuống như từ đáy biển vọng lại. */
  song(v: number, high = 1) { const k = (0.94 + Math.random() * 0.12) * high; this.voice([128 * k, 246 * k, 228 * k, 322 * k, 300 * k, 158 * k], 2.8, v * 0.34, 'sine', 0.05, [320, 760]); }
  /** Rắn khè. */
  hiss(v: number) { this.burst(5600, 3400, 1.0, v * 0.42, 0.7); this.burst(2600, 1900, 0.8, v * 0.16, 1.2); }
  /** Tiếng băng, tinh quang: chuỗi nốt trong vút chạy lên (`up`) hay vỡ xuống. */
  shimmer(up: boolean) { if (!this.c) return; const t = this.c.currentTime; (up ? [12, 14, 16, 19, 21] : [24, 21, 22, 17, 19, 14, 12]).forEach((k, i) => this.pluck(this.hz(k), t + i * (up ? 0.07 : 0.035), up ? 0.42 : 0.6)); this.burst(up ? 3200 : 5200, up ? 6400 : 1500, up ? 0.6 : 0.4, up ? 0.10 : 0.3, 1.4); }
  whoosh(v: number) { this.burst(320, 1500, 0.55, v * 0.6, 0.9); }
  /** Tiếng va trầm: đòn trúng thân, đầu húc vào đá. */
  thud(v = 0.9) { this.burst(210, 48, 0.34, v, 2); this.burst(1500, 380, 0.12, v * 0.35, 0.8); }
  /** Binh khí va nhau: một tiếng keng lanh lảnh, ngân ngắn. */
  clang(v: number) { const c = this.c; if (c?.state !== 'running') return; const t = c.currentTime, k = 0.92 + Math.random() * 0.2; [2093, 3176, 4710, 6240].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.11 / (i + 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42 / (1 + i * 0.5)); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.5); }); this.burst(2600, 900, 0.10, v * 0.5, 0.8); }
  /** Lên tầng: vài nốt đi lên; `big`: đột phá cảnh giới. */
  ascend(big: boolean) { if (this.c) (big ? [0, 2, 4, 5, 7, 9, 10, 12, 15] : [7, 9, 12]).forEach((k, i) => this.pluck(this.hz(k), this.c!.currentTime + i * (big ? 0.13 : 0.09), 0.85)); }
  update(speed: number, alt: number, fall: number) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime, k = Math.min(1, speed / 46);
    this.wind.gain.setTargetAtTime(0.035 + Math.min(1, alt / 200) * 0.05 + k * k * 0.5, t, 0.12); this.windF.frequency.setTargetAtTime(300 + k * 1100, t, 0.15); this.fall.gain.setTargetAtTime(fall * 0.45, t, 0.3);
    if (t > this.next) { // bước ngẫu nhiên trên thang ngũ cung, có nghỉ
      this.deg = Math.max(2, Math.min(14, this.deg + [-2, -1, -1, 1, 1, 2, 3, -3][Math.floor(Math.random() * 8)])); this.pluck(this.hz(this.deg), t, 0.4 + Math.random() * 0.3); if (Math.random() < 0.28) this.pluck(this.hz(this.deg - 5), t + 0.02, 0.42);
      this.next = t + [0.36, 0.36, 0.72, 0.72, 1.08, 2.4][Math.floor(Math.random() * 6)];
    }
  }
}
