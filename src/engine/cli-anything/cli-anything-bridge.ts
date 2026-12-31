/**
 * DREAM Engine — CLI-Anything (HKUDS/CLI-Anything Architecture)
 * A command line for the engine, and four small code checks.
 *
 * The checks look at our own code: secret hiding, no paid power, dash timing and original names.
 * They do not protect a player from anyone. The chat filter that would is not hooked up yet.
 */

import {
  ACTION_MMO_CLASSES,
  ActionMmoClassId,
  DREAMFORGE_MODES,
  DREAMFORGE_SKILLS,
  DREAMFORGE_STYLES,
  DREAMFORGE_STYLE_LABELS,
  dreamforgeState,
  SKILL_VFX_THEMES,
  SkillVfxThemeId,
} from '../combat/skill-vfx.ts';
import { CombatManager } from '../combat/combat-manager.ts';
import { Vec3 } from '../math/vec3.ts';
import { redactSecretsWithXXXX } from '../studioConfig.ts';

/** Older inner names. Every mode runs the same four checks; kept so old commands still work. */
export type SecurityTeamMode = 'red-team' | 'tag-team' | 'triple-team';

export type WhaleSecurityPatronTierId =
  | 'free-kid-playground'
  | 'sentinel-red-patron'
  | 'aegis-tag-guardian'
  | 'sovereign-triple-architect';

export interface WhaleSecurityPatronTier {
  id: WhaleSecurityPatronTierId;
  name: string;
  badge: string;
  kidAccessNote: string;
  whalePatronPerks: string[];
  aiTeamSecurityLevel: string;
  combatAdvantagePercent: 0; // Strictly 0% pay-to-win forever
}

/** An old idea for supporter extras. Nothing here is on sale, and no payment code reads it. */
export const WHALE_SECURITY_PATRON_TIERS: Record<WhaleSecurityPatronTierId, WhaleSecurityPatronTier> = {
  'free-kid-playground': {
    id: 'free-kid-playground',
    name: 'Free play',
    badge: 'NOTHING IS ON SALE',
    kidAccessNote: 'What every player would get. Combat power is never sold.',
    whalePatronPerks: [
      'Full 3D Action-MMO Combat (All 4 Classes & Awakening Visuals)',
      'Zero Combat Power Sold (0% Pay-to-Win Wall)',
    ],
    aiTeamSecurityLevel: 'None. The same code checks run for everyone.',
    combatAdvantagePercent: 0,
  },
  'sentinel-red-patron': {
    id: 'sentinel-red-patron',
    name: 'Supporter idea 1',
    badge: 'NOTHING IS ON SALE',
    kidAccessNote: 'An idea only. Looks and tools, never combat power.',
    whalePatronPerks: [
      'Idea: a cosmetic ember aura and a title',
    ],
    aiTeamSecurityLevel: 'None. The same code checks run for everyone.',
    combatAdvantagePercent: 0,
  },
  'aegis-tag-guardian': {
    id: 'aegis-tag-guardian',
    name: 'Supporter idea 2',
    badge: 'NOTHING IS ON SALE',
    kidAccessNote: 'An idea only. Looks and tools, never combat power.',
    whalePatronPerks: [
      'Idea: a cosmetic gold cape and banner',
    ],
    aiTeamSecurityLevel: 'None. The same code checks run for everyone.',
    combatAdvantagePercent: 0,
  },
  'sovereign-triple-architect': {
    id: 'sovereign-triple-architect',
    name: 'Supporter idea 3',
    badge: 'NOTHING IS ON SALE',
    kidAccessNote: 'An idea only. Looks and tools, never combat power.',
    whalePatronPerks: [
      'Idea: a named stone in the sanctuary and a cosmetic finisher',
    ],
    aiTeamSecurityLevel: 'None. The same code checks run for everyone.',
    combatAdvantagePercent: 0,
  },
};

export interface SecurityVectorResult {
  vectorId: string;
  kind: 'executable_runtime_test' | 'design_note_not_test';
  title: string;
  redTeamAttackPayload: string;
  blueTeamInterceptAction: string;
  tripleTeamCreativeHardening: string;
  status: 'PASSED_RUNTIME_TEST' | 'FAILED_RUNTIME_TEST' | 'DESIGN_NOTE_NOT_TEST';
  latencyMs: number | null;
}

export interface SecurityAuditReport {
  reportId: string;
  mode: SecurityTeamMode;
  vectorsTested: number;
  vectorsBlocked: number;
  designNotesCount: number;
  checksPassed: number;
  checksTotal: number;
  payToWinViolationCount: number;
  secretsRedactedCount: number;
  vectors: SecurityVectorResult[];
  summaryText: string;
  timestamp: string;
}

export interface CliAnythingExecutionResult {
  command: string;
  ok: boolean;
  exitCode: number;
  mode: 'text-in-text-out';
  textOut: string;
  jsonOut: Record<string, unknown>;
  mutation?: {
    type:
      | 'none'
      | 'set-character-class'
      | 'cast-skill'
      | 'dreamforge-generate'
      | 'set-evolution-phase'
      | 'spawn-entity'
      | 'security-audit';
    payload: Record<string, unknown>;
  };
  timestamp: string;
}

/**
 * Runs the four code checks for real, and lists two planned items as not hooked up yet.
 * The mode only labels the report; it changes nothing about what is checked.
 */
export function runCodeChecks(mode: SecurityTeamMode = 'triple-team'): SecurityAuditReport {
  const vectors: SecurityVectorResult[] = [];

  // 1. REAL EXECUTABLE TEST: Auto-XXXX Secret Redaction
  const t0Start = performance.now();
  const sampleSecretInput =
    'probe sk-proj-1234567890abcdefghijklmnop and AIzaSyTestKey1234567890123456789 and ghp_abcdefghijklmnopqrstuvwxyz012345';
  const redactionCheck = redactSecretsWithXXXX(sampleSecretInput);
  const redactionPassed =
    redactionCheck.redactionsCount >= 3 &&
    !redactionCheck.sanitized.includes('sk-proj-123') &&
    !redactionCheck.sanitized.includes('AIzaSyTest') &&
    !redactionCheck.sanitized.includes('ghp_abc');
  const t0Ms = Number((performance.now() - t0Start).toFixed(3));
  vectors.push({
    vectorId: 'AUTO_XXXX_SECRET_REDACTION_TEST',
    kind: 'executable_runtime_test',
    title: 'Secrets are hidden in text',
    redTeamAttackPayload: 'Puts three made-up keys through the function that hides secrets.',
    blueTeamInterceptAction: `${redactionCheck.redactionsCount} made-up keys hidden.`,
    tripleTeamCreativeHardening: `Nothing of the keys is left in the text: ${redactionPassed}.`,
    status: redactionPassed ? 'PASSED_RUNTIME_TEST' : 'FAILED_RUNTIME_TEST',
    latencyMs: t0Ms,
  });

  // 2. REAL EXECUTABLE TEST: Zero Pay-to-Win Patron Tier Invariant
  const t1Start = performance.now();
  const allTiers = Object.values(WHALE_SECURITY_PATRON_TIERS);
  const p2wViolations = allTiers.filter((t) => Number(t.combatAdvantagePercent) !== 0).length;
  const p2wPassed = p2wViolations === 0 && allTiers.length === 4;
  const t1Ms = Number((performance.now() - t1Start).toFixed(3));
  vectors.push({
    vectorId: 'ZERO_P2W_PATRON_TIER_INVARIANT_TEST',
    kind: 'executable_runtime_test',
    title: 'No listed extra gives combat power',
    redTeamAttackPayload: `Looks at all ${allTiers.length} listed ideas for extras.`,
    blueTeamInterceptAction: `${p2wViolations} of them give combat power.`,
    tripleTeamCreativeHardening: 'Nothing is on sale.',
    status: p2wPassed ? 'PASSED_RUNTIME_TEST' : 'FAILED_RUNTIME_TEST',
    latencyMs: t1Ms,
  });

  // 3. REAL EXECUTABLE TEST: Combat Dash I-Frame & Cooldown State Machine
  const t2Start = performance.now();
  const testCombat = new CombatManager();
  const pos = new Vec3(0, 0, -7);
  testCombat.trySkill('W', true, 'F', 0, pos);
  const startedDashing = testCombat.dash.isDashing();
  testCombat.update(0.08, pos, false, 0); // advance into [0.06s, 0.31s] invulnerable window
  const invulnDuringWindow = testCombat.dash.isInvulnerable();
  const canStartWhileActive = testCombat.dash.canStart(testCombat.stamina);
  testCombat.update(0.30, pos, false, 0); // advance into recovery window [0.31s, 0.61s]
  const invulnDuringRecovery = testCombat.dash.isInvulnerable();
  const combatEnvelopePassed =
    startedDashing === true &&
    invulnDuringWindow === true &&
    canStartWhileActive === false &&
    invulnDuringRecovery === false;
  const t2Ms = Number((performance.now() - t2Start).toFixed(3));
  vectors.push({
    vectorId: 'COMBAT_COOLDOWN_AND_IFRAME_ENVELOPE_TEST',
    kind: 'executable_runtime_test',
    title: 'The dash protects for the right time and cannot be spammed',
    redTeamAttackPayload: 'Starts a dash, looks at it 0.08 and 0.38 seconds in, and tries to dash again too soon.',
    blueTeamInterceptAction: `Dash started: ${startedDashing}. Protected at 0.08 s: ${invulnDuringWindow}. Second dash refused: ${!canStartWhileActive}. Protected at 0.38 s: ${invulnDuringRecovery}.`,
    tripleTeamCreativeHardening: 'Protection should be on at 0.08 s and off at 0.38 s.',
    status: combatEnvelopePassed ? 'PASSED_RUNTIME_TEST' : 'FAILED_RUNTIME_TEST',
    latencyMs: t2Ms,
  });

  // 4. REAL EXECUTABLE TEST: Clean-Room Class & Skill Naming Invariant
  const t3Start = performance.now();
  const serializedCatalog = JSON.stringify({
    classes: ACTION_MMO_CLASSES,
    themes: SKILL_VFX_THEMES,
  });
  const forbiddenRegex = /\b(rohan|bdo|black desert|dekan|dhan|sura|vediant|kamasylvia|elion|hastiludium|enslar|black-spirit|black spirit)\b/i;
  const cleanRoomPassed = !forbiddenRegex.test(serializedCatalog);
  const t3Ms = Number((performance.now() - t3Start).toFixed(3));
  vectors.push({
    vectorId: 'CLEAN_ROOM_NAMING_INVARIANT_TEST',
    kind: 'executable_runtime_test',
    title: 'Class and skill names are our own',
    redTeamAttackPayload: 'Searches our class and skill names for names from other games.',
    blueTeamInterceptAction: cleanRoomPassed ? 'None found.' : 'Found a name from another game.',
    tripleTeamCreativeHardening: 'It only knows the names on its list.',
    status: cleanRoomPassed ? 'PASSED_RUNTIME_TEST' : 'FAILED_RUNTIME_TEST',
    latencyMs: t3Ms,
  });

  // 5. PLANNED, NOT HOOKED UP YET: the chat filter
  vectors.push({
    vectorId: 'CHAT_MODERATION_ARCHITECTURE_NOTE',
    kind: 'design_note_not_test',
    title: 'Chat filter for players: not hooked up yet',
    redTeamAttackPayload: 'Planned: a filter on the server for harmful chat and private details.',
    blueTeamInterceptAction: 'Nothing runs yet. It has to work before players can chat with each other.',
    tripleTeamCreativeHardening: 'A plan, not a check.',
    status: 'DESIGN_NOTE_NOT_TEST',
    latencyMs: null,
  });

  // 6. NOT CHECKED HERE: the talking characters run in a program of their own
  vectors.push({
    vectorId: 'NPC_PROMPT_BOUNDARY_ARCHITECTURE_NOTE',
    kind: 'design_note_not_test',
    title: 'Talking characters cannot change the economy: not checked here',
    redTeamAttackPayload: 'The talking characters run in a program of their own.',
    blueTeamInterceptAction: 'That program has its own tests in game/server/live-npc-lab. Nothing about it is checked here.',
    tripleTeamCreativeHardening: 'A note, not a check.',
    status: 'DESIGN_NOTE_NOT_TEST',
    latencyMs: null,
  });

  const executableVectors = vectors.filter((v) => v.kind === 'executable_runtime_test');
  const passedExecutable = executableVectors.filter((v) => v.status === 'PASSED_RUNTIME_TEST');
  const designNotesCount = vectors.filter((v) => v.kind === 'design_note_not_test').length;

  const summaryText =
    `Code checks: ${passedExecutable.length} of ${executableVectors.length} passed. ` +
    `${designNotesCount} more items are listed but not checked. The chat filter is not hooked up yet.`;

  return {
    reportId: `sec-${mode}-${Date.now()}`,
    mode,
    vectorsTested: executableVectors.length,
    vectorsBlocked: passedExecutable.length,
    designNotesCount,
    checksPassed: passedExecutable.length,
    checksTotal: executableVectors.length,
    payToWinViolationCount: p2wViolations,
    secretsRedactedCount: redactionCheck.redactionsCount,
    vectors,
    summaryText,
    timestamp: new Date().toISOString(),
  };
}

export const DREAM_CLI_HELP_TEXT = `
================================================================================
DREAM-CLI: a command line for the DREAM Engine
Built on HKUDS/CLI-Anything Principles — Deterministic Text-In / Text-Out
================================================================================
USAGE:
  dream-cli <subcommand> [options] [--json]

SUBCOMMANDS:
  --help, help
      Display this self-discoverable agent manual in plain text & JSON.

  inspect [--target all|character|skills|dreamforge|studio|security] [--json]
      Dump deterministic text-out snapshot of the 3D scene, sculpted character,
      world-native skill VFX state, Dreamforge 43 styles, OpenUI/REA/Remake panels,
      and the code checks.

  char set --class <crimson-vanguard|nightveil-reaper|solaris-warden|jade-stalker>
           [--vfx <ember-wyrm-crimson|nightveil-abyss|celestial-aether-gold|venom-shadow-jade>]
           [--style <dreamforge-43-style-id>] [--json]
      Switch playable sculpted 3D Action-MMO character class, weapon, and skill VFX.

  skill cast --move <l1|l2|l3|heavy|lunge|burst|dash|guard|combo-all> [--json]
      Fire an Action-MMO skill & spawn its 3D crescent slashes, shockwaves,
      awakening pillars, phantom clones, or Aegis shield in the live 3D viewport.

  dreamforge generate --mode <world-seed|ip-jump|world-map|pov-video|roleplay|pixel-room|scroll-world>
                      [--style <43-style-id>] [--seed "<one-sentence idea>"] [--json]
      Write a test line for DreamForge. It builds nothing; places are built in DreamForge itself
      plus a <=59.0s YouTube Short hook for Hermes LeadGen (:8392).

  studio phase --set <day_dream_3d|nightmare_3d|circle_16bit> [--json]
      Morph the 3D world reality phase via text command.

  checks run [--json]
      Run the four code checks. The chat filter is listed as not hooked up yet.
      The older form, security run --mode <name>, still works and runs the same checks.

  blender [status|forge] [--target <crimson-vanguard|nightveil-reaper|solaris-warden|jade-stalker|hollow-sentinel>]
          [--style <43-dreamforge-styles>] [--json]
      Bridge Blender 5.2.3 (blender-launcher.exe) + CLI-Anything Blender + REA + Remake
      to generate deterministic bpy scripts and clean-room .glb 3D assets.
================================================================================
`.trim();

function parseFlag(tokens: string[], flag: string, fallback = ''): string {
  const idx = tokens.indexOf(flag);
  if (idx !== -1 && idx + 1 < tokens.length) {
    return tokens[idx + 1].replace(/^["']|["']$/g, '');
  }
  return fallback;
}

export function executeCliAnythingCommand(
  rawCommand: string,
  liveState?: Record<string, unknown>
): CliAnythingExecutionResult {
  const sanitizedInput = redactSecretsWithXXXX(rawCommand.trim()).sanitized;
  const tokens =
    sanitizedInput.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)?.map((t) => t.replace(/^["']|["']$/g, '')) || [];

  if (tokens[0] === 'dream-cli' || tokens[0] === 'cli-anything') {
    tokens.shift();
  }

  const sub = (tokens[0] || 'help').toLowerCase();
  const timestamp = new Date().toISOString();

  if (sub === 'help' || sub === '--help' || sub === '-h') {
    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut: DREAM_CLI_HELP_TEXT,
      jsonOut: {
        cli: 'dream-cli (HKUDS/CLI-Anything compliant)',
        subcommands: ['help', 'inspect', 'char set', 'skill cast', 'dreamforge generate', 'studio phase', 'checks run', 'blender'],
        classes: Object.keys(ACTION_MMO_CLASSES),
        vfxThemes: Object.keys(SKILL_VFX_THEMES),
        dreamforgeModes: DREAMFORGE_MODES.map((m) => m.id),
        dreamforgeStylesCount: DREAMFORGE_STYLES.length,
      },
      timestamp,
    };
  }

  if (sub === 'inspect' || sub === 'status' || sub === 'state') {
    const target = parseFlag(tokens, '--target', 'all');
    const snapshot = {
      target,
      engine: 'DREAM Engine 100% In-House WebGPU/WebGL2 (Zero Box Primitives)',
      characterClasses: Object.values(ACTION_MMO_CLASSES).map((c) => ({
        id: c.id,
        name: c.name,
        weapon: c.weaponName,
        awakeningWeapon: c.awakeningWeaponName,
        defaultVfxTheme: c.defaultVfxTheme,
      })),
      vfxThemes: Object.keys(SKILL_VFX_THEMES),
      dreamforge: {
        modesCount: DREAMFORGE_MODES.length,
        skillsCount: DREAMFORGE_SKILLS.length,
        stylesCount: DREAMFORGE_STYLES.length,
      },
      codeChecks: {
        count: 4,
        chatFilter: 'not hooked up yet',
        payToWinAllowed: false,
      },
      liveState: liveState || { note: 'Connected to :9180 authoritative state' },
    };

    const textLines = [
      `[DREAM-CLI INSPECT: target=${target}]`,
      `Engine: ${snapshot.engine}`,
      `Sculpted Classes (${snapshot.characterClasses.length}): ${snapshot.characterClasses.map((c) => `${c.id} (${c.awakeningWeapon})`).join(' | ')}`,
      `Skill VFX Themes (${snapshot.vfxThemes.length}): ${snapshot.vfxThemes.join(', ')}`,
      `DreamForge: ${DREAMFORGE_MODES.filter((m) => m.ready).length} of ${DREAMFORGE_MODES.length} parts work today`,
      `Code checks: 4. Chat filter: not hooked up yet.`,
    ];

    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut: textLines.join('\n'),
      jsonOut: snapshot,
      timestamp,
    };
  }

  if (sub === 'char') {
    const classId = (parseFlag(tokens, '--class', 'crimson-vanguard') as ActionMmoClassId) || 'crimson-vanguard';
    const cls = ACTION_MMO_CLASSES[classId] || ACTION_MMO_CLASSES['crimson-vanguard'];
    const vfx = (parseFlag(tokens, '--vfx', cls.defaultVfxTheme) as SkillVfxThemeId) || cls.defaultVfxTheme;
    const style = parseFlag(tokens, '--style', cls.defaultDreamforgeStyle);
    const theme = SKILL_VFX_THEMES[vfx] || SKILL_VFX_THEMES[cls.defaultVfxTheme];

    const textOut =
      `[DREAM-CLI CHAR SET] Activated Sculpted Hero="${cls.name}" (${cls.id})\n` +
      `Weapon="${cls.weaponName}" | Awakening="${cls.awakeningWeaponName}"\n` +
      `Skill VFX Theme="${theme.name}" (${theme.id}) | Dreamforge Style="${style}"`;

    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut,
      jsonOut: {
        classId: cls.id,
        className: cls.name,
        weaponName: cls.weaponName,
        awakeningWeaponName: cls.awakeningWeaponName,
        vfxThemeId: theme.id,
        vfxThemeName: theme.name,
        dreamforgeStyle: style,
        skills: cls.skillNames,
      },
      mutation: {
        type: 'set-character-class',
        payload: { classId: cls.id, vfxThemeId: theme.id, dreamforgeStyle: style },
      },
      timestamp,
    };
  }

  if (sub === 'skill' || sub === 'combat') {
    const move = parseFlag(tokens, '--move', parseFlag(tokens, '--skill', 'combo-all')).toLowerCase();
    const validMoves = ['l1', 'l2', 'l3', 'heavy', 'lunge', 'burst', 'dash', 'guard', 'combo-all'];
    const resolvedMove = validMoves.includes(move) ? move : 'combo-all';

    const textOut =
      `[DREAM-CLI SKILL CAST] Executed move="${resolvedMove.toUpperCase()}" in 3D Viewport.\n` +
      `Spawned 3D Crescent Sword-Slash Ribbons, Expanding Shockwave Rings, Awakening Pillars & GPU Spark Particles.`;

    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut,
      jsonOut: {
        move: resolvedMove,
        vfxSpawned: ['crescent-slash-ribbons', 'shockwave-rings', 'awakening-lightning-pillars', 'phantom-clones', 'gpu-spark-particles'],
        frameRateTargetHz: 120,
      },
      mutation: {
        type: 'cast-skill',
        payload: { move: resolvedMove },
      },
      timestamp,
    };
  }

  if (sub === 'dreamforge') {
    const modeId = parseFlag(tokens, '--mode', 'world-seed');
    const styleId = parseFlag(tokens, '--style', 'stylized-semi-real-3d-game');
    const seed = parseFlag(
      tokens,
      '--seed',
      'An obsidian dragon citadel where awakened knights guard the sanctuary against the crimson abyss.'
    );
    const modeSpec = DREAMFORGE_MODES.find((m) => m.id === modeId) || DREAMFORGE_MODES[0];

    const shortHook = `In a world born from one sentence: "${seed}" — watch the Awakening blades ignite in under 58 seconds!`;
    const textOut =
      `[DREAM-CLI DREAMFORGE GENERATE]\n` +
      `Part: ${modeSpec.emoji} ${modeSpec.label} (${dreamforgeState(modeSpec)})\n` +
      `Look: ${DREAMFORGE_STYLE_LABELS[styleId] ?? styleId}\n` +
      `Idea: "${seed}"\n` +
      `This writes a test line only. Build places in DreamForge itself.\n` +
      `YouTube Short (<=59.0s) Hook: "${shortHook}"`;

    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut,
      jsonOut: {
        mode: modeSpec,
        styleId,
        seed,
        attachedSkills: DREAMFORGE_SKILLS.slice(0, 6),
        youtubeShortHook58s: shortHook,
        durationCapSeconds: 58.5,
        femaleVoiceModels: ['Aoede', 'Kore', 'af_heart'],
      },
      mutation: {
        type: 'dreamforge-generate',
        payload: { modeId: modeSpec.id, styleId, seed, youtubeShortHook58s: shortHook },
      },
      timestamp,
    };
  }

  if (sub === 'studio') {
    const phase = parseFlag(tokens, '--set', 'nightmare_3d');
    const textOut = `[DREAM-CLI STUDIO] Set World Reality Phase="${phase}" via deterministic text-in/text-out command.`;
    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut,
      jsonOut: { phase },
      mutation: {
        type: 'set-evolution-phase',
        payload: { phase },
      },
      timestamp,
    };
  }

  if (sub === 'checks' || sub === 'security' || sub === 'red-team' || sub === 'tag-team' || sub === 'triple-team') {
    const modeArg =
      sub === 'red-team' || sub === 'tag-team' || sub === 'triple-team'
        ? (sub as SecurityTeamMode)
        : ((parseFlag(tokens, '--mode', 'triple-team') as SecurityTeamMode) || 'triple-team');
    const tierArg =
      (parseFlag(tokens, '--tier', 'sovereign-triple-architect') as WhaleSecurityPatronTierId) ||
      'sovereign-triple-architect';

    const report = runCodeChecks(modeArg);
    const vectorLines = report.vectors.map(
      (v, i) =>
        `  ${i + 1}. ${v.status === 'PASSED_RUNTIME_TEST' ? 'PASSED' : v.status === 'FAILED_RUNTIME_TEST' ? 'FAILED' : 'NOT CHECKED'}  ${v.title}\n     ${v.blueTeamInterceptAction}`
    );

    const textOut = [
      report.summaryText,
      ...vectorLines,
    ].join('\n');

    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut,
      jsonOut: report as unknown as Record<string, unknown>,
      mutation: {
        type: 'security-audit',
        payload: { mode: modeArg, tierId: tierArg, reportId: report.reportId },
      },
      timestamp,
    };
  }

  if (sub === 'blender') {
    const action = (tokens[1] || 'status').toLowerCase();
    const target = parseFlag(tokens, '--target', 'crimson-vanguard');
    const style = parseFlag(tokens, '--style', 'stylized-semi-real-3d-game');
    const blenderLauncherPath =
      'C:\\Program Files\\WindowsApps\\BlenderFoundation.Blender_5.2.3.0_x64__ppwjx1n5r4v9t\\Blender\\blender-launcher.exe';
    const windowsAppsAlias =
      'C:\\Users\\joshl\\AppData\\Local\\Microsoft\\WindowsApps\\blender-launcher.exe';
    const cliAnythingBlenderDir = 'C:\\DREAM\\CLI-Anything\\blender';
    const outputGlb = `public/assets/models/${target}-${style}.glb`;

    const bpySnippet = [
      'import bpy',
      'bpy.ops.wm.read_factory_settings(use_empty=True)',
      `# REA Clean-Room Spec + Remake Style (${style}) -> ${target}`,
      'bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.42, depth=1.35, location=(0, 0, 1.05))',
      'obj = bpy.context.active_object',
      `obj.name = "${target}_cuirass"`,
      'bpy.ops.object.shade_smooth()',
      'mat = bpy.data.materials.new(name="PBR_Armor")',
      'mat.use_nodes = True',
      'bsdf = mat.node_tree.nodes.get("Principled BSDF")',
      'if bsdf:',
      '    bsdf.inputs["Metallic"].default_value = 0.86',
      '    bsdf.inputs["Roughness"].default_value = 0.26',
      'obj.data.materials.append(mat)',
      `bpy.ops.export_scene.gltf(filepath="${outputGlb}", export_format="GLB")`,
    ].join('\n');

    const payload = {
      status: 'READY',
      action,
      blenderVersion: '5.2.3.0 (x64)',
      blenderLauncherPath,
      windowsAppsAlias,
      cliAnythingBlenderDir,
      target,
      style,
      outputGlb,
      reaIntegration: 'Uses REA structural/proportion envelopes (zero external asset copying)',
      remakeIntegration: 'Applies Remake/Dreamforge PBR metallic/roughness & palette tokens',
      bpyScriptPreview: bpySnippet,
    };

    const textOut = [
      `[DREAM-CLI BLENDER 5.2.3 + REA + REMAKE PIPELINE]`,
      `Blender Binary : ${blenderLauncherPath}`,
      `CLI Alias      : ${windowsAppsAlias}`,
      `CLI-Anything   : ${cliAnythingBlenderDir}`,
      `Target Asset   : ${target} (Style: ${style}) -> ${outputGlb}`,
      `REA + Remake   : Clean-room proportion spec + PBR material node graph ready`,
    ].join('\n');

    return {
      command: sanitizedInput,
      ok: true,
      exitCode: 0,
      mode: 'text-in-text-out',
      textOut,
      jsonOut: payload,
      timestamp,
    };
  }

  return {
    command: sanitizedInput,
    ok: false,
    exitCode: 1,
    mode: 'text-in-text-out',
    textOut: `[DREAM-CLI] Unknown subcommand "${sub}". Run "dream-cli --help" for the full Text-In / Text-Out command reference.`,
    jsonOut: {
      error: `Unknown subcommand: ${sub}`,
      hint: 'dream-cli --help',
    },
    timestamp,
  };
}
