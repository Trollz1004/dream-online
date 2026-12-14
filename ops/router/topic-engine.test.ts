import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { refillTopics } from './topic-engine.ts';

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
