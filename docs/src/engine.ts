// Rendering core for the site: loads the ttfx wasm engine once and paints
// sessions onto <canvas> with a custom painter. Block elements (█ ▀ ▄ ▌ ▐ ░ ▒ ▓
// and quadrants) are drawn as pixel-snapped rects so block art tiles with no
// seams at any size; everything else is drawn as a centred glyph.
import init, { Session, listEffects } from 'ttfx-node/web';
// The package's exports map hides wasm/, so reach the file by path.
export { Session };
import wasmUrl from '../node_modules/ttfx-node/wasm/ttfx_wasm_bg.wasm?url';

export const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
export const HIDDEN = 32;

/** Site palettes, crest → dim (the order --bands expects). */
export const PALETTES: Record<string, string> = {
  mono: '#ffffff,#e4e4e7,#c4c4cc,#9a9aa4,#6b6b75',
  neon: '#ffffff,#d4ff3a,#3be8ff,#8b5cff,#ff2e88',
  acid: '#f4ffd6,#d4ff3a,#a6e22e,#5f8f1c,#2b4210',
  ice: '#f0fdff,#9ff4ff,#3be8ff,#2a7bd4,#1d2f7a',
  hot: '#fff1f7,#ff9ac6,#ff2e88,#b3125c,#4f0a2b',
  amber: '#ffe9c4,#ffd58a,#f5b942,#f59e0b,#92400e',
};

let ready: Promise<void> | null = null;
let catalog: Array<{ name: string; about: string }> = [];

export function loadEngine(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await (init as unknown as (o: { module_or_path: string }) => Promise<unknown>)({
        module_or_path: wasmUrl,
      });
      catalog = listEffects();
      // Canvas glyphs need the web font before the first measure.
      try {
        await Promise.race([
          document.fonts.load(`700 32px ${MONO}`).then(() => document.fonts.ready),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
      } catch {
        /* fall back to system mono */
      }
    })();
  }
  return ready;
}

export function effects() {
  return catalog;
}

export { reducedMotion } from './motion';
import { reducedMotion } from './motion';

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- blocks ---

type Rect = [x: number, y: number, w: number, h: number, a?: number];
const BLOCKS = new Map<number, Rect[]>();
(() => {
  const F: Rect = [0, 0, 1, 1];
  BLOCKS.set(0x2588, [F]);
  BLOCKS.set(0x2580, [[0, 0, 1, 0.5]]);
  BLOCKS.set(0x2584, [[0, 0.5, 1, 0.5]]);
  BLOCKS.set(0x258c, [[0, 0, 0.5, 1]]);
  BLOCKS.set(0x2590, [[0.5, 0, 0.5, 1]]);
  for (let k = 1; k <= 7; k++) BLOCKS.set(0x2580 + k, [[0, 1 - k / 8, 1, k / 8]]); // ▁..▇
  for (let k = 1; k <= 7; k++) BLOCKS.set(0x2590 - k, [[0, 0, k / 8, 1]]); // ▏..▉
  BLOCKS.set(0x2591, [[0, 0, 1, 1, 0.25]]);
  BLOCKS.set(0x2592, [[0, 0, 1, 1, 0.5]]);
  BLOCKS.set(0x2593, [[0, 0, 1, 1, 0.75]]);
  BLOCKS.set(0x2594, [[0, 0, 1, 0.125]]);
  BLOCKS.set(0x2595, [[0.875, 0, 0.125, 1]]);
  const UL: Rect = [0, 0, 0.5, 0.5];
  const UR: Rect = [0.5, 0, 0.5, 0.5];
  const LL: Rect = [0, 0.5, 0.5, 0.5];
  const LR: Rect = [0.5, 0.5, 0.5, 0.5];
  BLOCKS.set(0x2596, [LL]);
  BLOCKS.set(0x2597, [LR]);
  BLOCKS.set(0x2598, [UL]);
  BLOCKS.set(0x2599, [UL, LL, LR]);
  BLOCKS.set(0x259a, [UL, LR]);
  BLOCKS.set(0x259b, [UL, UR, LL]);
  BLOCKS.set(0x259c, [UL, UR, LR]);
  BLOCKS.set(0x259d, [UR]);
  BLOCKS.set(0x259e, [UR, LL]);
  BLOCKS.set(0x259f, [UR, LL, LR]);
})();

// ----------------------------------------------------------------- stage ---

export interface StageOpts {
  /** Optional canvas that receives a copy of each frame (blurred by CSS). */
  glow?: HTMLCanvasElement | null;
  /** Cell height / cell width. 2 ≈ a terminal cell, keeps block art square. */
  aspect?: number;
  /** Max cell width in CSS px. */
  maxCell?: number;
  /** Element whose width the grid fills (default: canvas parent). */
  fitTo?: HTMLElement;
  /** Demo canvases animate even under prefers-reduced-motion (default: settle instantly). */
  alwaysAnimate?: boolean;
  /** Pause stepping while the canvas is scrolled out of view (default true). */
  pauseOffscreen?: boolean;
}

export interface PlayOpts {
  seed?: number;
  palette?: string;
  background?: string;
  bands?: boolean;
  cols?: number;
  rows?: number;
  /** Extra columns / rows of room around the text (when cols/rows unset). */
  padX?: number;
  padY?: number;
  fps?: number;
  /** Give up after this long (ms). */
  maxMs?: number;
  onFrame?: (frame: number, buf: Buffers) => void;
}

export interface Buffers {
  symbols: Uint32Array;
  fg: Uint32Array;
  bg: Uint32Array;
  flags: Uint8Array;
}

export type PlayResult = 'done' | 'cancelled' | 'timeout' | 'error';

export class Stage {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private glow: HTMLCanvasElement | null;
  private gctx: CanvasRenderingContext2D | null;
  private aspect: number;
  private maxCell: number;
  private fitTo: HTMLElement;
  private still: boolean;
  private session: Session | null = null;
  private buf: Buffers | null = null;
  private cols = 0;
  private rows = 0;
  private cw = 0;
  private ch = 0;
  private raf = 0;
  private token = 0;
  private finish: ((r: PlayResult) => void) | null = null;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  visible = true;
  paused = false;
  frame = 0;

  constructor(canvas: HTMLCanvasElement, opts: StageOpts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.glow = opts.glow ?? null;
    this.gctx = this.glow ? this.glow.getContext('2d') : null;
    this.aspect = opts.aspect ?? 2;
    this.maxCell = opts.maxCell ?? 24;
    this.fitTo = opts.fitTo ?? canvas.parentElement!;
    this.still = reducedMotion && !opts.alwaysAnimate;
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.fitTo);
    this.io = new IntersectionObserver((es) => {
      for (const e of es) this.visible = e.isIntersecting;
    });
    if (opts.pauseOffscreen !== false) this.io.observe(canvas);
  }

  /** Grid size the engine will use for this text with these options. */
  static gridFor(text: string, o: PlayOpts) {
    const lines = text.split('\n');
    const widest = lines.reduce((m, l) => Math.max(m, [...l].length), 1);
    return {
      cols: o.cols ?? widest + (o.padX ?? 4),
      rows: o.rows ?? lines.length + (o.padY ?? 4),
    };
  }

  play(text: string, effect: string, o: PlayOpts = {}): Promise<PlayResult> {
    this.stop();
    const token = ++this.token;
    const { cols, rows } = Stage.gridFor(text, o);
    let session: Session;
    try {
      session = new Session(
        text,
        effect,
        cols,
        rows,
        o.seed ?? ((Math.random() * 1e6) | 0),
        o.fps ?? 60,
        o.palette,
        o.background,
        o.bands ?? false,
      );
    } catch (e) {
      console.warn('ttfx session failed', effect, e);
      return Promise.resolve('error');
    }
    this.session = session;
    this.frame = 0;
    this.setGrid(session.width(), session.height());

    return new Promise<PlayResult>((resolve) => {
      this.finish = (r) => {
        if (this.finish === null) return;
        this.finish = null;
        cancelAnimationFrame(this.raf);
        this.release();
        resolve(r);
      };

      if (this.still) {
        // Jump straight to the settled frame.
        let n = 0;
        try {
          while (session.step() && n++ < 20000) {}
        } catch {}
        this.paint();
        this.finish('done');
        return;
      }

      const interval = 1000 / (o.fps ?? 60);
      const start = performance.now();
      let last = 0;
      const tick = (now: number) => {
        if (token !== this.token || !this.finish) return;
        if (o.maxMs && now - start > o.maxMs) {
          this.finish('timeout');
          return;
        }
        if (!this.paused && this.visible && now - last >= interval - 1) {
          last = now;
          let alive = true;
          try {
            alive = session.step();
          } catch {
            alive = false;
          }
          this.frame++;
          try {
            this.paint();
            if (o.onFrame && this.buf) o.onFrame(this.frame, this.buf);
          } catch {
            alive = false;
          }
          if (!alive) {
            this.finish('done');
            return;
          }
        }
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    });
  }

  stop() {
    this.token++;
    if (this.finish) this.finish('cancelled');
  }

  destroy() {
    this.stop();
    this.ro.disconnect();
    this.io.disconnect();
  }

  // Free exactly once: a double free traps and wedges the wasm heap.
  private release() {
    const s = this.session;
    this.session = null;
    if (s) {
      try {
        s.free();
      } catch {}
    }
  }

  private setGrid(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    if (!this.buf || this.buf.symbols.length < n) {
      this.buf = {
        symbols: new Uint32Array(n),
        fg: new Uint32Array(n),
        bg: new Uint32Array(n),
        flags: new Uint8Array(n),
      };
    }
    this.layout();
  }

  private layout() {
    if (!this.cols) return;
    const cs = getComputedStyle(this.fitTo);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const avail = Math.max(60, (this.fitTo.clientWidth || 300) - (pad || 0));
    const cw = Math.min(this.maxCell, avail / this.cols);
    this.cw = cw;
    this.ch = cw * this.aspect;
    const cssW = cw * this.cols;
    const cssH = this.ch * this.rows;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    for (const c of [this.canvas, this.glow]) {
      if (!c) continue;
      c.style.width = cssW + 'px';
      c.style.height = cssH + 'px';
      const bw = Math.max(1, Math.round(cssW * dpr));
      const bh = Math.max(1, Math.round(cssH * dpr));
      if (c.width !== bw || c.height !== bh) {
        c.width = bw;
        c.height = bh;
      }
    }
    // Keep whatever was last painted visible after a resize.
    if (this.session) {
      try {
        this.paint(false);
      } catch {}
    }
  }

  /** Paint the session's current frame. */
  private paint(fill = true) {
    const s = this.session;
    if (!s) return;
    // Some effects grow the canvas mid-run; resize before filling.
    if (s.width() !== this.cols || s.height() !== this.rows) this.setGrid(s.width(), s.height());
    const buf = this.buf;
    if (!buf) return;
    if (fill) s.fill(buf.symbols, buf.fg, buf.bg, buf.flags);
    const { ctx, cols, rows } = this;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const sx = W / cols;
    const sy = H / rows;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = `600 ${Math.round(sy * 0.74)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let run = -1;
    let alpha = 1;
    const n = cols * rows;
    for (let i = 0; i < n; i++) {
      if (buf.flags[i] & HIDDEN) continue;
      const sym = buf.symbols[i];
      if (sym === 32 || sym === 0) continue;
      const rgb = buf.fg[i] & 0xffffff;
      if (rgb !== run) {
        run = rgb;
        ctx.fillStyle = `rgb(${rgb >>> 16},${(rgb >>> 8) & 255},${rgb & 255})`;
      }
      const c = i % cols;
      const r = (i / cols) | 0;
      const x0 = Math.round(c * sx);
      const y0 = Math.round(r * sy);
      const x1 = Math.round((c + 1) * sx);
      const y1 = Math.round((r + 1) * sy);
      const rects = BLOCKS.get(sym);
      if (rects) {
        const w = x1 - x0;
        const h = y1 - y0;
        for (const [rx, ry, rw, rh, ra] of rects) {
          const a = ra ?? 1;
          if (a !== alpha) ctx.globalAlpha = alpha = a;
          const px = x0 + Math.round(rx * w);
          const py = y0 + Math.round(ry * h);
          ctx.fillRect(px, py, x0 + Math.round((rx + rw) * w) - px, y0 + Math.round((ry + rh) * h) - py);
        }
      } else {
        if (alpha !== 1) ctx.globalAlpha = alpha = 1;
        ctx.fillText(String.fromCodePoint(sym), (x0 + x1) / 2, (y0 + y1) / 2 + sy * 0.04);
      }
    }
    if (alpha !== 1) ctx.globalAlpha = 1;
    if (this.gctx && this.glow) {
      this.gctx.clearRect(0, 0, this.glow.width, this.glow.height);
      this.gctx.drawImage(this.canvas, 0, 0);
    }
  }
}

/** Cheap FNV-1a over a frame's symbols + colours, for the determinism demo. */
export function frameHash(buf: Buffers, n: number) {
  let h = 0x811c9dc5;
  for (let i = 0; i < n; i++) {
    h = Math.imul(h ^ buf.symbols[i], 0x01000193);
    h = Math.imul(h ^ buf.fg[i], 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
