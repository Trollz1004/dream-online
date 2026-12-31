import assert from 'node:assert/strict';
import test from 'node:test';
import { unlessStalled, watchForStall } from '../src/engine/assets/stall-watch.ts';

test('a download that goes silent is given up, and what comes later is dropped', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let deliver: (v: string) => void = () => {};
  const model = unlessStalled(() => new Promise<string>((r) => (deliver = r)), 'hero.glb', 100);
  t.mock.timers.tick(100);
  deliver('late');
  await assert.rejects(model, /hero\.glb stopped arriving/);
});

test('a slow download that keeps moving is never cut off', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let deliver: (v: string) => void = () => {};
  let progress = () => {};
  const model = unlessStalled((p) => ((progress = p), new Promise<string>((r) => (deliver = r))), 'hero.glb', 100);
  for (let i = 0; i < 10; i++) {
    t.mock.timers.tick(90);
    progress();
  }
  deliver('whole');
  assert.equal(await model, 'whole');
});

test('a failed download still reports its own error', async () => {
  await assert.rejects(unlessStalled(() => Promise.reject(new Error('404')), 'hero.glb', 100), /404/);
});

test('a stopped watch never fires, and a stall fires once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let stalls = 0;
  const watch = watchForStall(() => (stalls += 1), 100);
  t.mock.timers.tick(100);
  watch.touch();
  t.mock.timers.tick(500);
  assert.equal(stalls, 1);
  const quiet = watchForStall(() => (stalls += 1), 100);
  quiet.stop();
  t.mock.timers.tick(500);
  assert.equal(stalls, 1);
});
