// Per-effect CLI help (captured from `ttfx <effect> --help`), parsed into flags.
import raw from './cli-help.json';

export interface Flag {
  flag: string;
  desc: string;
  def?: string;
  values?: string;
}

const HELP = new Map<string, string>((raw as Array<{ name: string; help: string }>).map((e) => [e.name, e.help]));

export function helpText(name: string) {
  return HELP.get(name) ?? '';
}

/** Parse the Options: block of a clap help page. */
export function parseFlags(help: string): Flag[] {
  const lines = help.split('\n');
  const start = lines.findIndex((l) => /^Options:\s*$/.test(l));
  if (start < 0) return [];
  const out: Flag[] = [];
  let cur: Flag | null = null;
  for (const line of lines.slice(start + 1)) {
    const m = /^\s{2,6}((?:-\w, )?--[\w-]+.*)$/.exec(line);
    if (m && !/^\s{8,}/.test(line)) {
      cur = { flag: m[1].trim(), desc: '' };
      out.push(cur);
    } else if (cur && line.trim()) {
      cur.desc += (cur.desc ? ' ' : '') + line.trim();
    }
  }
  for (const f of out) {
    const d = /\s*\[default: ([^\]]*)\]/.exec(f.desc);
    if (d) {
      f.def = d[1];
      f.desc = f.desc.replace(d[0], '');
    }
    const v = /\s*\[possible values: ([^\]]*)\]/.exec(f.desc);
    if (v) {
      f.values = v[1];
      f.desc = f.desc.replace(v[0], '');
    }
  }
  return out;
}

/** Build the .opts table markup for a list of flags. */
export function flagsTable(flags: Flag[]) {
  const box = document.createElement('div');
  box.className = 'opts';
  for (const f of flags) {
    const row = document.createElement('div');
    row.className = 'opt';
    const k = document.createElement('div');
    k.textContent = f.flag;
    const v = document.createElement('div');
    v.textContent = f.desc;
    if (f.def || f.values) {
      const d = document.createElement('span');
      d.className = 'def';
      d.textContent = [f.def && `default: ${f.def}`, f.values && `values: ${f.values}`].filter(Boolean).join(' · ');
      v.append(d);
    }
    row.append(k, v);
    box.append(row);
  }
  return box;
}

/** Hex list for the CLI: no '#', which a shell would read as a comment. */
export const cliPalette = (p: string) => p.replace(/#/g, '');
