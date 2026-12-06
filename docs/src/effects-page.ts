import { boot } from './chrome';
import { blockText, blockable } from './blockfont';
import { effects, loadEngine, PALETTES, sleep, Stage } from './engine';
import { cliPalette, flagsTable, helpText, parseFlags } from './help';

boot();

const $ = <T = HTMLElement>(id: string) => document.getElementById(id) as T;

// ----------------------------------------------------------------- cards ---
interface Card {
  name: string;
  el: HTMLButtonElement;
  stage: Stage;
  gen: number;
  visible: boolean;
}
const cards: Card[] = [];
let cardText = '';

function cardInput() {
  const t = cardText || 'TTFX';
  return blockable(t) ? blockText(t, 70) : t;
}

async function loop(c: Card) {
  const my = ++c.gen;
  let seed = 1 + (c.name.length * 97) % 500;
  while (my === c.gen && c.visible) {
    const r = await c.stage.play(cardInput(), c.name, {
      padX: 12,
      padY: 6,
      seed: seed++,
      bands: false,
      maxMs: 12000,
    });
    if (my !== c.gen || r === 'cancelled') return;
    await sleep(r === 'error' ? 4000 : 1400);
  }
}

function buildCards() {
  const grid = $('fxgrid');
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const c = cards.find((x) => x.el === e.target)!;
      c.visible = e.isIntersecting;
      if (c.visible) loop(c);
      else {
        c.gen++;
        c.stage.stop();
      }
    }
  }, { rootMargin: '120px 0px' });

  for (const { name, about } of effects()) {
    const el = document.createElement('button');
    el.className = 'fxcard';
    el.type = 'button';
    el.dataset.name = name;
    el.dataset.about = about.toLowerCase();
    el.setAttribute('aria-label', `${name}: ${about}. Open in playground`);
    el.innerHTML = `
      <div class="screen"><canvas></canvas></div>
      <div class="meta"><span class="nm">${name}<i>→</i></span><span class="ab"></span></div>`;
    el.querySelector('.ab')!.textContent = about;
    const cv = el.querySelector('canvas')!;
    const stage = new Stage(cv, {
      maxCell: 9,
      alwaysAnimate: true,
      fitTo: el.querySelector('.screen') as HTMLElement,
    });
    const c: Card = { name, el, stage, gen: 0, visible: false };
    cards.push(c);
    el.addEventListener('click', () => openPg(name));
    grid.append(el);
    io.observe(el);
  }
  $('total').textContent = String(cards.length);
  $('shown').textContent = String(cards.length);
}

function filter() {
  const q = $<HTMLInputElement>('q').value.trim().toLowerCase();
  let n = 0;
  for (const c of cards) {
    const hit = !q || c.name.includes(q) || c.el.dataset.about!.includes(q);
    c.el.hidden = !hit;
    if (hit) n++;
  }
  $('shown').textContent = String(n);
}

// ------------------------------------------------------------ playground ---
const pg = {
  name: '',
  palette: 'default' as string, // key of PALETTES or 'default'
  stage: null as Stage | null,
};

function pgPalettes() {
  const box = $('pg-pals');
  const opts = ['default', ...Object.keys(PALETTES)];
  for (const key of opts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw' + (key === 'default' ? ' def' : '');
    b.title = key === 'default' ? "the effect's own colours" : key;
    b.dataset.key = key;
    if (key === 'default') b.textContent = 'fx';
    else {
      const cols = PALETTES[key].split(',');
      b.style.background = `linear-gradient(90deg, ${cols.join(',')})`;
    }
    b.addEventListener('click', () => {
      pg.palette = key;
      pgRun();
    });
    box.append(b);
  }
}

function pgCommand(text: string, seed: number) {
  const parts = [`echo "${text.replace(/["\\$`]/g, '\\$&').replace(/\n/g, '\\n')}" | ttfx ${pg.name}`];
  parts.push(`--seed ${seed}`);
  if (pg.palette !== 'default') {
    parts.push(`--palette ${cliPalette(PALETTES[pg.palette])}`);
    if ($<HTMLInputElement>('pg-bands').checked) parts.push('--bands');
  }
  return parts.join(' ');
}

function pgRun() {
  if (!pg.stage) return;
  const raw = $<HTMLTextAreaElement>('pg-text').value.trim() || pg.name;
  const block = $<HTMLInputElement>('pg-block').checked;
  const usable = block && blockable(raw);
  const width = $('pg').clientWidth || 900;
  const text = usable ? blockText(raw, Math.max(40, Math.floor(width / 5))) : raw;
  const seed = Number($<HTMLInputElement>('pg-seed').value) || 0;
  const bands = $<HTMLInputElement>('pg-bands').checked && pg.palette !== 'default';

  document.querySelectorAll<HTMLElement>('#pg-pals .sw').forEach((s) =>
    s.setAttribute('aria-pressed', String(s.dataset.key === pg.palette)),
  );
  const cmd = $('pg-cmd');
  cmd.textContent = pgCommand(raw, seed);
  $('pg-note').textContent = block && !usable
    ? 'some characters have no block glyph, so the text plays as-is'
    : block
      ? 'block letters are a site preview: the CLI animates your text exactly as you pipe it'
      : '';

  pg.stage.play(text, pg.name, {
    seed,
    palette: pg.palette === 'default' ? undefined : PALETTES[pg.palette],
    bands,
    padX: 10,
    padY: 6,
    maxMs: 30000,
  });
}

function openPg(name: string) {
  const dlg = $<HTMLDialogElement>('pg');
  pg.name = name;
  $('pg-name').textContent = name;
  $('pg-fxname').textContent = name;
  $('pg-about').textContent = effects().find((e) => e.name === name)?.about ?? '';
  const flags = $('pg-flags');
  flags.replaceChildren(flagsTable(parseFlags(helpText(name)).filter((f) => !f.flag.startsWith('-h'))));
  if (!dlg.open) dlg.showModal();
  history.replaceState(null, '', '#' + name);
  // pause the gallery behind the dialog
  for (const c of cards) {
    c.gen++;
    c.stage.stop();
  }
  if (!pg.stage) {
    pg.stage = new Stage($('pg-cv'), {
      maxCell: 18,
      alwaysAnimate: true,
      fitTo: dlg.querySelector('.screen') as HTMLElement,
    });
  }
  pgRun();
}

function closePg() {
  pg.stage?.stop();
  history.replaceState(null, '', location.pathname);
  for (const c of cards) if (c.visible) loop(c);
}

async function main() {
  await loadEngine();
  buildCards();
  pgPalettes();

  $('q').addEventListener('input', filter);
  let t = 0;
  $('cardtext').addEventListener('input', () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      cardText = $<HTMLInputElement>('cardtext').value.trim().slice(0, 24);
      for (const c of cards) if (c.visible) loop(c);
    }, 350);
  });

  const dlg = $<HTMLDialogElement>('pg');
  $('pg-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', closePg);
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close(); // backdrop click
  });
  $('pg-play').addEventListener('click', pgRun);
  $('pg-dice').addEventListener('click', () => {
    $<HTMLInputElement>('pg-seed').value = String((Math.random() * 100000) | 0);
    pgRun();
  });
  for (const id of ['pg-block', 'pg-bands', 'pg-seed']) $(id).addEventListener('change', pgRun);
  let tt = 0;
  $('pg-text').addEventListener('input', () => {
    clearTimeout(tt);
    tt = window.setTimeout(pgRun, 450);
  });

  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash && effects().some((e) => e.name === hash)) openPg(hash);
}

main().catch((e) => {
  $('fxgrid').textContent = 'engine failed to load — ' + String(e?.message ?? e);
});
