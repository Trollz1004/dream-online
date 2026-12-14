import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';


// Use source offsets so surviving values keep their original spelling and spacing.
function stripJson(text) {
  JSON.parse(text);
  if (!text.trimStart().startsWith('{')) return text;
  // Split only on outer commas. Consume quoted strings in one token.
  const start = text.indexOf('{') + 1;
  const end = text.trimEnd().slice(0, -1).trimEnd().length;
  const body = text.slice(start, end);
  if (!body) return text;
  let depth = 0;
  let offset = 0;
  const kept = [];
  for (const token of (body + ',').matchAll(/"(?:[^"\\]|\\.)*"|[,[\]{}]/g)) {
    if (token[0] === '[' || token[0] === '{') depth++;
    if (token[0] === ']' || token[0] === '}') depth--;
    if (!depth && token[0] === ',') {
      const member = body.slice(offset, token.index);
      if (!/^\s*"(?:_trollz1004_spine_(?:start|end)|trollz1004_spine)"\s*:/.test(member)) kept.push(member);
      offset = token.index + 1;
    }
  }
  const result = text.slice(0, start) + kept.join(',') + text.slice(end);
  JSON.parse(result);
  return result;
}

export function strip(ext, text) {
  if (ext === 'json') return stripJson(text);
  const md = ext === 'md';
  const marker = md ? /^<!-- TROLLZ1004-SPINE:(START|END) -->\r?\n?$/ :
    /^# --- TROLLZ1004-SPINE:(START|END) ---\r?\n?$/;
  const out = [];
  let inside = false;
  let justRemoved = false;
  for (const line of text.split(/(?<=\n)/)) {
    const match = line.match(marker);
    if (match) {
      if (inside === (match[1] === 'START')) throw Error('Unpaired marker');
      inside = !inside;
      justRemoved = !inside;
    } else if (!inside) {
      if (md && justRemoved && !line.trim() && out.length && !out.at(-1).trim()) out.pop();
      out.push(line);
      justRemoved = false;
    }
  }
  if (inside) throw Error('Unclosed block');
  return out.join('');
}

if (import.meta.main) {
  process.chdir(path.resolve(import.meta.dirname, '../..'));
  const scan = spawnSync('git', ['grep', '-alzE', 'TROLLZ1004-SPINE:|trollz1004_spine',
    '--', '*.md', '*.toml', '*.yaml', '*.yml', '*.json', ':!docs/standards/backups-full-context/**',
    ':!**/tests/fixtures/**', ':!ops/agents/house/**', ':!AGENTS.md', ':!CLAUDE.md', ':!GEMINI.md',
    ':!**/skills/house/SKILL.md'], { encoding: 'utf8' });
  if (scan.error) throw scan.error;
  if (![0, 1].includes(scan.status)) throw Error(scan.stderr);
  const apply = process.argv.includes('--apply');
  for (const file of scan.stdout.split('\0').filter(Boolean)) {
    if (!fs.lstatSync(file).isFile() || path.relative('.', fs.realpathSync(file)).startsWith('..')) {
      throw Error('Unsafe path ' + file);
    }
    const bytes = fs.readFileSync(file);
    const text = bytes.toString();
    if (!Buffer.from(text).equals(bytes)) throw Error('Invalid UTF-8 in ' + file);
    const result = strip(path.extname(file).slice(1), text);
    if (result === text) continue;
    console.log(apply ? 'Strip' : 'Would strip', file);
    if (apply) fs.writeFileSync(file, result);
  }
}
