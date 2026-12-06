// Homepage: no engine here (the effects live on the effects page), just the
// riso prints from boot(), the effect-name marquee, install tabs and copy.
import { boot } from './chrome';

boot();

const EFFECTS = [
  'beams', 'binarypath', 'blackhole', 'bouncyballs', 'bubbles', 'burn', 'colorshift', 'crumble',
  'decrypt', 'errorcorrect', 'expand', 'fireworks', 'highlight', 'laseretch', 'matrix',
  'middleout', 'orbittingvolley', 'overflow', 'pour', 'print', 'rain', 'randomsequence',
  'rings', 'scattered', 'slice', 'slide', 'smoke', 'spotlights', 'spray', 'swarm', 'sweep',
  'synthgrid', 'thunderstorm', 'unstable', 'vhstape', 'waves', 'wipe',
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const $ = <T = any>(id: string) => document.getElementById(id) as T;

function initMarquee() {
  const fill = (row: HTMLElement, items: string[]) => {
    for (let k = 0; k < 2; k++)
      for (const name of items) {
        const a = document.createElement('a');
        a.href = `./effects.html#${name}`;
        a.textContent = name;
        a.title = `Open ${name} in the playground`;
        if (k) {
          a.tabIndex = -1;
          a.setAttribute('aria-hidden', 'true');
        }
        const sep = document.createElement('span');
        sep.className = 'sep';
        sep.textContent = '✦';
        sep.setAttribute('aria-hidden', 'true');
        row.append(a, sep);
      }
  };
  const half = Math.ceil(EFFECTS.length / 2);
  fill($('mq1'), EFFECTS.slice(0, half));
  fill($('mq2'), EFFECTS.slice(half));
}

function initTabs() {
  const tabs = document.querySelectorAll<HTMLButtonElement>('.tab');
  tabs.forEach((t) =>
    t.addEventListener('click', () => {
      tabs.forEach((x) => {
        const on = x === t;
        x.setAttribute('aria-selected', String(on));
        document.getElementById(x.getAttribute('aria-controls')!)!.hidden = !on;
      });
    }),
  );
}

function initCopy() {
  document.querySelectorAll<HTMLButtonElement>('.btn.cmd').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigator.clipboard?.writeText(btn.dataset.copy ?? 'npx ttfx-js beams').catch(() => {});
      const ic = btn.querySelector('.ic')!;
      ic.textContent = 'copied';
      btn.classList.add('ok');
      setTimeout(() => {
        ic.textContent = 'copy';
        btn.classList.remove('ok');
      }, 1200);
    });
  });
}

initMarquee();
initTabs();
initCopy();
