import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import childProcess from 'node:child_process';
import { refillTopics, topicFilter, TopicEngine } from './topic-engine.ts';

test('refills with Fable, filters old topics and post titles, and logs counts', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'topics-'));
  const file = path.join(dir, 'dateapp-topics.txt');
  fs.writeFileSync(file, 'How to plan a safe first date, skip, done\n');
  let body: any;
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', chunk => raw += chunk); req.on('end', () => {
      if (req.url === '/api/show') { res.writeHead(404).end('{}'); return; }
      if (req.url === '/api/create') { res.end('{"status":"success"}'); return; }
      body = JSON.parse(raw);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({response: '1. How to plan a safe first date\n2. Protect your dating account password\n3. Discuss hobbies with a new match'}));
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = (server.address() as {port:number}).port;
    const result = await refillTopics({ kitchenDir: dir, fileName: 'dateapp-topics.txt', modelUrl: `http://${'127.0.0.1'}:${port}`, titles: ['Protect your dating account password'] });
    assert.equal(body.model, 'fable-house');
    assert.equal(body.options.num_ctx, 16384);
    assert.match(body.prompt, /How to plan a safe first date/);
    assert.equal(result.kept, 1); assert.equal(result.dropped, 2);
    assert.match(fs.readFileSync(file, 'utf8'), /Discuss hobbies with a new match/);
    const log = fs.readFileSync(path.join(dir, 'logs', 'topic-engine.log'), 'utf8');
    assert.match(log, /asked=25 kept=1 repeats=2/);
    console.log('Sample log: ' + log.trim());
  } finally { server.close(); fs.rmSync(dir, {recursive:true, force:true}); }
});

test('refuses other models and respects the usable threshold and used state', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'topics-'));
  try {
    const file = path.join(dir, 'dateapp-topics.txt');
    fs.writeFileSync(file, Array.from({length: 15}, (_, i) => `topic ${i}`).join('\n') + '\n');
    for (const model of ['other', 'joshlcoleman/Fable', 'fable-house:latest', '']) await assert.rejects(refillTopics({kitchenDir: dir, fileName: 'dateapp-topics.txt', modelUrl: 'unused', model}), /refused/);
    assert.equal((await refillTopics({kitchenDir: dir, fileName: 'dateapp-topics.txt', modelUrl: 'unused'})).status, 'enough');
    fs.writeFileSync(path.join(dir, 'idle-routines-state.json'), JSON.stringify({used: {'dateapp-topics.txt': ['topic 0']}}));
    const result = await refillTopics({kitchenDir: dir, fileName: 'dateapp-topics.txt', modelUrl: 'http://invalid.invalid', titles: [], timeoutMs: 1000});
    assert.equal(result.status, 'error');
    assert.equal(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length, 15);
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});

test('times out without changing the topic file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'topics-'));
  const file = path.join(dir, 'recycle-howtos.txt');
  fs.writeFileSync(file, 'old topic, skip, done\n');
  const server = http.createServer(() => {});
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = (server.address() as {port:number}).port;
    const result = await refillTopics({kitchenDir: dir, fileName: 'recycle-howtos.txt', modelUrl: `http://${'127.0.0.1'}:${port}`, titles: [], timeoutMs: 50});
    assert.equal(result.status, 'timeout');
    assert.equal(fs.readFileSync(file, 'utf8'), 'old topic, skip, done\n');
    assert.match(fs.readFileSync(path.join(dir, 'logs', 'topic-engine.log'), 'utf8'), /asked=0 kept=0 repeats=0 status=timeout/);
  } finally { server.closeAllConnections(); server.close(); fs.rmSync(dir, {recursive:true, force:true}); }
});

test('creates missing house model, reuses it and rebuilds after a prompt edit', async t => {
  const kitchenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'house-'));
  t.after(() => fs.rmSync(kitchenDir, {recursive:true, force:true}));
  const fileName = 'dateapp-topics.txt';
  fs.writeFileSync(path.join(kitchenDir, fileName), '');
  const modelFile = path.join(kitchenDir, 'Modelfile');
  const source = fs.readFileSync('ops/models/fable-house.Modelfile', 'utf8');
  fs.writeFileSync(modelFile, source);
  const calls: string[] = [];
  let system: string | undefined;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const action = url.split('/').pop()!;
    calls.push(action);
    assert.equal(body.model, 'fable-house');
    if (action === 'show') return system ? Response.json({system}) : new Response(null, {status:404});
    if (action === 'create') {
      assert.equal(body.from, 'joshlcoleman/Fable');
      assert.deepEqual(body.parameters, {num_ctx:16384});
      system = body.system;
      return Response.json({status:'success'});
    }
    return Response.json({response:''});
  });
  const run = () => refillTopics({kitchenDir, fileName, modelFile, titles:[], modelUrl:'mock'});
  assert.equal((await run()).status, 'ok');
  assert.match(system!, /^You are Fable,/);
  assert.equal((await run()).status, 'ok');
  fs.writeFileSync(modelFile, source.replace('You are Fable', 'Updated prompt'));
  assert.equal((await run()).status, 'ok');
  assert.match(system!, /^Updated prompt,/);
  assert.deepEqual(calls, ['show','create','generate','show','generate','show','create','generate']);
});

test('filters December 14 responses against published filenames and marked topics', async t => {
  const kitchenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'topics-'));
  t.after(() => fs.rmSync(kitchenDir, {recursive:true, force:true}));
  const fileName = 'recycle-howtos.txt';
  const file = path.join(kitchenDir, fileName);
  const history = 'dental clinic computers, skip, done\n';
  fs.writeFileSync(file, history);
  const names = [
    'how-to-clear-out-old-electronics-from-a-small-moving-company-office.html',
    'how-to-clear-out-old-electronics-from-a-small-towing-company-office.html',
    'how-to-clear-out-old-electronics-from-a-small-dental-office.html',
    'how-to-recycle-game-consoles-in-central-florida.html',
    'how-to-recycle-printers-in-central-florida.html',
    'what-to-do-with-a-broken-laptop-in-orlando.html',
    'how-to-clear-out-old-electronics-from-a-storage-unit.html',
    'how-to-recycle-soundbars-and-subwoofers-in-central-florida.html',
  ];
  const rejected = [
    'Here are the 25 specific, useful post topic ideas for Central Florida businesses and homes getting rid of electronics:',
    'Proof: According to experts, fake profiles are often created using stolen photos and information.',
    'Ask: How can you spot a fake profile on your dating app?',
    'Get Rid of Old Electronics from Your Home Inspection Business - Make Room for More Customers!',
    "How to Prepare a Garage Cleanout of Old Electronics - Don't Miss Out!",
    'Where to Recycle Old Gaming Consoles and Accessories in Central Florida',
    'Where to Recycle Old Printers and Printing Supplies in Central Florida',
    'What to Do with Broken Laptops in Orlando - Repair, Resell, or Recycle?',
    'How to Clear Out Old Electronics from a Storage Unit - Make Space for More Stuff!',
    'Where to Recycle Old Soundbars and Subwoofers in Central Florida',
    'How to clear out old electronics from a storage unit - extra details',
    'computers for dental clinics',
    'printer supplies',
    'library kiosks',
    'small dental office cleanup',
    'Here are some suggestions',
    'Next steps: more ideas',
    'Another group of ideas:',
    'More ideas for businesses: - extra details',
    'x'.repeat(111),
  ];
  const good = ['small title company office', 'preparing stereo equipment for pickup day'];
  mockPulls(t);
  let prompt = '';
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.includes('api.github.com')) return Response.json({tree: names.map(name => ({
      type: 'blob', path: 'domains/onlinerecycle.net/site/blog/' + name,
    }))});
    if (url.includes('raw.githubusercontent.com')) return new Response('<title>Published article</title>');
    if (url.endsWith('/show')) return new Response(null, {status:404});
    if (url.endsWith('/create')) return Response.json({status:'success'});
    prompt = JSON.parse(String(init.body)).prompt;
    return Response.json({response:[...rejected, ...good, 'library servers - extra details', 'library server'].join('\n')});
  });
  const result = await refillTopics({kitchenDir, fileName, modelUrl:'mock'});
  for (const name of names) assert.ok(prompt.includes(name));
  const log = fs.readFileSync(path.join(kitchenDir, 'logs', 'topic-engine.log'), 'utf8');
  assert.match(log, /Gaming Consoles and Accessories.*how-to-recycle-game-consoles-in-central-florida.html/);
  assert.equal(fs.readFileSync(file, 'utf8'), history + good.join('\n') + '\nlibrary servers\n');
  assert.deepEqual(result, {status:'ok', kept:3, dropped:rejected.length + 1});
});

test('fleet refill calls only the local Ollama socket with the house model', async t => {
  const kitchenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-topics-'));
  t.after(() => fs.rmSync(kitchenDir, {recursive:true, force:true}));
  const fileName = 'dateapp-topics.txt';
  const topics = path.join(kitchenDir, 'orders', 'topics');
  fs.mkdirSync(topics, {recursive:true});
  fs.writeFileSync(path.join(topics, fileName), '');
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url + ' ' + JSON.parse(String(init.body)).model);
    if (url.endsWith('/show')) return new Response(null, {status:404});
    return Response.json({status:'success', response:''});
  });
  const options = {kitchenDir, fileName, titles:[]};
  for (const model of ['other', 'fable-house:latest', 'joshlcoleman/Fable', '']) {
    await assert.rejects(refillTopics({...options, model}), /Model refused/);
  }
  assert.deepEqual(calls, []);
  assert.equal((await refillTopics(options)).status, 'ok');
  const socket = ['127.0.0.1', 11434].join(':');
  assert.deepEqual(calls, ['show', 'create', 'generate'].map(action =>
    'http://' + socket + '/api/' + action + ' fable-house'));
});

test('Dec 18 queue skips paraphrases with the matched post and checks device scope', () => {
  const recycle = topicFilter('recycle-howtos.txt', {
    names: ['how-to-clear-out-old-phones-from-a-small-dog-training-business.html', 'guide.html'],
    titles: ['Office cleanup', 'How to recycle old electronics that will not turn on'],
  });
  assert.match(recycle('small dog training business electronics disposal options')!, /dog-training/);
  assert.match(recycle('how to recycle laptops that no longer turn on')!, /guide.html/);
  for (const device of ['scanners and fax machines', 'backup tapes and tape drives', 'digital cameras']) {
    assert.match(recycle('recycling old ' + device + ' in central florida')!, /unlisted/);
  }
  assert.equal(recycle('drones'), 'unlisted device');
  assert.equal(recycle('what to do with broken projectors'), 'unlisted device');
  assert.equal(recycle('office electronics pickup for a bakery'), null);
  assert.equal(recycle('recycling laptops with cracked hinges'), null);
  const date = topicFilter('dateapp-topics.txt', {
    names: ['how-to-spot-a-package-delivery-scam-from-a-dating-match.md',
      'how-to-stay-safe-when-meeting-a-match-at-night.md',
      'when-to-block-a-match-and-when-to-report-them.md',
      'how-to-tell-if-a-match-is-using-someone-elses-photos.md'],
    titles: [],
  });
  for (const [topic, slug] of [
    ['how can you protect yourself from package delivery scams?', 'package-delivery'],
    ['what are some tips for meeting safety in person?', 'stay-safe'],
    ['what is our policy on reporting suspicious activity?', 'report'],
    ["how can you tell if someone has stolen photos from another person's social media", 'photos'],
  ]) assert.ok(date(topic)?.includes(slug), topic);
  assert.equal(date('how to choose photos for your hiking profile'), null);
  assert.equal(date('how to recognize a rental deposit scam'), null);
});

function mockPulls(t: import('node:test').TestContext) {
  const pr = (title: string, path: string, changeType = 'ADDED') =>
    ({title, files: {nodes: [{path, changeType}]}});
  const blog = 'domains/youandinotai.com/frontend/public/blog/post.md';
  const nodes = [pr('Avoid romance fraud', blog), pr('Cooking dates', blog, 'MODIFIED'),
    pr('Hiking dates', 'domains/onlinerecycle.net/site/blog/post.html')];
  t.mock.method(childProcess, 'execFile', (_cmd: string, _args: string[], _opts: object, cb: Function) =>
    cb(null, JSON.stringify([{data: {repository: {pullRequests: {nodes}}}}])));
}

test('recycle rejects generic pitches and matches subjects across different wording', () => {
  const check = topicFilter('recycle-howtos.txt', {
    names: ['upgrading-a-home-office-for-remote-work.html', 'guide.html', 'holiday-gifts.html'],
    titles: ['Remote work', 'Empty a rented storage unit', 'Gift guide'],
  });
  assert.equal(check('how to get rid of old electronics in central florida is easy'), 'generic');
  assert.equal(check('clearing out old electronics gives you space for new things'), 'generic');
  assert.equal(check('where to recycle unwanted computers in central florida without any hassle'), 'generic');
  assert.equal(check('how to get rid of old phones to make some extra cash'), 'generic');
  assert.match(check('get rid of old electronics from your home office makes space for new projects')!, /home-office/);
  assert.equal(check('donating laptops after a storage unit auction'), 'guide.html');
  assert.equal(check('electronics after holiday travel'), 'holiday-gifts.html');
  assert.equal(check('old electronics from a home inspection business'), null);
});

test('refill strips slogans from history and output and logs generic skips', async t => {
  const kitchenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slogans-'));
  t.after(() => fs.rmSync(kitchenDir, {recursive:true, force:true}));
  const fileName = 'recycle-howtos.txt';
  const file = path.join(kitchenDir, fileName);
  const history = 'bakery computers is a good idea, used\n';
  fs.writeFileSync(file, history);
  t.mock.method(globalThis, 'fetch', async (url: string) => Response.json(url.endsWith('/generate')
    ? {response: 'bakery computers makes room for new gifts\nlibrary servers quickly and easily\nold electronics is simple'}
    : {status:'success'}));
  await refillTopics({kitchenDir, fileName, modelUrl:'mock', titles:[]});
  assert.equal(fs.readFileSync(file, 'utf8'), history + 'library servers\n');
  assert.match(fs.readFileSync(path.join(kitchenDir, 'logs', 'topic-engine.log'), 'utf8'), /"match":"generic"/);
});

test('wheel filters exhausted recycling how-tos without calling the model or appending', async t => {
  mockPulls(t);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'closed-topics-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const file = 'recycle-howtos.txt';
  const topics = path.join(dir, 'orders', 'topics');
  fs.mkdirSync(topics, {recursive:true});
  fs.writeFileSync(path.join(topics, file), '');
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('api.github.com')) return Response.json({tree: []});
    calls.push(url.split('/').pop()!);
    return Response.json({status:'success', response:'library servers'});
  });
  const engine = new TopicEngine(dir, 'ops/fleet/fleet-map.json');
  engine.runDue();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(engine.filterFor(file)?.('old electronics'), 'generic');
  assert.deepEqual(calls, []);
  assert.equal(fs.readFileSync(path.join(topics, file), 'utf8'), '');
  assert.equal(fs.existsSync(path.join(dir, 'logs', 'topic-engine-' + file + '.stamp')), false);
});

test('wheel does not refill the date app list, so covered topics are not handed out again', async t => {
  mockPulls(t);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'closed-dateapp-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const file = 'dateapp-topics.txt';
  const topics = path.join(dir, 'orders', 'topics');
  fs.mkdirSync(topics, {recursive:true});
  fs.writeFileSync(path.join(topics, file), '');
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('api.github.com')) return Response.json({tree: []});
    calls.push(url.split('/').pop()!);
    return Response.json({status:'success', response:'tips for spotting catfishers'});
  });
  const engine = new TopicEngine(dir, 'ops/fleet/fleet-map.json');
  engine.runDue();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof engine.filterFor(file), 'function');
  assert.deepEqual(calls, []);
  assert.equal(fs.readFileSync(path.join(topics, file), 'utf8'), '');
  assert.equal(fs.existsSync(path.join(dir, 'logs', 'topic-engine-' + file + '.stamp')), false);
});

test('wheel checks queued topics even when no refill is due and logs the title match', async t => {
  mockPulls(t);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-index-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = 'dateapp-topics.txt';
  fs.mkdirSync(path.join(dir, 'orders', 'topics'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'logs'));
  fs.writeFileSync(path.join(dir, 'orders', 'topics', file), 'package delivery scams');
  fs.writeFileSync(path.join(dir, 'logs', 'topic-engine-' + file + '.stamp'), String(Date.now()));
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url);
    if (url.includes('api.github.com')) return Response.json({tree: [{
      type: 'blob', sha: 'abc', path: 'domains/youandinotai.com/frontend/public/blog/guide.md',
    }]});
    return new Response('# Beware of package delivery scams');
  });
  const engine = new TopicEngine(dir, 'unused');
  engine.runDue();
  assert.equal(engine.filterFor(file), undefined);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(engine.filterFor(file)?.('package delivery scams'), 'guide.md');
  assert.equal(engine.filterFor(file)?.('romance fraud'), 'Avoid romance fraud');
  assert.equal(engine.filterFor(file)?.('cooking dates'), null);
  assert.equal(engine.filterFor(file)?.('hiking dates'), null);
  assert.equal(engine.filterFor('recycle-towns.txt')?.('Clermont'), null);
  assert.equal(calls.length, 2);
  assert.match(fs.readFileSync(path.join(dir, 'logs', 'topic-engine.log'), 'utf8'), /package delivery scams.*guide.md/);
});
