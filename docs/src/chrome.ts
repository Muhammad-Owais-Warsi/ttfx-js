// Shared behaviour for every page: nav state, code highlighting, copy
// buttons, the dithered print headers and the headline scramble.
import { mountDither, type DitherScene } from './dither';
import { reducedMotion } from './motion';


// ------------------------------------------------------------- nav state ---
function markNav() {
  const here = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll<HTMLAnchorElement>('.tmux a[data-page]').forEach((a) => {
    if (a.dataset.page === here || (here === '' && a.dataset.page === 'index.html'))
      a.classList.add('on');
  });
  const clock = document.getElementById('tmux-clock');
  if (clock) {
    const t = () => {
      const d = new Date();
      clock.textContent = d.toTimeString().slice(0, 8);
    };
    t();
    setInterval(t, 1000);
  }
}

// ---------------------------------------------------------- highlighting ---
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const JS_KW =
  /\b(?:import|from|export|const|let|var|await|async|function|return|new|if|else|try|catch|throw|default|true|false|null|undefined)\b/;

export function highlight(code: string, lang: string) {
  const rules: Array<[RegExp, string]> =
    lang === 'sh'
      ? [
          [/#[^\n]*/, 'c'],
          [/"(?:[^"\\]|\\.)*"|'[^']*'/, 's'],
          [/(?:^|(?<=[\s|]))--?[a-z][\w-]*/, 'f'],
          [/\|/, 'p'],
          [/(?:^|(?<=\|\s?))(?:npx|npm|echo|ttfx-js|ttfx|git|cat|node)\b/, 'k'],
          [/<[a-z][\w ]*>/i, 'v'],
        ]
      : [
          [/\/\/[^\n]*/, 'c'],
          [/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`/, 's'],
          [JS_KW, 'k'],
          [/\b\d+(?:\.\d+)?\b/, 'n'],
          [/\b[A-Za-z_$][\w$]*(?=\s*\()/, 'f'],
          [/[{}()[\]]/, 'p'],
        ];
  const big = new RegExp(rules.map(([r]) => `(${r.source})`).join('|'), 'gm');
  let out = '';
  let last = 0;
  for (const m of code.matchAll(big)) {
    const i = m.index!;
    if (m[0] === '') {
      big.lastIndex++;
      continue;
    }
    out += esc(code.slice(last, i));
    const g = m.slice(1).findIndex((x) => x !== undefined);
    out += `<span class="t-${rules[g][1]}">${esc(m[0])}</span>`;
    last = i + m[0].length;
  }
  return out + esc(code.slice(last));
}

function highlightAll() {
  document.querySelectorAll<HTMLElement>('pre code[data-lang]').forEach((el) => {
    el.innerHTML = highlight(el.textContent ?? '', el.dataset.lang!);
  });
}

// ------------------------------------------------------------ copy buttons ---
export function copyText(text: string, btn: HTMLElement, label = 'copy') {
  navigator.clipboard?.writeText(text).catch(() => {});
  btn.textContent = 'copied ✓';
  btn.classList.add('ok');
  setTimeout(() => {
    btn.textContent = label;
    btn.classList.remove('ok');
  }, 1100);
}

function copyButtons() {
  document.querySelectorAll<HTMLPreElement>('pre.term').forEach((pre) => {
    if (pre.querySelector('.copy')) return;
    const b = document.createElement('button');
    b.className = 'copy';
    b.type = 'button';
    b.textContent = 'copy';
    b.addEventListener('click', () => {
      // copy without "# comments", which are annotations, not commands
      const code = pre.querySelector('code')!;
      const raw = code.textContent ?? '';
      const text = code.dataset.lang === 'sh' ? raw.replace(/\s+#[^\n]*/g, '') : raw;
      copyText(text, b);
    });
    pre.append(b);
  });
}

// ----------------------------------------------------------- riso prints ---
function prints() {
  document.querySelectorAll<HTMLCanvasElement>('canvas.dither').forEach((cv) => {
    try {
      mountDither(cv, {
        calm: reducedMotion,
        scene: (cv.dataset.scene as DitherScene) || 'planet',
        offset: Number(cv.dataset.offset ?? 0),
        copy: cv.parentElement?.querySelector<HTMLElement>('.hero-copy'),
      });
    } catch (e) {
      console.warn('dither failed', e);
    }
  });
  // the whole site sits on a quiet print, in dimmed inks
  const bd = document.createElement('canvas');
  bd.className = 'backdrop';
  bd.setAttribute('aria-hidden', 'true');
  document.body.prepend(bd);
  try {
    mountDither(bd, { scene: 'backdrop', fixed: true, still: true, inkA: '#2c3512', inkB: '#3a1224', offset: 19 });
  } catch (e) {
    console.warn('backdrop failed', e);
  }
  const xy = document.getElementById('dither-xy');
  const cv = document.querySelector<HTMLCanvasElement>('canvas.dither');
  if (xy && cv)
    addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const y = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height));
      xy.textContent = `x ${x.toFixed(2)} · y ${y.toFixed(2)}`;
    }, { passive: true });
}

/** Headlines resolve out of block glyphs, like the decrypt effect. */
function scramble() {
  if (reducedMotion) return;
  const GLYPHS = '█▓▒░▀▄#%&@$*+=-:.';
  document.querySelectorAll<HTMLElement>('[data-scramble]').forEach((el, li) => {
    const final = el.textContent ?? '';
    const start = performance.now() + li * 260;
    const dur = 900;
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / dur);
      let out = '';
      for (let i = 0; i < final.length; i++) {
        const ch = final[i];
        const at = i / final.length;
        out += ch === ' ' || t > at + 0.15 ? ch : t > at - 0.25 ? GLYPHS[(Math.random() * GLYPHS.length) | 0] : ' ';
      }
      el.textContent = out;
      if (t < 1.2) requestAnimationFrame(tick);
      else el.textContent = final;
    };
    requestAnimationFrame(tick);
  });
}

export function boot() {
  prints();
  scramble();
  markNav();
  highlightAll();
  copyButtons();
}
