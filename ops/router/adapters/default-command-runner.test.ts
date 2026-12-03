import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCommandRunner } from './agy.ts';

// Codex CLI 0.164 appends piped stdin to the prompt, so it waits for end-of-input
// whenever stdin is a pipe. The default runner must close stdin right away or a
// headless lane sits idle until the 22-minute timeout and fails with no PR.
test('defaultCommandRunner closes the child stdin so headless CLIs never wait on it', async () => {
  const script =
    "process.stdin.resume(); process.stdin.on('end', () => { console.log('stdin-closed'); process.exit(0); });";
  const started = Date.now();
  const res = await defaultCommandRunner({
    command: process.execPath,
    args: ['-e', script],
    cwd: process.cwd(),
    env: process.env,
    timeoutMs: 8000,
  });
  const elapsedMs = Date.now() - started;
  assert.equal(res.exitCode, 0, `child should exit cleanly, got ${res.exitCode}: ${res.stderr}`);
  assert.match(res.stdout, /stdin-closed/);
  assert.ok(elapsedMs < 6000, `child waited ${elapsedMs} ms on stdin`);
});
