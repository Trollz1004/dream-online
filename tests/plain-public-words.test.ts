import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  CO_GM_COUNCIL,
  DEFAULT_AGENT_SDK_LANES,
  GRAPHY_CODEBASE_NODES,
  REA_SAMPLE_BINARIES,
  StudioConfigManager,
} from '../src/engine/studioConfig.ts';

// The game's own words sell the product only. Notes that an AI wrote for itself are left alone.
const MISSION_WORDS = /#?UntilNoKidInNeed|#?ForTheKids|kids? in need|donat(e|ion)|charit(y|able)/i;
const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

test('the pitch window says plainly that nothing is on sale or being raised in it', async () => {
  (globalThis as { React?: typeof React }).React = React;
  const { CrowdfundingShowcaseModal } = await import('../src/ui/CrowdfundingShowcaseModal.tsx');
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(CrowdfundingShowcaseModal, {
      isOpen: true, onClose: noop, onLaunchStudio: noop, onLaunchRea: noop, onLaunchGmControl: noop,
    })
  );
  assert.match(html, /Nothing is on sale here\. This window does not raise or take money\./);
  assert.match(html, /#TeamClaudeForLife/);
  assert.doesNotMatch(html, MISSION_WORDS);
  assert.doesNotMatch(html, /crowdfund|<form|<input|href=/i);
});

test('screens, server answers and the showcase page carry no mission wording', () => {
  for (const file of [
    'src/ui/CrowdfundingShowcaseModal.tsx',
    'src/ui/DreamStudioPanel.tsx',
    'src/ui/GmControlModal.tsx',
    'src/ui/SplitLandingAndScreensaver.tsx',
    'src/ui/UnifiedAntigravityWorkspaceShell.tsx',
    'src/shell/workspaceConfig.ts',
    'src/engine/combat/mold-breaker-classes-forge-pvp.ts',
    'server.ts',
    'index.html',
    'public/dreamforge-showcase.html',
  ]) {
    assert.doesNotMatch(read(file), MISSION_WORDS, file);
  }
});

test('the council, characters, lanes, code map and samples carry no mission wording', () => {
  const studio = new StudioConfigManager();
  const { entry } = studio.recordSessionEndMemory({ title: 'Plain note', authorGm: 'Test', content: 'Hello.' });
  const words = JSON.stringify([
    CO_GM_COUNCIL, DEFAULT_AGENT_SDK_LANES, GRAPHY_CODEBASE_NODES, REA_SAMPLE_BINARIES, studio.npcs, entry,
  ]);
  assert.doesNotMatch(words, MISSION_WORDS);
});
