// The read-only mode of the house MCP server. It has its own file so the test suite in CI runs it:
// ops/kit/server.test.mjs needs the Alienware's address and is run on that PC.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handleJsonRpcMessage } from './server.mjs';

test('KIT_READ_ONLY hides wheel_queue and memory_add and refuses to run them', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-read-only-'));
  try {
    const inboxDir = path.join(root, 'inbox');
    const memoryFile = path.join(root, 'memory', 'kit-memory.jsonl');
    fs.mkdirSync(path.join(inboxDir, 'queued'), { recursive: true });
    for (const flag of ['1', 'true', 'TRUE', 'yes', 'on']) {
      const options = { env: { KIT_READ_ONLY: flag, KIT_MEMORY_FILE: memoryFile, KIT_AI_MEMORY_URL: 'off' }, inboxDir };
      const list = await handleJsonRpcMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, options);
      const names = list.result.tools.map((t) => t.name);
      assert.ok(!names.includes('wheel_queue'));
      assert.ok(!names.includes('memory_add'));
      assert.ok(names.includes('wheel_status'));
      assert.ok(names.includes('memory_search'));

      for (const [name, args] of [
        ['wheel_queue', { id: 'ro-ticket', title: 'Read only', lane: 'code-hard', repo: 'dream-online', body: 'x' }],
        ['memory_add', { text: 'should not be written' }],
      ]) {
        const resp = await handleJsonRpcMessage(
          { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } },
          options,
        );
        assert.ok(resp.error, `${name} should return a JSON-RPC error`);
        assert.match(resp.error.message, /read-only/i);
      }
      assert.deepEqual(fs.readdirSync(path.join(inboxDir, 'queued')), []);
      assert.equal(fs.existsSync(memoryFile), false);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('without KIT_READ_ONLY the write tools are listed and unchanged', async () => {
  for (const env of [{}, { KIT_READ_ONLY: '' }, { KIT_READ_ONLY: '0' }, { KIT_READ_ONLY: 'false' }, { KIT_READ_ONLY: 'off' }, { KIT_READ_ONLY: 'no' }]) {
    const list = await handleJsonRpcMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { env });
    const names = list.result.tools.map((t) => t.name);
    assert.ok(names.includes('wheel_queue'));
    assert.ok(names.includes('memory_add'));
  }
});
