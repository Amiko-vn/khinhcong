import type * as THREE from 'three';
import type { Step, Who } from './lore';

/** Một cuộc trò chuyện: chữ hiện dần, có câu hỏi thì chọn, người khác có thể nói xen vào. */
export interface Talk { id: Who; /** Người đứng trò chuyện cùng. */ host: Who; steps: Step[]; i: number; shown: number; age: number; at: () => THREE.Vector3; end: (() => void) | null }
export class Dialog {
  talk: Talk | null = null; constructor(private word: (id: Who) => void) {}
  private get step() { return this.talk?.steps[this.talk.i]; }
  get line() { const s = this.step; return !s ? '' : typeof s === 'string' ? s : 'q' in s ? s.q : s.s; }
  get text() { return this.line.slice(0, Math.ceil(this.talk?.shown ?? 0)); }
  get last() { const T = this.talk, s = this.step; return !!T && T.i >= T.steps.length - 1 && !(typeof s === 'object' && 'q' in s); }
  /** Các câu đáp để chọn, khi người kia đã hỏi xong. */
  get choices() { const s = this.step; return s && typeof s === 'object' && 'q' in s && this.talk!.shown >= s.q.length ? s.a : null; }
  get saying() { return !!this.talk && this.talk.shown < this.line.length; }
  open(host: Who, steps: Step[], at: Talk['at'], end: Talk['end'] = null) { if (!steps.length) { end?.(); return; } this.talk = { id: host, host, steps, i: 0, shown: 0, age: 0, at, end }; this.voice(); }
  private voice() { const T = this.talk!, s = this.step; T.id = (typeof s === 'object' ? s.who : undefined) ?? T.host; this.word(T.id); }
  private go() { const T = this.talk!; T.i++; T.shown = 0; if (T.i >= T.steps.length) { this.talk = null; T.end?.(); return; } this.voice(); }
  next() { const T = this.talk; if (!T) return; if (T.shown < this.line.length) { T.shown = this.line.length; return; } if (!this.choices) this.go(); }
  choose(i: number) { const T = this.talk, s = this.step; if (!T || !s || typeof s === 'string' || !('q' in s) || !this.choices || i >= s.a.length) return; const r = s.pick(i); if (r) T.steps.splice(T.i + 1, 0, s.who ? { who: s.who, s: r } : r); this.go(); }
  update(dt: number) { const T = this.talk; if (T) { T.age += dt; T.shown = Math.min(this.line.length, T.shown + dt * 46); } }
}
