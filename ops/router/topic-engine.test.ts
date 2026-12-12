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
      body = JSON.parse(raw);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({response: '1. How to plan a safe first date\n2. Protect your dating account password\n3. Discuss hobbies with a new match'}));
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = (server.address() as {port:number}).port;
    const result = await refillTopics({ kitchenDir: dir, fileName: 'dateapp-topics.txt', modelUrl: `http://${'127.0.0.1'}:${port}`, titles: ['Protect your dating account password'] });
    assert.equal(body.model, 'joshlcoleman/Fable');
    assert.equal(result.kept, 1); assert.equal(result.dropped, 2);
    assert.match(fs.readFileSync(file, 'utf8'), /Discuss hobbies with a new match/);
    assert.match(fs.readFileSync(path.join(dir, 'logs', 'topic-engine.log'), 'utf8'), /asked=25 kept=1 repeats=2/);
  } finally { server.close(); fs.rmSync(dir, {recursive:true, force:true}); }
});
