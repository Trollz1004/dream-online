import fs from 'node:fs';
import path from 'node:path';

const MODEL_ALLOWLIST = ['fable-house'] as const;
const SITES: Record<string, {dir: string; audience: string}> = {
  'dateapp-topics.txt': {dir: 'domains/youandinotai.com/frontend/public/blog', audience: 'adults on a dating site that blocks bots'},
  'recycle-howtos.txt': {dir: 'domains/onlinerecycle.net/site/blog', audience: 'Central Florida businesses and homes getting rid of electronics'},
};
const HOUR = 60 * 60 * 1000;
const words = (s: string) => new Set(s.toLowerCase().replace(/\b(?:skip|done|used)\b/g, '').match(/[a-z0-9]+/g)?.filter(w => !['a','an','the','to','for','of','in','on','and','how','what','your','you','is','when','with'].includes(w)) ?? []);
function similar(a: string, b: string): boolean {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return false;
  let common = 0; for (const w of x) if (y.has(w)) common++;
  return common / Math.max(x.size, y.size) >= 0.75;
}
function titleOf(text: string): string | null {
  const value = text.match(/^title:\s*["']?(.+?)["']?\s*$/im)?.[1] ?? text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? text.match(/^#\s+(.+)$/m)?.[1];
  return value?.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim() || null;
}
async function existingTitles(dir: string, signal: AbortSignal): Promise<string[]> {
  const headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'dream-topic-engine'};
  const treeResponse = await fetch('https://api.github.com/repos/Trollz1004/ANTIGRAVITY/git/trees/main?recursive=1', {headers, signal});
  if (!treeResponse.ok) throw new Error('post tree unavailable');
  const tree = await treeResponse.json() as {truncated?: boolean; tree: Array<{path: string; type: string}>};
  if (tree.truncated) throw new Error('post tree truncated');
  const files = tree.tree.filter(x => x.type === 'blob' && x.path.startsWith(dir + '/') && /\.(md|html)$/i.test(x.path) && !/\/index\.html$/i.test(x.path));
  const posts: Array<{title: string; date: string}> = [];
  // Fetch all files so the comparison includes titles beyond the prompt budget.
  for (let i = 0; i < files.length; i += 12) {
    const batch = await Promise.all(files.slice(i, i + 12).map(async file => {
      const response = await fetch(`https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY/main/${file.path}`, {signal});
      if (!response.ok) throw new Error('post unavailable');
      const content = await response.text();
      const title = titleOf(content);
      const date = content.match(/^date:\s*["']?(\d{4}-\d{2}-\d{2})/im)?.[1] ?? content.match(/(?:datePublished|datetime)["'=:\s]+(\d{4}-\d{2}-\d{2})/i)?.[1] ?? ''; 
      if (!title) throw new Error('post title missing');
      return {title, date};
    }));
    posts.push(...batch);
  }
  return posts.sort((a, b) => a.date.localeCompare(b.date)).map(post => post.title);
}
export interface RefillOptions { kitchenDir: string; fileName: string; modelUrl?: string; model?: string; titles?: string[]; timeoutMs?: number; modelFile?: string; fleetMapPath?: string }
export async function refillTopics(options: RefillOptions): Promise<{kept: number; dropped: number; status: string}> {
  const {kitchenDir, fileName} = options;
  const site = SITES[fileName];
  if (!site) throw new Error('Unknown topic file');
  const model = options.model ?? MODEL_ALLOWLIST[0];
  if (!(MODEL_ALLOWLIST as readonly string[]).includes(model)) throw new Error('Model refused');
  const file = options.modelUrl ? path.join(kitchenDir, fileName) : path.join(kitchenDir, 'orders', 'topics', fileName);
  let kept = 0, dropped = 0, asked = 0, status = 'skipped';
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const lines = raw.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const statePath = path.join(kitchenDir, 'idle-routines-state.json');
    const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};
    const used: string[] = state.used?.[fileName] ?? [];
    if (lines.filter(x => !/(?:[:,]\s*)(?:used|done|skip)(?:\s*,\s*(?:used|done|skip))*\s*$/i.test(x) && !used.includes(x)).length >= 15) { status = 'enough'; return {kept, dropped, status}; }
    const signal = AbortSignal.timeout(options.timeoutMs ?? 60_000);
    const map = options.modelUrl ? null : JSON.parse(fs.readFileSync(options.fleetMapPath ?? path.join(process.cwd(), 'ops', 'fleet', 'fleet-map.json'), 'utf8'));
    const service = map?.services?.find((x: {id: string}) => x.id === 'alienware-ollama');
    if (!options.modelUrl && (!service || service.protocol !== 'http' || !service.host || !service.port)) throw new Error('Ollama service unavailable in fleet map');
    const url = options.modelUrl ?? `${service.protocol}://${service.host}:${service.port}`;
    const post = (action: string, body: object = {}) => fetch(`${url}/api/${action}`, {
      method: 'POST', signal,
      headers: {'content-type': 'application/json', ...(process.env.FLEET_SHARED_TOKEN ? {'Authorization': `Bearer ${process.env.FLEET_SHARED_TOKEN}`} : {})},
      body: JSON.stringify({model, ...body}),
    });
    const source = fs.readFileSync(options.modelFile ?? new URL('../models/fable-house.Modelfile', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const definition = /^FROM (joshlcoleman\/Fable)\nPARAMETER num_ctx (16384)\nSYSTEM """([\s\S]+)"""\n?$/.exec(source);
    if (!definition) throw new Error('Invalid house Modelfile');
    const [, from, context, system] = definition;
    const parameters = {num_ctx: Number(context)};
    const shown = await post('show');
    if (!shown.ok && shown.status !== 404) throw new Error('Model lookup failed');
    if (!shown.ok || (await shown.json()).system !== system) {
      const created = await post('create', {from, system, parameters, stream: false});
      if (!created.ok || (await created.json()).status !== 'success') throw new Error('Model creation failed');
    }
    const titles = options.titles ?? await existingTitles(site.dir, signal);
    // Reserve most of the context for instructions and generated output. Posts are ordered by their published dates;
    // the complete title list is still checked locally.
    const promptTitles = titles.slice(-100).join('\n').slice(-14000);
    asked = 25;
    const response = await post('generate', {prompt: `Give 25 specific, useful post topic ideas for ${site.audience}. One topic per line. These are internal notes, not posts. Avoid these existing titles:\n${promptTitles}`, stream: false, options: parameters});
    if (!response.ok) throw new Error('model unavailable');
    const data = await response.json() as {response?: string};
    if (typeof data.response !== 'string') throw new Error('model response invalid');
    const candidates = data.response.split(/\r?\n/).map(x => x.replace(/^\s*(?:\d+[.)]|[-*])\s*/, '').trim()).filter(Boolean).slice(0, 25);
    const accepted: string[] = [];
    for (const candidate of candidates) {
      if ([...lines, ...titles, ...accepted].some(x => similar(candidate, x))) dropped++;
      else accepted.push(candidate);
    }
    if (accepted.length) {
      const eol = raw.includes('\r\n') ? '\r\n' : '\n';
      fs.appendFileSync(file, (raw && !/\r?\n$/.test(raw) ? eol : '') + accepted.join(eol) + eol);
    }
    kept = accepted.length; status = 'ok';
  } catch (error) { status = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'timeout' : 'error'; }
  finally {
    fs.mkdirSync(path.join(kitchenDir, 'logs'), {recursive: true});
    fs.appendFileSync(path.join(kitchenDir, 'logs', 'topic-engine.log'), `${new Date().toISOString()} file=${fileName} asked=${asked} kept=${kept} repeats=${dropped} status=${status}\n`);
  }
  return {kept, dropped, status};
}

export class TopicEngine {
  private active = new Set<string>();
  constructor(private kitchenDir: string, private fleetMapPath: string) {}
  runDue(): void {
    for (const fileName of Object.keys(SITES)) {
      if (this.active.has(fileName)) continue;
      const stamp = path.join(this.kitchenDir, 'logs', `topic-engine-${fileName}.stamp`);
      try {
        const previous = Number(fs.readFileSync(stamp, 'utf8'));
        if (Number.isFinite(previous) && Date.now() - previous < HOUR) continue;
      } catch { /* first run */ }
      try {
        fs.mkdirSync(path.dirname(stamp), {recursive: true});
        fs.writeFileSync(stamp, String(Date.now()));
      } catch { continue; }
      this.active.add(fileName);
      void refillTopics({kitchenDir: this.kitchenDir, fileName, fleetMapPath: this.fleetMapPath}).catch(() => {}).finally(() => this.active.delete(fileName));
    }
  }
}
