import type { ReactNode } from "react";

/** 기다리는 연출 도중에도 늘 최신 값을 읽도록 상태를 컴포넌트 밖에 둔다. useSyncExternalStore로 그린다. */
export function createStore<S>(value: S) {
  const subs = new Set<() => void>();
  const store = {
    get: () => value,
    set: (next: S | ((prev: S) => S)) => {
      value = next instanceof Function ? next(value) : next;
      subs.forEach((f) => f());
    },
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => { subs.delete(f); };
    },
  };
  return store;
}

/** 눈·먼지(뒤)와 폭죽(앞) */
class Effects {
  private bits: { x: number; y: number; vx: number; vy: number; life: number; fade: number; size: number; angle: number; spin: number; color: string; shape: number }[] = [];
  private air;
  private w = 0;
  private h = 0;
  private t = 0;
  constructor(private stage: HTMLElement, private back: HTMLCanvasElement, private front: HTMLCanvasElement, private snow: boolean) {
    this.air = Array.from({ length: snow ? 110 : 40 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.4, v: 0.02 + Math.random() * 0.05, w: Math.random() * 6 }));
  }
  burst(x: number, y: number, color: string, n: number, pow = 1) {
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * 6.28;
      const v = (90 + Math.random() * 420) * pow;
      this.bits.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 140 * pow, life: 1, fade: 0.5 + Math.random() * 0.7, size: 2 + Math.random() * 6,
        angle, spin: (Math.random() - 0.5) * 12, color: Math.random() < 0.3 ? "#fff" : color, shape: i % 3,
      });
    }
  }
  frame(dt: number) {
    const { clientWidth: w, clientHeight: h } = this.stage;
    const box = this.stage.getBoundingClientRect();
    if (!w || box.bottom < 0 || box.top > innerHeight) return; // 다른 탭이거나 화면 밖
    const b = this.back.getContext("2d")!;
    const f = this.front.getContext("2d")!;
    if (this.w !== w || this.h !== h) {
      [this.w, this.h] = [w, h];
      const d = Math.min(2, devicePixelRatio);
      for (const c of [b, f]) {
        c.canvas.width = w * d;
        c.canvas.height = h * d;
        c.setTransform(d, 0, 0, d, 0, 0);
      }
    }
    this.t += dt;
    b.clearRect(0, 0, w, h);
    b.fillStyle = this.snow ? "#fff" : "#FFD27A";
    for (const o of this.air) {
      o.y += (this.snow ? 1 : -0.4) * o.v * dt;
      if (o.y > 1.02) o.y = -0.02;
      if (o.y < -0.02) o.y = 1.02;
      b.globalAlpha = this.snow ? 0.35 + o.r / 5 : 0.12 + 0.12 * Math.sin(this.t + o.w);
      b.beginPath();
      b.arc((o.x + Math.sin(this.t * 0.5 + o.w) * 0.012) * w, o.y * h, o.r, 0, 7);
      b.fill();
    }
    f.clearRect(0, 0, w, h);
    this.bits = this.bits.filter((p) => (p.life -= dt * p.fade) > 0);
    for (const p of this.bits) {
      p.vy += 620 * dt;
      p.vx *= 1 - dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      f.save();
      f.globalAlpha = Math.min(1, p.life * 2);
      f.translate(p.x, p.y);
      f.rotate(p.angle);
      f.fillStyle = p.color;
      f.beginPath();
      if (p.shape === 0) f.rect(-p.size, -p.size / 2, p.size * 2, p.size);
      else if (p.shape === 1) f.arc(0, 0, p.size / 2, 0, 7);
      else for (let i = 0; i < 8; i++) f.lineTo(Math.cos(i * 0.785) * p.size * (i % 2 ? 0.35 : 1.3), Math.sin(i * 0.785) * p.size * (i % 2 ? 0.35 : 1.3));
      f.fill();
      f.restore();
    }
  }
}

export interface Choice { v: string; name: string; sub?: string; small?: string; val?: string; off?: boolean }
export interface Dialog {
  title: string;
  sub?: string;
  body?: ReactNode;
  /** 고르는 줄 */
  opts?: Choice[];
  /** 아래 버튼. v가 "x"면 Esc로도 닫힌다. */
  btns?: { v: string; label: string; pri?: boolean }[];
}

/** 무대 하나: 연출 기다리기, 폭죽, 창, 포커스 되돌리기 */
export class Stage {
  /** 연출 중에는 다른 조작을 막는다 */
  private locked = false;
  readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  readonly dialog = createStore<(Dialog & { done: (v: string) => void }) | null>(null);
  private el: HTMLElement | null = null;
  private fx: Effects | null = null;
  private waits = new Set<() => void>();
  private last: HTMLElement | null = null;
  constructor(private snow: boolean) {}

  get busy() { return this.locked; }
  lock(on: boolean) { this.locked = on; }

  mount(el: HTMLElement) {
    this.el = el;
    if (this.still) return;
    const [back, front] = [...el.querySelectorAll("canvas")];
    const fx = new Effects(el, back, front, this.snow);
    this.fx = fx;
    let id = 0;
    let t0 = performance.now();
    const loop = (t: number) => {
      fx.frame(Math.min(0.05, Math.max(0, (t - t0) / 1000)));
      t0 = t;
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }

  /** 연출 시간. 움직임 줄이기를 켰으면 기다리지 않는다(결과를 읽어야 하는 곳은 always). */
  wait(ms: number, always = false) {
    if (this.still && !always) return Promise.resolve();
    return new Promise<void>((ok) => {
      const done = () => { clearTimeout(id); this.waits.delete(done); ok(); };
      const id = setTimeout(done, ms);
      this.waits.add(done);
    });
  }
  skip = () => [...this.waits].forEach((f) => f());

  /** target(무대 안 선택자)의 가운데에서 폭죽 */
  burst(target: string, color: string, n: number, pow = 1, dx = 0, dy = 0) {
    const el = this.el?.querySelector(target);
    if (!el || !this.fx) return;
    const a = el.getBoundingClientRect();
    const b = this.el!.getBoundingClientRect();
    this.fx.burst(a.left - b.left + a.width / 2 + dx, a.top - b.top + a.height / 2 + dy, color, n, pow);
  }

  /** 창이나 연출이 끝나면 돌아올 자리를 기억한다. */
  remember() {
    const a = document.activeElement;
    if (a instanceof HTMLElement && this.el?.contains(a) && !a.closest("[data-over]")) this.last = a;
  }
  restore() {
    // 연 상자처럼 사라진 버튼이면 주 버튼으로
    const to = this.last?.isConnected && !this.last.matches(":disabled") ? this.last : this.el?.querySelector<HTMLElement>("[data-main]");
    to?.focus({ preventScroll: true });
  }

  /** 창을 띄우고 누른 값을 돌려준다. */
  ask(d: Dialog): Promise<string> {
    this.remember();
    return new Promise((ok) => this.dialog.set({ ...d, done: (v) => { this.dialog.set(null); ok(v); } }));
  }
  onKey = (e: React.KeyboardEvent) => {
    const d = this.dialog.get();
    if (d) {
      if (e.key === "Escape" && d.btns?.some((b) => b.v === "x")) d.done("x");
    } else if (this.busy && [" ", "Enter", "Escape"].includes(e.key)) {
      e.preventDefault();
      this.skip();
    }
  };
}
