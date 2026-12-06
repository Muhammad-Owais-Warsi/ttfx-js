import { boot } from './chrome';
import { effects, loadEngine } from './engine';
import { flagsTable, helpText, parseFlags } from './help';

boot();

const SHARED = new Set(['--palette', '--bands', '-h, --help']);

async function main() {
  await loadEngine();
  const list = document.getElementById('cli-effects')!;
  const frag = document.createDocumentFragment();
  for (const { name, about } of effects()) {
    const flags = parseFlags(helpText(name)).filter((f) => !SHARED.has(f.flag.split(' ')[0]) && !SHARED.has(f.flag));
    const d = document.createElement('details');
    d.className = 'cli-fx';
    d.id = 'fx-' + name;
    d.dataset.search = [name, about, ...flags.map((f) => f.flag + ' ' + f.desc)].join(' ').toLowerCase();
    const s = document.createElement('summary');
    const b = document.createElement('b');
    b.textContent = name;
    const span = document.createElement('span');
    span.textContent = about;
    const i = document.createElement('i');
    i.textContent = `${flags.length} flag${flags.length === 1 ? '' : 's'}`;
    s.append(b, span, i);
    const inner = document.createElement('div');
    inner.className = 'inner';
    const try_ = document.createElement('p');
    try_.innerHTML = `<code>echo "hello" | ttfx ${name}</code> · <a href="./effects.html#${name}">open in playground ↗</a>`;
    inner.append(try_, flagsTable(flags));
    d.append(s, inner);
    frag.append(d);
  }
  list.append(frag);

  const q = document.getElementById('q') as HTMLInputElement;
  q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase();
    list.querySelectorAll<HTMLDetailsElement>('details').forEach((d) => {
      d.hidden = !!v && !d.dataset.search!.includes(v);
    });
  });
  const btn = document.getElementById('expand')!;
  btn.addEventListener('click', () => {
    const all = [...list.querySelectorAll<HTMLDetailsElement>('details')];
    const open = !all.every((d) => d.open);
    all.forEach((d) => (d.open = open));
    btn.textContent = open ? 'collapse all' : 'expand all';
  });
  const h = location.hash.slice(1);
  if (h.startsWith('fx-')) {
    const d = document.getElementById(h) as HTMLDetailsElement | null;
    if (d) {
      d.open = true;
      d.scrollIntoView();
    }
  }
}

main();
