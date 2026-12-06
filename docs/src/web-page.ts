import { boot, highlight } from './chrome';
import { effects, loadEngine, MONO, PALETTES } from './engine';
import { playOnCanvas } from 'ttfx-node/web';

boot();

const PAL = PALETTES.mono;
let anim: { cancel(): void } | null = null;

function code(text: string, fx: string) {
  return `const anim = playOnCanvas(canvas, ${JSON.stringify(text)}, '${fx}', {
  palette: '${PAL}',
  transparent: true,
  cellPx: 28,
});
await anim.done;`;
}

async function main() {
  await loadEngine();
  const sel = document.getElementById('demo-fx') as HTMLSelectElement;
  for (const { name } of effects()) sel.add(new Option(name, name, name === 'decrypt', name === 'decrypt'));
  const canvas = document.getElementById('demo') as HTMLCanvasElement;
  const input = document.getElementById('demo-text') as HTMLInputElement;
  const out = document.getElementById('demo-code')!;

  const run = () => {
    const text = input.value.trim() || 'Ship it';
    const fx = sel.value;
    out.innerHTML = highlight(code(text, fx), 'js');
    try {
      anim?.cancel();
    } catch {}
    // Real library call, same options as the snippet.
    anim = playOnCanvas(canvas, text, fx, {
      palette: PAL,
      transparent: true,
      cellPx: 28,
      font: MONO,
    });
    // keep the canvas inside narrow screens
    canvas.style.maxWidth = '100%';
    canvas.style.height = 'auto';
  };
  document.getElementById('demo-form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    run();
  });
  sel.addEventListener('change', run);
  run();
}

main();
