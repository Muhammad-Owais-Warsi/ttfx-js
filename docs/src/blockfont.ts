// A tiny 5×5 pixel font rendered as terminal block art. Each pixel is "██"
// (two cells wide, one tall), which is square at a 1:2 cell aspect, plus a
// dim ░ drop shadow so the engine has something with depth to animate.

const G: Record<string, string> = {
  A: '.###.|#...#|#####|#...#|#...#',
  B: '####.|#...#|####.|#...#|####.',
  C: '.####|#....|#....|#....|.####',
  D: '####.|#...#|#...#|#...#|####.',
  E: '#####|#....|####.|#....|#####',
  F: '#####|#....|####.|#....|#....',
  G: '.####|#....|#..##|#...#|.####',
  H: '#...#|#...#|#####|#...#|#...#',
  I: '#####|..#..|..#..|..#..|#####',
  J: '..###|....#|....#|#...#|.###.',
  K: '#...#|#..#.|###..|#..#.|#...#',
  L: '#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#...#|#...#',
  N: '#...#|##..#|#.#.#|#..##|#...#',
  O: '.###.|#...#|#...#|#...#|.###.',
  P: '####.|#...#|####.|#....|#....',
  Q: '.###.|#...#|#.#.#|#..#.|.##.#',
  R: '####.|#...#|####.|#..#.|#...#',
  S: '.####|#....|.###.|....#|####.',
  T: '#####|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|.###.',
  V: '#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#.#.#|##.##|#...#',
  X: '#...#|.#.#.|..#..|.#.#.|#...#',
  Y: '#...#|.#.#.|..#..|..#..|..#..',
  Z: '#####|...#.|..#..|.#...|#####',
  '0': '.###.|#..##|#.#.#|##..#|.###.',
  '1': '..#..|.##..|..#..|..#..|.###.',
  '2': '####.|....#|.###.|#....|#####',
  '3': '####.|....#|.###.|....#|####.',
  '4': '#...#|#...#|#####|....#|....#',
  '5': '#####|#....|####.|....#|####.',
  '6': '.###.|#....|####.|#...#|.###.',
  '7': '#####|....#|...#.|..#..|..#..',
  '8': '.###.|#...#|.###.|#...#|.###.',
  '9': '.###.|#...#|.####|....#|.###.',
  '.': '.|.|.|.|#',
  ',': '..|..|..|.#|#.',
  '!': '#|#|#|.|#',
  '?': '.###.|#...#|..##.|.....|..#..',
  '-': '....|....|####|....|....',
  _: '.....|.....|.....|.....|#####',
  ':': '.|#|.|#|.',
  ';': '..|.#|..|.#|#.',
  '/': '....#|...#.|..#..|.#...|#....',
  '+': '.....|..#..|.###.|..#..|.....',
  "'": '#|#|.|.|.',
  '"': '#.#|#.#|...|...|...',
  '#': '.#.#.|#####|.#.#.|#####|.#.#.',
  '@': '.###.|#.###|#.#.#|#.###|.###.',
  '&': '.##..|#..#.|.##.#|#..#.|.##.#',
  '*': '#.#.#|.###.|#####|.###.|#.#.#',
  '>': '#..|.#.|..#|.#.|#..',
  '<': '..#|.#.|#..|.#.|..#',
  '=': '....|####|....|####|....',
  '(': '.#|#.|#.|#.|.#',
  ')': '#.|.#|.#|.#|#.',
  '[': '##|#.|#.|#.|##',
  ']': '##|.#|.#|.#|##',
  $: '.####|#.#..|.###.|..#.#|####.',
  '%': '#...#|...#.|..#..|.#...|#...#',
  '|': '#|#|#|#|#',
  '~': '.....|.#..#|#.##.|.....|.....',
  '^': '..#..|.#.#.|#...#|.....|.....',
  ' ': '..|..|..|..|..',
};

const GLYPHS = new Map<string, string[]>();
for (const [k, v] of Object.entries(G)) GLYPHS.set(k, v.split('|'));

const H = 5; // glyph height in pixels

function glyph(ch: string) {
  return GLYPHS.get(ch.toUpperCase()) ?? GLYPHS.get('?')!;
}

/** Width of a word in terminal columns (2 per pixel, 1 px gap between glyphs). */
function wordCols(word: string) {
  let px = 0;
  for (const ch of word) px += glyph(ch)[0].length + 1;
  return Math.max(0, px - 1) * 2;
}

/** Can every character be drawn by the block font? */
export function blockable(text: string) {
  return [...text].every((c) => c === '\n' || GLYPHS.has(c.toUpperCase()));
}

/** Word-wrap `text` so no line of block art is wider than `maxCols`. */
function wrap(text: string, maxCols: number) {
  const out: string[] = [];
  for (const para of text.trim().split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + word : word;
      if (line && wordCols(next) + 2 > maxCols) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

/** Render text as block art (string with \n), wrapped to `maxCols`. */
export function blockText(text: string, maxCols = 140, shadow = true) {
  const rows: string[] = [];
  const lines = wrap(text, maxCols);
  lines.forEach((line, li) => {
    // pixel grid for this line, with 1 extra px on the right/bottom for shadow
    const glyphs = [...line].map(glyph);
    const wpx = glyphs.reduce((s, g) => s + g[0].length + 1, 0);
    const grid: number[][] = Array.from({ length: H + 1 }, () => new Array(wpx + 1).fill(0));
    let x = 0;
    for (const g of glyphs) {
      for (let y = 0; y < H; y++)
        for (let i = 0; i < g[y].length; i++) if (g[y][i] === '#') grid[y][x + i] = 1;
      x += g[0].length + 1;
    }
    for (let y = 0; y <= H; y++) {
      let s = '';
      for (let px = 0; px <= wpx; px++) {
        if (grid[y][px] === 1) s += '██';
        else if (shadow && y > 0 && px > 0 && grid[y - 1][px - 1] === 1) s += '░░';
        else s += '  ';
      }
      rows.push(s.replace(/\s+$/, ''));
    }
    if (li < lines.length - 1) rows.push('');
  });
  // trim trailing blank rows
  while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
  return rows.join('\n');
}
