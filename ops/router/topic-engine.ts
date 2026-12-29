import fs from 'node:fs';
import childProcess from 'node:child_process';
import path from 'node:path';

const MODEL_ALLOWLIST = ['fable-house'] as const;
const SITES: Record<string, {dir: string; audience: string}> = {
  'dateapp-topics.txt': {dir: 'domains/youandinotai.com/frontend/public/blog', audience: 'adults on a dating site that blocks bots'},
  'recycle-howtos.txt': {dir: 'domains/onlinerecycle.net/site/blog', audience: 'Central Florida businesses and homes getting rid of electronics'},
};
const CLOSED_LISTS = new Set(['recycle-howtos.txt', 'dateapp-topics.txt']);
const HOUR = 60 * 60 * 1000;
const smallWords = new Set('a an the to for of in on and how what where your you is when with do from at or by can are if old out'.split(' '));

function singular(word: string): string {
  if (word === 'gaming') return 'game';
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (/(?:sses|ches|shes|xes|zes)$/.test(word)) return word.slice(0, -2);
  return word.replace(/(?<![siu])s$/, '');
}

function words(text: string): Set<string> {
  const clean = text.toLowerCase().replace(/\.(?:html|md)$/, '').replace(/(?:[:,]\s*(?:skip|done|used)\s*)+$/, '');
  return new Set((clean.match(/[a-z0-9]+/g) ?? []).filter(w => !smallWords.has(w)).map(singular));
}

function subjectReader(names: string[]) {
  const counts = new Map<string, number>();
  for (const name of names) {
    for (const word of words(name)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  // Templates recur within sections of a mixed blog. Require at least three posts and 15% of the folder.
  return (text: string) => {
    const all = words(text);
    const specific = new Set([...all].filter(w => (counts.get(w) ?? 0) < Math.max(3, names.length * 0.15)));
    return specific.size ? specific : all;
  };
}

function similar(x: Set<string>, y: Set<string>): boolean {
  if (!x.size || !y.size) return false;
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  // A narrower suggestion can add accessories or supplies to an already covered subject.
  return common === Math.min(x.size, y.size) || common / Math.max(x.size, y.size) >= 0.75;
}

type Posts = { names: string[]; titles: string[]; pending?: string[] };
export type TopicFilter = (topic: string) => string | null;

// Keep the meaning of frequent terms that the blog template filter strips out.
function concepts(text: string) {
  const key = words(text.replace(/[-_]/g, ' ')
    .replace(/\b(?:will not|won't|no longer|does not|doesn't|cannot) (?:turn on|power on|start)\b/gi, 'nopower')
    .replace(/\b(?:someone else['\u2019]?s|another person['\u2019]?s|stolen)\b/gi, 'stolen')
    .replace(/\bsafety\b/gi, 'safe').replace(/\bmeeting\b/gi, 'meet')
    .replace(/\breporting\b/gi, 'report'));
  if (key.has('report') && (key.has('suspicious') || key.has('block') || key.has('fake'))) key.add('misconduct');
  if (/\bhome[-_ ]offices?\b/i.test(text)) key.add('homeoffice');
  if (/\bstorage[-_ ]units?\b/i.test(text)) key.add('storageunit');
  return key;
}

// Based on the acceptance FAQ and booking form in onlinerecycle.net/site/index.html.
// Keep general collection questions, but don't infer acceptance of a specific device.
function unsupportedDevice(topic: string) {
  const text = topic.toLowerCase().replace(/-/g, ' ');
  if (/\b(?:kiosks?|scanners?|fax(?:es)?|tapes?|cameras?|camcorders?|registers?|terminals?|vcrs?|turntables?|cassette decks?)\b/.test(text)) return true;
  const named = /\b(?:computers?|desktops?|laptops?|pcs?|servers?|networking gear|(?:smart|cell)?phones?|tablets?|printers?|monitors?|cables?|peripherals?|power supplies|batter(?:y|ies)|consoles?|handhelds?|games?|dvds?|blu rays?|cds?|movie discs?|stereos?|drives?|ssds?|hdds?)\b/;
  const general = /\b(?:electronics?|e waste|consumer equipment|office equipment|small devices|electrical devices|plugs? in|battery powered)\b/;
  if (named.test(text) || general.test(text)) return false;
  // General service questions need no device. A bare device or disposal request does.
  return !/\b(?:pickup|drop off|recycling) (?:in|at|from|for|near)\b|\b(?:data (?:wipe|destruction)|booking|appointment|office|cleanout|collection service|route schedule|pickup day)\b/.test(text);
}

export function topicFilter(file: string, posts: Posts): TopicFilter {
  const recycle = file === 'recycle-howtos.txt';
  const template = words('get getting rid clearing dispose electronic device equipment e waste central florida area home local unwanted safely easy simply pickup computer desktop laptop pc server phone smartphone tablet printer monitor cable battery console');
  const subjects = ['homeoffice', 'storageunit', 'holiday', 'bakery', 'library', 'school',
    'restaurant', 'warehouse', 'church', 'hotel', 'salon', 'gym', 'dental'];
  const read = subjectReader(posts.names);
  const filler = words('cleanup accessories printing supplies small business disposal options recycling recycle electronics old clear office company central florida services drop off handle wants asks tell keeps who some our them yourself has have been person someone tips policy');
  const subject = (text: string) => {
    const key = read(text);
    const nouns = new Set([...key].filter(w => !filler.has(w)));
    return nouns.size ? nouns : key;
  };
  const index = [posts.names, posts.titles, posts.pending ?? []].flatMap(list => list.map((text, i) => ({
    name: list === posts.pending ? text : posts.names[i] ?? text, key: subject(text), terms: concepts(text),
  })));
  return topic => {
    topic = cleanTopic(topic) || topic;
    const key = subject(topic);
    const terms = concepts(topic);
    const nouns = [...key];
    const match = index.find(post => {
      if (nouns.length && nouns.every(w => post.key.has(w))) return true;
      const shared = (word: string) => terms.has(word) && post.terms.has(word);
      if (recycle && subjects.some(shared)) return true;
      return shared('nopower') || shared('misconduct') ||
        (shared('meet') && shared('safe')) || (shared('stolen') && shared('photo')) ||
        (shared('package') && shared('delivery')) ||
        (key.size >= 2 && nouns.filter(w => post.key.has(w)).length >= Math.max(2, key.size * 0.75));
    });
    if (match) return match.name;
    if (recycle && ![...terms].some(w => !template.has(w) && !filler.has(w))) return 'generic';
    return recycle && unsupportedDevice(topic) ? 'unlisted device' : null;
  };
}

function cleanTopic(line: string): string {
  const text = line.replace(/^\s*(?:\d+[.)]|[-*])\s*/, '').trim().replace(/^["']|["']$/g, '').trim()
    .replace(/(?:[:,]\s*(?:skip|done|used)\s*)+$/i, '')
    .replace(/[, ]+(?:(?:gives? you|makes?) (?:space|room) for new .+|is (?:easier than you think|a good idea|easy|simple)|quickly and easily|without any hassle|(?:and |to )?make some extra cash)[.!?]*$/i, '');
  if (text.length > 110 || text.includes('!')) return '';
  const topic = text.split(' - ', 1)[0].trim();
  return /:$|^here are\b|^\w+(?:\s+\w+)?\s*:/i.test(topic) ? '' : topic;
}

export function titleOf(text: string): string | null {
  const value = text.match(/^title:\s*["']?(.+?)["']?\s*$/im)?.[1] ?? text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? text.match(/^#\s+(.+)$/m)?.[1];
  return value?.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim() || null;
}
// Read file status with the title in one request per page, using the wheel's gh session.
async function pendingTitles(dir: string, signal: AbortSignal) {
  const query = `query($endCursor: String) {
    repository(owner:"Trollz1004", name:"ANTIGRAVITY") {
      pullRequests(states:OPEN, first:50, after:$endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes { title files(first:100) { nodes { path changeType } } }
      }
    }
  }`;
  const output = await new Promise<string>((resolve, reject) => {
    childProcess.execFile('gh', ['api', 'graphql', '--paginate', '--slurp', '-f', 'query=' + query],
      {windowsHide:true, signal}, (err, stdout) => err ? reject(err) : resolve(stdout));
  });
  type Pull = {title: string; files: {nodes: {path: string; changeType: string}[]}};
  const pages: {data: {repository: {pullRequests: {nodes: Pull[]}}}}[] = JSON.parse(output);
  const pulls = pages.flatMap(page => page.data.repository.pullRequests.nodes);
  return pulls.filter(pr => pr.files.nodes.some(file =>
    file.changeType === 'ADDED' && file.path.startsWith(dir + '/'))).map(pr => pr.title);
}

async function existingPosts(dir: string, signal: AbortSignal, cache = new Map<string, string>()) {
  const headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'dream-topic-engine'};
  const treeResponse = await fetch('https://api.github.com/repos/Trollz1004/ANTIGRAVITY/git/trees/main?recursive=1', {headers, signal});
  if (!treeResponse.ok) throw new Error('post tree unavailable');
  const tree = await treeResponse.json() as {truncated?: boolean; tree: Array<{path: string; type: string; sha: string}>};
  if (tree.truncated) throw new Error('post tree truncated');
  const files = tree.tree.filter(x => x.type === 'blob' && x.path.startsWith(dir + '/') && /\.(md|html)$/i.test(x.path) && !/\/index\.html$/i.test(x.path));
  const posts: string[] = [];
  // Fetch all files so the comparison includes titles beyond the prompt budget.
  for (let i = 0; i < files.length; i += 12) {
    const batch = await Promise.all(files.slice(i, i + 12).map(async file => {
      const cached = cache.get(file.sha);
      if (cached) return cached;
      const response = await fetch(`https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY/main/${file.path}`, {signal});
      if (!response.ok) throw new Error('post unavailable');
      const content = await response.text();
      const title = titleOf(content);
      if (!title) throw new Error('post title missing');
      if (file.sha) cache.set(file.sha, title);
      return title;
    }));
    posts.push(...batch);
  }
  return {titles: posts, names: files.map(file => path.posix.basename(file.path)), pending: await pendingTitles(dir, signal)};
}
export interface RefillOptions { posts?: Posts; kitchenDir: string; fileName: string; modelUrl?: string; model?: string; titles?: string[]; timeoutMs?: number; modelFile?: string; fleetMapPath?: string }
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
    const available = options.posts && topicFilter(fileName, options.posts);
    if (lines.filter(x => !/(?:[:,]\s*)(?:used|done|skip)(?:\s*,\s*(?:used|done|skip))*\s*$/i.test(x) && !used.includes(x) && !available?.(x)).length >= 15) { status = 'enough'; return {kept, dropped, status}; }
    const signal = AbortSignal.timeout(options.timeoutMs ?? 60_000);
    const map = options.modelUrl ? null : JSON.parse(fs.readFileSync(options.fleetMapPath ?? path.join(process.cwd(), 'ops', 'fleet', 'fleet-map.json'), 'utf8'));
    const service = map?.services?.find((x: {id: string}) => x.id === 'alienware-ollama');
    if (!options.modelUrl && (!service || service.protocol !== 'http' || !service.host || !service.port)) throw new Error('Ollama service unavailable in fleet map');
    const local = service?.reach === 'local';
    if (local && service.bind !== '127.0.0.1') throw new Error('Invalid local Ollama bind');
    const url = options.modelUrl ?? `${service.protocol}://${local ? service.bind : service.host}:${service.port}`;
    const post = (action: string, body: object = {}) => fetch(`${url}/api/${action}`, {
      method: 'POST', signal,
      headers: {'content-type': 'application/json', ...(!local && process.env.FLEET_SHARED_TOKEN ? {'Authorization': `Bearer ${process.env.FLEET_SHARED_TOKEN}`} : {})},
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
    const posts = options.posts ?? (options.titles
      ? {titles: options.titles, names: options.titles}
      : await existingPosts(site.dir, signal));
    const {names} = posts;
    const prompt = [
      'Give 25 specific, useful post ideas for ' + site.audience + '.',
      'Name one specific business type or situation in each topic. No slogan endings.',
      'Avoid all subjects in these published post filenames:', ...names,
      'Avoid these existing topics, oldest to newest:', ...lines,
      'Match the style of the newest topics. One short, plain lowercase topic per line.',
      'No numbering, labels, quotes, or other text.',
    ].join('\n');
    asked = 25;
    const response = await post('generate', {prompt, stream: false, options: parameters});
    if (!response.ok) throw new Error('model unavailable');
    const data = await response.json() as {response?: string};
    if (typeof data.response !== 'string') throw new Error('model response invalid');
    const subject = subjectReader(names);
    const check = available ?? topicFilter(fileName, posts);
    const seen = lines.map(line => subject(cleanTopic(line)));
    const accepted: string[] = [];
    for (const line of data.response.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const candidate = cleanTopic(line);
      const key = subject(candidate);
      const reason = candidate && check(candidate);
      if (reason) logSkip(kitchenDir, fileName, candidate, reason);
      if (reason || !key.size || seen.some(previous => similar(key, previous))) {
        dropped++;
        continue;
      }
      seen.push(key);
      accepted.push(candidate);
      if (accepted.length === asked) break;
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

function logSkip(dir: string, file: string, topic: string, match: string) {
  fs.mkdirSync(path.join(dir, 'logs'), {recursive: true});
  fs.appendFileSync(path.join(dir, 'logs', 'topic-engine.log'), JSON.stringify({skip: topic, file, match}) + '\n');
}

export class TopicEngine {
  private filters = new Map<string, TopicFilter>();
  filterFor(file: string): TopicFilter | undefined {
    if (!Object.hasOwn(SITES, file)) return () => null;
    return this.filters.get(file);
  }
  private active = new Set<string>();
  private nextCheck = new Map<string, number>();
  private titles = new Map<string, string>();
  constructor(private kitchenDir: string, private fleetMapPath: string) {}

  runDue(): void {
    for (const file of Object.keys(SITES)) {
      if (this.active.has(file) || Date.now() < (this.nextCheck.get(file) ?? 0)) continue;
      if (!fs.existsSync(path.join(this.kitchenDir, 'orders', 'topics', file))) continue;
      this.active.add(file);
      this.filters.delete(file);
      void this.refresh(file).catch(() => {
        this.nextCheck.set(file, Date.now() + 60_000);
        try {
          fs.mkdirSync(path.join(this.kitchenDir, 'logs'), {recursive:true});
          fs.appendFileSync(path.join(this.kitchenDir, 'logs', 'topic-engine.log'), `${file} refresh failed, retry in one minute\n`);
        } catch { /* logging must not stop the runner */ }
      }).finally(() => this.active.delete(file));
    }
  }

  private async refresh(fileName: string) {
    // Check the tree each idle interval. Only new or changed blobs need title reads.
    const posts = await existingPosts(SITES[fileName].dir, AbortSignal.timeout(120_000), this.titles);
    this.nextCheck.set(fileName, Date.now() + 10 * 60_000);
    const check = topicFilter(fileName, posts);
    this.filters.set(fileName, topic => {
      const match = check(topic);
      if (match) logSkip(this.kitchenDir, fileName, topic, match);
      return match;
    });
    if (CLOSED_LISTS.has(fileName)) return;
    const stamp = path.join(this.kitchenDir, 'logs', `topic-engine-${fileName}.stamp`);
    try {
      const previous = Number(fs.readFileSync(stamp, 'utf8'));
      if (Number.isFinite(previous) && Date.now() - previous < HOUR) return;
    } catch { /* first refill */ }
    fs.mkdirSync(path.dirname(stamp), {recursive:true});
    fs.writeFileSync(stamp, String(Date.now()));
    await refillTopics({kitchenDir: this.kitchenDir, fileName, fleetMapPath: this.fleetMapPath, posts});
  }
}
