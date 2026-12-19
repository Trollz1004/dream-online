/**
 * Headless inbox runner ("the wheel") on the Alienware node.
 *
 * Turns a dropped Markdown task file in %USERPROFILE%\antigravity\.fable-kitchen\inbox\queued\
 * into a profiled Jev router decision, an isolated git worktree on branch ai/inbox/<id>,
 * a headless agy lane run with the cookbook's common rules prepended, a judge check
 * (PR URL present, plus Eyes PASS for design-visual), a PR comment starting with
 * "Router report: <lane> on Alienware", and a completed task file in done\ or failed\
 * with its log beside it.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  AgyDispatchAdapter,
  CodexCliDispatchAdapter,
  GeminiCliDispatchAdapter,
  OmnirouteClaudeCodeAdapter,
  resolveLastResortEnabled,
  type CommandExecRequest,
  type CommandExecResult,
  type CommandRunner,
  DEFAULT_RUNNER_GH_CONFIG_DIR,
  defaultCommandRunner,
  detectQuotaOr429Error,
  GEMINI_AUTH_METHOD_ERROR_REGEX,
  type DispatchAdapter,
  type DispatchPollResult,
  parseEyesGateVerdictFromOutput,
  parsePrUrlFromOutput,
  resolveRunnerGhConfigDir,
  RUNNER_GH_CONFIG_DIR_PORTABLE,
  scrubLaneEnv,
} from "./adapters/index.ts";

export {
  DEFAULT_RUNNER_GH_CONFIG_DIR,
  resolveRunnerGhConfigDir,
  RUNNER_GH_CONFIG_DIR_PORTABLE,
};
import {
  appendDecisionRecord,
  type DecisionRecord,
  DEFAULT_DECISIONS_LOG_PATH,
  DEFAULT_LANES_PATH,
  DEFAULT_QUOTA_COOLDOWN_HOURS,
  DEFAULT_QUOTA_COOLDOWN_MS,
  DEFAULT_RANKINGS_DIR,
  type ExecutorJobClass,
  formatQuotaColdLogLine,
  hashTaskDescription,
  isExecutorJobClass,
  type JevJobClass,
  JevRouter,
  JUDGE_HARNESS,
  type LaneTable,
  loadLaneTable,
  loadNewestWeeklyRanking,
  MAX_QUOTA_COOLDOWN_MS,
  MIN_QUOTA_COOLDOWN_MS,
  type ParsedQuotaCooldown,
  parseQuotaCooldown,
  parseQuotaCooldownHours,
  profileTask,
  QUOTA_RESET_BUFFER_MS,
  type QuotaCooldownSource,
  resolveLaneHarness,
  sanitizeDecisionLogText,
} from "./dream-task-router.ts";

export {
  DEFAULT_QUOTA_COOLDOWN_HOURS,
  DEFAULT_QUOTA_COOLDOWN_MS,
  formatQuotaColdLogLine,
  MAX_QUOTA_COOLDOWN_MS,
  MIN_QUOTA_COOLDOWN_MS,
  type ParsedQuotaCooldown,
  parseQuotaCooldown,
  parseQuotaCooldownHours,
  QUOTA_RESET_BUFFER_MS,
  type QuotaCooldownSource,
};
import {
  askPandaRoute,
  askPandaRouteDetailed,
  DEFAULT_PANDA_MIN_SUCCESS,
  DEFAULT_PANDA_MODE,
  DEFAULT_PANDA_POOL,
  DEFAULT_PANDA_POOL_PATH,
  DEFAULT_PANDA_ROUTE_URL,
  DEFAULT_PANDA_TIMEOUT_MS,
  ENGINE_FLOOR_MODELS,
  type EngineFloorModel,
  formatTaskLogFirstLine,
  isEngineFloorModel,
  loadPandaPool,
  type ModelPickerSource,
  PANDA_POOL_PORTABLE_PATH,
  type PandaRouteOptions,
  type PandaRouteResult,
  resolveAgyModelFromPool,
} from "./panda-route.ts";
import { RoutineScheduler } from "./routines.ts";
import { TopicEngine } from "./topic-engine.ts";
import { pollFixRequests } from "./fix-requests.ts";

export {
  askPandaRoute,
  askPandaRouteDetailed,
  DEFAULT_PANDA_MIN_SUCCESS,
  DEFAULT_PANDA_MODE,
  DEFAULT_PANDA_POOL,
  DEFAULT_PANDA_POOL_PATH,
  DEFAULT_PANDA_ROUTE_URL,
  DEFAULT_PANDA_TIMEOUT_MS,
  ENGINE_FLOOR_MODELS,
  type EngineFloorModel,
  formatTaskLogFirstLine,
  isEngineFloorModel,
  loadPandaPool,
  type ModelPickerSource,
  PANDA_POOL_PORTABLE_PATH,
  type PandaRouteOptions,
  type PandaRouteResult,
  resolveAgyModelFromPool,
};

const ROUTER_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = path.resolve(ROUTER_DIR, "..", "..");
export const DEFAULT_INBOX_DIR = path.join(
  os.homedir(),
  "antigravity",
  ".fable-kitchen",
  "inbox",
);
export const DEFAULT_RUNNER_RESTART_LOG_PATH = path.join(
  os.homedir(),
  "antigravity",
  ".fable-kitchen",
  "runner-restart.log",
);
export const DEFAULT_WORKTREE_PARENT_DIR = path.join(
  os.homedir(),
  "antigravity",
);
export const DEFAULT_INBOX_CONFIG_PATH = path.join(ROUTER_DIR, "INBOX.md");
export const DEFAULT_BASE_BRANCH = "origin/main";
export const DEFAULT_REPOS_PATH = path.join(ROUTER_DIR, "repos.json");
export const DEFAULT_REPO_NAME = "dream-online";
export const ANTIGRAVITY_REPO_ROOT_ENV = "ANTIGRAVITY_REPO_ROOT";
export const DREAM_INTAKE_REPO_ROOT_ENV = "DREAM_INTAKE_REPO_ROOT";
export const SWARM_COMMAND_REPO_ROOT_ENV = "SWARM_COMMAND_REPO_ROOT";
export const MAX_CONSECUTIVE_FAILURES = 3;
export const LANE_LIVENESS_TIMEOUT_MS = 10 * 60 * 1000;
export const LANE_PROCESS_MISSING_REASON = "lane process missing";
/** The code map script (task c1). The runner builds the map of each repo with it before a lane starts. */
export const DEFAULT_CODEMAP_SCRIPT_PATH = path.resolve(
  ROUTER_DIR,
  "..",
  "codemap",
  "build-codemap.mjs",
);
export const DEFAULT_FLEET_MAP_PATH = path.resolve(
  ROUTER_DIR,
  "..",
  "fleet",
  "fleet-map.json",
);
/** Copy of each repo's code map in the synced vault: %USERPROFILE%\Obsidian\Alienware\codemap\<repo>.md */
export const DEFAULT_CODEMAP_VAULT_DIR = path.join(
  os.homedir(),
  "Obsidian",
  "Alienware",
  "codemap",
);
/** A code map build that takes longer than this never blocks the task. */
export const CODEMAP_BUILD_TIMEOUT_MS = 60_000;
/** Portable path of the code map the brief points at (the runner fills in the repo). */
export const CODEMAP_BRIEF_PATH_TEMPLATE =
  "%USERPROFILE%\\antigravity\\.fable-kitchen\\codemap\\<repo>.md";
export const ROSTER_PATH_ENV = "ROSTER_PATH";
export const DEFAULT_ROSTER_PATH = path.join(
  os.homedir(),
  "antigravity",
  ".fable-kitchen",
  "roster",
  "roster.json",
);
export const ROSTER_PORTABLE_PATH =
  "%USERPROFILE%\\antigravity\\.fable-kitchen\\roster\\roster.json";
export const MAX_ROLE_COMPANION_SKILLS = 2;
export const DEFAULT_INBOX_WORKERS = 2;
export const INBOX_RUNNER_WORKERS_ENV = "INBOX_RUNNER_WORKERS";
export const LANES_NOW_FILE_NAME = "lanes-now.json";
export const WHEEL_HARNESSES = [
  "agy",
  "gemini-cli",
  "codex-cli",
  "omniroute-claude-code",
] as const;
export type WheelHarness = (typeof WHEEL_HARNESSES)[number];

export interface HarnessRunningNow {
  taskId: string;
  fileName: string;
  title: string;
  repo: string;
  lane: string;
  jobClass: JevJobClass;
  since: string;
}

export interface HarnessLastResult {
  taskId: string;
  fileName: string;
  repo: string;
  lane: string;
  jobClass: JevJobClass;
  status: "done" | "failed" | "blocked";
  prUrl: string | null;
  exitCode: number | null;
  finishedAt: string;
  reason: string;
}

export interface HarnessNowEntry {
  harness: string;
  status: "running" | "idle";
  running: HarnessRunningNow | null;
  taskId: string | null;
  fileName: string | null;
  title: string | null;
  repo: string | null;
  lane: string | null;
  jobClass: JevJobClass | null;
  since: string | null;
  lastResult: HarnessLastResult | null;
}

export interface LanesNowState {
  updatedAt: string;
  maxWorkers: number;
  activeWorkers: number;
  harnesses: Record<string, HarnessNowEntry>;
  [harnessKey: string]: unknown;
}

export function lanesNowPath(kitchenDir: string): string {
  return path.join(kitchenDir, LANES_NOW_FILE_NAME);
}

export type RolePickerSource = "ticket" | "lane";

export interface RosterEntry {
  id: string;
  name?: string;
  path: string;
}

export type CodemapState = "fresh" | "rebuilt" | "skipped";

export interface CodemapStatus {
  state: CodemapState;
  /** Why the map was skipped (or a note on a rebuilt map whose vault copy failed). */
  reason: string | null;
  /** Absolute path of the map under the kitchen folder. */
  mapPath: string;
}

/** One phrase for the first log line of a task: `code map: fresh`, `code map: rebuilt` or `code map: skipped (<why>)`. */
export function formatCodemapStatus(
  status: Pick<CodemapStatus, "state" | "reason">,
): string {
  if (status.state === "skipped") {
    return `code map: skipped (${status.reason || "unknown"})`;
  }
  return `code map: ${status.state}`;
}

export const INBOX_SUBFOLDERS = [
  "queued",
  "running",
  "done",
  "failed",
  "for-judge",
] as const;
export type InboxSubfolder = (typeof INBOX_SUBFOLDERS)[number];

export interface InboxFolders {
  root: string;
  queued: string;
  running: string;
  done: string;
  failed: string;
  blocked: string;
  /** Tasks for the judge lane (a live Claude session). The runner parks them here and never starts agy. */
  forJudge: string;
}

export interface ParsedInboxTask {
  id: string;
  fileName: string;
  title: string;
  forcedLane: string | null;
  web: "official" | null;
  headerError: string | null;
  forcedModel?: string | null;
  role: string | null;
  skills: string[];
  repo: string;
  baseOverride: string | null;
  inboxHeader: string | null;
  taskText: string;
  rawContent: string;
}

export interface InboxAttemptRecord {
  attemptNumber: number;
  lane: string;
  modelPickedBy?: ModelPickerSource;
  jobClass: JevJobClass;
  decisionHash: string;
  prompt: string;
  prUrl: string | null;
  eyesReportFirstLine: string | null;
  quotaError: boolean;
  passedJudge: boolean;
  failureReason: string | null;
  output: string;
  exitCode?: number | null;
}

export type InboxTickStatus =
  | "idle"
  | "busy"
  | "done"
  | "blocked"
  | "failed"
  | "stopped-three-failures"
  | "refused-gh-auth"
  | "refused-gh-owner"
  | "refused-onedrive-inbox"
  | "refused-malformed-header"
  | "refused-unknown-repo"
  | "refused-repo-root-missing"
  | "parked-for-judge";

export interface InboxTickResult {
  status: InboxTickStatus;
  taskId: string | null;
  fileName: string | null;
  repo: string | null;
  repoRoot: string | null;
  lane: string | null;
  modelPickedBy?: ModelPickerSource | null;
  role?: string | null;
  rolePickedBy?: RolePickerSource | null;
  jobClass: JevJobClass | null;
  decisionHash: string | null;
  reason: string;
  prUrl: string | null;
  prCommentBody: string | null;
  requeued: boolean;
  requeueCount: number;
  quotaFallbackTriggered: boolean;
  forcedLaneRequested: string | null;
  forcedLaneHonoured: boolean;
  worktreePath: string | null;
  branchName: string | null;
  baseBranch: string | null;
  worktreeRemoved: boolean;
  taskFinalPath: string | null;
  logFinalPath: string | null;
  transitions: string[];
  attempts: InboxAttemptRecord[];
}

export interface InboxRunnerOptions {
  inboxDir?: string;
  ghConfigDir?: string;
  worktreeParentDir?: string;
  repoRoot?: string;
  reposPath?: string;
  env?: NodeJS.ProcessEnv;
  configPath?: string;
  baseBranch?: string;
  lanesPath?: string;
  fleetMapPath?: string;
  rankingsDir?: string;
  decisionsLogPath?: string;
  runnerRestartLogPath?: string;
  stoppedPollIntervalMs?: number;
  router?: JevRouter;
  adapter?: DispatchAdapter;
  /** Optional per-harness or per-lane dispatch adapters for multi-harness tests. */
  adapters?: Partial<Record<string, DispatchAdapter>>;
  /** Number of concurrent workers across different harnesses and repos (default: 2). */
  maxWorkers?: number;
  /** Alias for maxWorkers (default: 2). */
  workers?: number;
  /** Optional path override for lanes-now.json (default: <kitchenDir>/lanes-now.json). */
  lanesNowPath?: string;
  commandRunner?: CommandRunner;
  now?: () => Date;
  extraSecretsToRedact?: string[];
  /** Optional liveness probe returning whether an agy child process is currently alive under the runner. */
  hasAgyChildProcess?: () => Promise<boolean> | boolean;
  /** Optional custom Panda route function returning the agy model string or null (or PandaRouteResult). */
  pandaRoute?: (
    taskText: string,
  ) =>
    | Promise<string | null | PandaRouteResult>
    | string
    | null
    | PandaRouteResult;
  /** Optional custom fetch implementation for Panda /route calls (so tests never touch the network). */
  pandaFetch?: typeof fetch;
  /** Optional Panda /route endpoint URL override. */
  pandaUrl?: string;
  /** Optional path to panda-pool.json. */
  pandaPoolPath?: string;
  /** Optional in-memory Panda pool map (agy model -> panda card id). */
  pandaPool?: Record<string, string>;
  /** Optional timeout in ms for Panda /route calls (default: 2000). */
  pandaTimeoutMs?: number;
  /** Folder for code maps (default: the kitchen folder's codemap\, i.e. %USERPROFILE%\antigravity\.fable-kitchen\codemap). */
  codemapDir?: string;
  /** Folder the code map is copied to (default: %USERPROFILE%\Obsidian\Alienware\codemap). */
  codemapVaultDir?: string;
  /** Path to build-codemap.mjs (default: ops/codemap/build-codemap.mjs in this repo). */
  codemapScriptPath?: string;
  /** Longest a code map build may take before the task goes on without it (default: 60000). */
  codemapTimeoutMs?: number;
  /** Optional path to roster.json (overrides ROSTER_PATH env and default %USERPROFILE%\antigravity\.fable-kitchen\roster\roster.json). */
  rosterPath?: string;
}

const PROMPT_BLOCK = "blocked by a prompt";

export function hasConsentPrompt(output: string): boolean {
  // Require both a data/consent notice and a request for an answer near the end.
  const tail = output.slice(-3000).replace(/\s+/g, " ");
  return /\b(?:usage[- ]data|consent|telemetry)\b/i.test(tail) &&
    /\bdo you (?:acknowledge|consent|agree|accept|allow)\b[^?]{0,160}\?|\b(?:reply|type|enter|press|select)\s+(?:with )?["'`\[(]?(?:yes|no|opt[ -]out|y\/n)\b|[\[(]y(?:es)?\/n(?:o)?[\])]/i.test(tail);
}

/** Create the local inbox folders. Refuse any path under OneDrive. */
export function ensureInboxFolders(
  inboxDir: string = DEFAULT_INBOX_DIR,
): InboxFolders {
  if (isOneDrivePath(inboxDir)) {
    throw new Error(
      "Inbox runner refused: inbox path must be a local folder under %USERPROFILE%\\antigravity\\.fable-kitchen\\inbox\\ and never under OneDrive.",
    );
  }
  const folders: InboxFolders = {
    root: inboxDir,
    queued: path.join(inboxDir, "queued"),
    running: path.join(inboxDir, "running"),
    done: path.join(inboxDir, "done"),
    failed: path.join(inboxDir, "failed"),
    blocked: path.join(inboxDir, "blocked"),
    forJudge: path.join(inboxDir, "for-judge"),
  };
  for (const dir of [
    folders.root,
    folders.queued,
    folders.running,
    folders.done,
    folders.failed,
    folders.blocked,
    folders.forJudge,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return folders;
}

export function isOneDrivePath(candidatePath: string): boolean {
  return /onedrive/i.test(candidatePath);
}

/**
 * Checks whether a task file names a path under OneDrive as its inbox.
 */
export function taskNamesOneDriveInbox(
  rawContent: string,
  inboxHeader?: string | null,
): boolean {
  if (inboxHeader && isOneDrivePath(inboxHeader)) {
    return true;
  }
  const lines = rawContent.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^inbox\s*:/i.test(trimmed) && isOneDrivePath(trimmed)) {
      return true;
    }
    if (
      /\binbox\b[^\r\n]*\bonedrive\b|\bonedrive\b[^\r\n]*\binbox\b/i.test(
        trimmed,
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Reads the base branch from a `base: <branch>` config line in a file or raw text,
 * defaulting to `origin/ai/stack2/2026-11-04`.
 */
export function readBaseBranchFromConfig(
  configPathOrText: string = DEFAULT_INBOX_CONFIG_PATH,
): string {
  let content = "";
  if (
    configPathOrText.includes("\n") ||
    /^\s*base\s*:/im.test(configPathOrText)
  ) {
    content = configPathOrText;
  } else if (fs.existsSync(configPathOrText)) {
    content = fs.readFileSync(configPathOrText, "utf8");
  }
  const match = content.match(/^\s*base\s*:\s*([^\s#`]+)\s*$/im);
  if (match && match[1]) {
    return match[1].trim();
  }
  return DEFAULT_BASE_BRANCH;
}

export interface RepoMapEntry {
  /** `self` means the runner's own repo root. */
  root?: string;
  /** Name of the environment variable that holds the repo root folder. */
  rootEnv?: string;
  /** Root used when `rootEnv` is unset or empty; may contain %NAME% placeholders such as %USERPROFILE%. */
  defaultRoot?: string;
  /** Worktree folder prefix; the task id is appended. */
  worktreePrefix?: string;
}

export interface RepoMap {
  /** GitHub login gh must be signed in as before the runner makes any gh call. */
  expectedOwner: string;
  repos: Record<string, RepoMapEntry>;
}

export interface ResolvedRepoTarget {
  /** Canonical repo name as written in the repo map. */
  name: string;
  root: string;
  worktreePrefix: string;
  /** Human-readable origin of the root (for messages), never an env value. */
  rootSource: string;
}

export type RepoResolution =
  { ok: true; target: ResolvedRepoTarget } | { ok: false; reason: string };

/**
 * Loads and validates the repo map (ops/router/repos.json) that backs the task file `repo:` selector.
 */
export function loadRepoMap(reposPath: string = DEFAULT_REPOS_PATH): RepoMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(reposPath, "utf8"));
  } catch (err) {
    throw new Error(
      `Inbox runner cannot load the repo map at ${path.basename(reposPath)}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
  const repos = (parsed as { repos?: unknown } | null)?.repos;
  if (!repos || typeof repos !== "object" || Array.isArray(repos)) {
    throw new Error('Inbox runner repo map must contain a "repos" object.');
  }
  const expectedOwner = (parsed as { expectedOwner?: unknown } | null)
    ?.expectedOwner;
  if (
    typeof expectedOwner !== "string" ||
    !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(expectedOwner.trim())
  ) {
    throw new Error(
      'Inbox runner repo map must contain an "expectedOwner" GitHub login.',
    );
  }
  const map: RepoMap = {
    expectedOwner: expectedOwner.trim(),
    repos: repos as Record<string, RepoMapEntry>,
  };
  for (const [name, entry] of Object.entries(map.repos)) {
    if (!entry || typeof entry !== "object") {
      throw new Error(`Inbox runner repo map entry ${name} must be an object.`);
    }
    if (entry.root !== "self" && !entry.rootEnv && !entry.defaultRoot) {
      throw new Error(
        `Inbox runner repo map entry ${name} needs root "self", a rootEnv, or a defaultRoot.`,
      );
    }
  }
  if (!Object.hasOwn(map.repos, DEFAULT_REPO_NAME)) {
    throw new Error(
      `Inbox runner repo map must contain the default repo ${DEFAULT_REPO_NAME}.`,
    );
  }
  return map;
}

function readEnvValue(
  env: NodeJS.ProcessEnv,
  name: string,
): string | undefined {
  if (Object.hasOwn(env, name)) return env[name];
  const lower = name.toLowerCase();
  const key = Object.keys(env).find(
    (candidate) => candidate.toLowerCase() === lower,
  );
  return key === undefined ? undefined : env[key];
}

/**
 * Expands %NAME% placeholders from the environment (USERPROFILE falls back to the OS home folder).
 * Returns null when a placeholder cannot be resolved.
 */
export function expandEnvPlaceholders(
  value: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  let unresolved = false;
  const expanded = value.replace(
    /%([A-Za-z_][A-Za-z0-9_]*)%/g,
    (_match, name: string) => {
      let resolved = readEnvValue(env, name)?.trim();
      if (!resolved && name.toUpperCase() === "USERPROFILE") {
        resolved = os.homedir();
      }
      if (!resolved) {
        unresolved = true;
        return "";
      }
      return resolved;
    },
  );
  return unresolved ? null : expanded;
}

/**
 * Writes the user folder back as %USERPROFILE% so messages and logs never carry a user folder name.
 */
export function toPortablePath(
  absolutePath: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const homes = [readEnvValue(env, "USERPROFILE")?.trim(), os.homedir()].filter(
    (home): home is string => Boolean(home),
  );
  const normalizedTarget = absolutePath.replace(/\\/g, "/");
  for (const home of homes) {
    const trimmed = home.replace(/[\\/]+$/, "").replace(/\\/g, "/");
    if (
      trimmed &&
      normalizedTarget.toLowerCase().startsWith(trimmed.toLowerCase())
    ) {
      return `%USERPROFILE%${normalizedTarget.slice(trimmed.length).replace(/\//g, "\\")}`;
    }
  }
  return absolutePath;
}

/**
 * Resolves a task file `repo:` value through the repo map to a repo root folder.
 * `dream-online` is the runner's own repo root; `ANTIGRAVITY` is the folder named in the
 * ANTIGRAVITY_REPO_ROOT environment variable (default from the map). An unknown repo is refused.
 */
export function resolveRepoTarget(
  repoName: string,
  options: { map: RepoMap; env?: NodeJS.ProcessEnv; selfRoot?: string },
): RepoResolution {
  const env = options.env ?? process.env;
  const requested = (repoName ?? "").trim() || DEFAULT_REPO_NAME;
  const knownNames = Object.keys(options.map.repos);
  const canonical = knownNames.find(
    (name) => name.toLowerCase() === requested.toLowerCase(),
  );
  if (!canonical) {
    return {
      ok: false,
      reason: `unknown repo "${requested}". Known repos: ${[...knownNames]
        .sort((a, b) => a.localeCompare(b))
        .join(", ")} (see ops/router/repos.json).`,
    };
  }

  const entry = options.map.repos[canonical];
  const worktreePrefix =
    entry.worktreePrefix?.trim() || `${canonical}-wt-inbox-`;

  if (entry.root === "self") {
    return {
      ok: true,
      target: {
        name: canonical,
        root: path.resolve(options.selfRoot ?? DEFAULT_REPO_ROOT),
        worktreePrefix,
        rootSource: "the runner repo root",
      },
    };
  }

  const fromEnv = entry.rootEnv
    ? readEnvValue(env, entry.rootEnv)?.trim()
    : undefined;
  const rawRoot = fromEnv || entry.defaultRoot;
  const rootSource = fromEnv
    ? `the ${entry.rootEnv} environment variable`
    : `the default root of repo ${canonical}${entry.rootEnv ? ` (set ${entry.rootEnv} to override)` : ""}`;
  if (!rawRoot) {
    return {
      ok: false,
      reason: `repo ${canonical} has no root; set ${entry.rootEnv ?? "a root"} in the environment.`,
    };
  }
  const expanded = expandEnvPlaceholders(rawRoot, env);
  if (!expanded) {
    return {
      ok: false,
      reason: `the root of repo ${canonical} (${rootSource}) uses an environment variable that is not set.`,
    };
  }
  const root = path.resolve(
    path.normalize(expanded.replace(/[\\/]/g, path.sep)),
  );
  return {
    ok: true,
    target: { name: canonical, root, worktreePrefix, rootSource },
  };
}

/**
 * Sanitizes a filename stem into a safe git branch / worktree id.
 */
export function sanitizeTaskId(fileName: string): string {
  const stem = fileName.replace(/\.md$/i, "").trim();
  const cleaned = stem
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "task";
}

/**
 * Parses a small Markdown task file with a title line, optional `lane:` line,
 * optional `repo:` line (default `dream-online`), optional `base:` line, and task text.
 */
export function parseInboxTaskFile(
  rawContent: string,
  fileName: string,
): ParsedInboxTask {
  const id = sanitizeTaskId(fileName);
  const lines = rawContent.split(/\r?\n/);

  let title = "";
  let forcedLane: string | null = null;
  let forcedModel: string | null = null;
  let web: "official" | null = null;
  let headerError: string | null = null;
  let role: string | null = null;
  let skills: string[] = [];
  let repo = DEFAULT_REPO_NAME;
  let baseOverride: string | null = null;
  let inboxHeader: string | null = null;
  const bodyLines: string[] = [];

  let inHeader = true;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (inHeader) {
      if (!trimmed) {
        if (title) {
          inHeader = false;
        }
        continue;
      }
      const kvMatch = trimmed.match(
        /^(title|lane|model|repo|base|inbox|role|skills|web)\s*:\s*(.*)$/i,
      );
      if (kvMatch) {
        const key = kvMatch[1].toLowerCase();
        const val = kvMatch[2].trim();
        if (key === "title" && val) title = val;
        else if (key === "lane") forcedLane = val || null;
        else if (key === "model") forcedModel = val || null;
        else if (key === "web") {
          if (val === "official") web = "official";
          else headerError = `Invalid web header: ${val}`;
        } else if (key === "role") role = val || null;
        else if (key === "skills") {
          skills = val
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, MAX_ROLE_COMPANION_SKILLS);
        } else if (key === "repo" && val) repo = val;
        else if (key === "base" && val) baseOverride = val;
        else if (key === "inbox" && val) inboxHeader = val;
        continue;
      }
      if (!title) {
        title = trimmed.replace(/^#+\s*/, "").trim();
        continue;
      }
      inHeader = false;
      bodyLines.push(rawLine);
    } else {
      bodyLines.push(rawLine);
    }
  }

  if (!title) {
    title = id;
  }
  const taskText = bodyLines.join("\n").trim() || title;

  return {
    id,
    fileName,
    title,
    forcedLane,
    web,
    headerError,
    forcedModel,
    role,
    skills,
    repo,
    baseOverride,
    inboxHeader,
    taskText,
    rawContent,
  };
}

/**
 * Checks whether a candidate lane name exists in ops/router/lanes.json.
 */
export function isKnownLaneInTable(
  table: LaneTable,
  candidateLane: string,
): boolean {
  const normalized = candidateLane.trim();
  if (!normalized) return false;
  const lower = normalized.toLowerCase();

  if (isExecutorJobClass(lower)) {
    return Boolean(table.lanes[lower]);
  }

  for (const row of Object.values(table.lanes)) {
    if (row.lane === normalized || row.fallback === normalized) {
      return true;
    }
    if (Array.isArray(row.ladder) && row.ladder.includes(normalized)) {
      return true;
    }
  }
  for (const group of Object.values(table.quotaGroups ?? {})) {
    if (Array.isArray(group.lanes) && group.lanes.includes(normalized)) {
      return true;
    }
  }
  // A header "lane:" naming a model id listed in laneSettings is honoured as that model.
  if (
    table.laneSettings &&
    Object.prototype.hasOwnProperty.call(table.laneSettings, normalized)
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves the roster JSON file path from an explicit option, env ROSTER_PATH,
 * or default %USERPROFILE%\antigravity\.fable-kitchen\roster\roster.json.
 */
export function resolveRosterPath(options?: {
  rosterPath?: string;
  env?: NodeJS.ProcessEnv;
}): string {
  const env = options?.env ?? process.env;
  const explicit = options?.rosterPath?.trim();
  if (explicit) {
    return expandEnvPlaceholders(explicit, env) ?? explicit;
  }
  const fromEnv =
    readEnvValue(env, ROSTER_PATH_ENV)?.trim() ||
    readEnvValue(process.env, ROSTER_PATH_ENV)?.trim();
  if (fromEnv) {
    return expandEnvPlaceholders(fromEnv, env) ?? fromEnv;
  }
  const userProfile = readEnvValue(env, "USERPROFILE")?.trim();
  if (userProfile) {
    const candidate = path.join(
      userProfile,
      "antigravity",
      ".fable-kitchen",
      "roster",
      "roster.json",
    );
    if (fs.existsSync(candidate) || !fs.existsSync(DEFAULT_ROSTER_PATH)) {
      return candidate;
    }
  }
  return DEFAULT_ROSTER_PATH;
}

/**
 * Resolves the portable file paths of requested roster entry IDs from roster.json.
 * Paths only; never reads the referenced markdown files.
 */
export function resolveRosterEntryPaths(
  requestedIds: string[],
  options?: { rosterPath?: string; env?: NodeJS.ProcessEnv },
): string[] {
  const cleanIds = requestedIds.map((id) => id.trim()).filter(Boolean);
  if (cleanIds.length === 0) return [];
  const env = options?.env ?? process.env;
  const rosterFilePath = resolveRosterPath(options);
  if (!fs.existsSync(rosterFilePath)) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(rosterFilePath, "utf8"));
  } catch {
    return [];
  }

  const list: RosterEntry[] = Array.isArray(parsed)
    ? (parsed as RosterEntry[])
    : Array.isArray((parsed as { entries?: unknown })?.entries)
      ? (parsed as { entries: RosterEntry[] }).entries
      : Array.isArray((parsed as { roles?: unknown })?.roles)
        ? (parsed as { roles: RosterEntry[] }).roles
        : [];

  const resolved: string[] = [];
  for (const id of cleanIds) {
    const lower = id.toLowerCase();
    let rawPath: string | null = null;
    if (list.length > 0) {
      const hit = list.find(
        (item) =>
          item &&
          typeof item === "object" &&
          (String(item.id ?? "")
            .trim()
            .toLowerCase() === lower ||
            String(item.name ?? "")
              .trim()
              .toLowerCase() === lower),
      );
      if (hit && typeof hit.path === "string" && hit.path.trim()) {
        rawPath = hit.path.trim();
      }
    } else if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const matchKey = Object.keys(record).find(
        (k) => k.trim().toLowerCase() === lower,
      );
      const val = matchKey ? record[matchKey] : undefined;
      if (typeof val === "string" && val.trim()) {
        rawPath = val.trim();
      } else if (
        val &&
        typeof val === "object" &&
        typeof (val as { path?: unknown }).path === "string"
      ) {
        rawPath = (val as { path: string }).path.trim();
      }
    }
    if (rawPath) {
      resolved.push(toPortablePath(rawPath, env));
    }
  }
  return resolved;
}

/**
 * Builds the single role instruction line prepended to the lane's instructions:
 * - When a role header is present: one "read these first" line with the portable roster file paths (never file bodies).
 * - When no role line is present: one line telling the lane to open the roster, pick one lead role and at most two companions, and name them in the PR's first line.
 */
export function buildRoleInstructionLine(
  task?: Pick<ParsedInboxTask, "role" | "skills"> | null,
  options?: { rosterPath?: string; env?: NodeJS.ProcessEnv },
): string {
  const env = options?.env ?? process.env;
  const roleId = task?.role?.trim() || null;
  if (roleId) {
    const skillIds = (task?.skills ?? [])
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_ROLE_COMPANION_SKILLS);
    const requestedIds = [roleId, ...skillIds];
    const resolvedPaths = resolveRosterEntryPaths(requestedIds, options);
    const pathsToRead = resolvedPaths.length > 0 ? resolvedPaths : requestedIds;
    return `Role: read these first: ${pathsToRead.join(", ")}`;
  }

  const rawOverride =
    options?.rosterPath?.trim() ||
    readEnvValue(env, ROSTER_PATH_ENV)?.trim() ||
    readEnvValue(process.env, ROSTER_PATH_ENV)?.trim();
  const portableRoster = rawOverride
    ? toPortablePath(
        expandEnvPlaceholders(rawOverride, env) ?? rawOverride,
        env,
      )
    : ROSTER_PORTABLE_PATH;
  return `Role: open the roster at ${portableRoster}, pick one lead role and at most two companions for the task, and name them in the PR's first line.`;
}

/**
 * Extracts a lane-picked role ID from lane output if present, otherwise null.
 */
export function parseRoleFromLaneOutput(output: string): string | null {
  if (!output) return null;
  for (const rawLine of output.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (/^role:\s*(?:open the roster|read these first)\b/i.test(trimmed)) {
      continue;
    }
    const match = trimmed.match(
      /^(?:lead\s+)?role\s*:\s*([A-Za-z0-9._/-]+)(?:\s|$|,|\|)/i,
    );
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return null;
}

/**
 * Formats the role segment for the first line of each task log: `role: <role> (picked by: <ticket|lane>)`.
 */
export function formatRoleLogSegment(
  ticketRole: string | null | undefined,
  laneOutput?: string,
): string {
  const explicitRole = ticketRole?.trim() || null;
  if (explicitRole) {
    return `role: ${explicitRole} (picked by: ticket)`;
  }
  const fromLane = laneOutput ? parseRoleFromLaneOutput(laneOutput) : null;
  return `role: ${fromLane ?? "lane"} (picked by: lane)`;
}

/**
 * Builds the cookbook's common rules preamble prepended to every inbox task:
 * PR only, no user folder names, no secrets, proof pasted, Obsidian note, code map, fleet memory, and role instruction.
 */
export function buildCookbookCommonRulesPreamble(options?: {
  branchName?: string;
  baseBranch?: string;
  /** Portable (%USERPROFILE%) path of the repo's code map. */
  codemapPath?: string;
  task?: Pick<ParsedInboxTask, "role" | "skills"> | null;
  jobClass?: JevJobClass | null;
  rosterPath?: string;
  env?: NodeJS.ProcessEnv;
}): string {
  const branchName = options?.branchName ?? "ai/inbox/<id>";
  const prBase = (options?.baseBranch ?? DEFAULT_BASE_BRANCH).replace(
    /^origin\//,
    "",
  );
  const codemapPath = options?.codemapPath ?? CODEMAP_BRIEF_PATH_TEMPLATE;
  const roleLine = buildRoleInstructionLine(options?.task, {
    rosterPath: options?.rosterPath,
    env: options?.env,
  });
  const secondLine =
    options?.jobClass === "review"
      ? "Review only: only read the pull request and leave one comment with gh pr comment; never push, never merge, never approve, never use --no-verify or --force, never rewrite history."
      : `PR only: work on branch ${branchName} and open a pull request with gh against base ${prBase}; never push to main or master, never merge, never use --no-verify or --force, never rewrite history.`;
  return [
    "Use your highest reasoning level. Read docs/standards/AGENT-STANDARD.md before anything else.",
    secondLine,
    "No user folder names: never type a Windows user folder name in any file; write %USERPROFILE% and %LOCALAPPDATA%.",
    "No secrets: this repo is public; no secrets, never print an environment value, and follow docs/house/ADDRESS-DOCTRINE.md for 192.168.0.40 and 192.168.0.15 reach addresses.",
    "Proof pasted: a passing exit code is not proof; paste real command output in the PR description.",
    "Obsidian note: finish with a caveman Obsidian note under %USERPROFILE%\\Obsidian\\Alienware\\ with DID, BROKE, NEXT, BLOCKED, FILES, and paste its path.",
    `Code map: read the code map at ${codemapPath} first, then the task.`,
    "Fleet memory: if the ai-memory tool is available, search it for the task's subject before you start. At the end store at most three lasting facts: what changed, where, what broke. Never a secret, never an env value, never anything from a vault file.",
    roleLine,
  ].join("\n");
}

export function prependCookbookRulesToTask(
  task: ParsedInboxTask,
  options?: {
    branchName?: string;
    baseBranch?: string;
    codemapPath?: string;
    jobClass?: JevJobClass | null;
    rosterPath?: string;
    env?: NodeJS.ProcessEnv;
  },
): string {
  const preamble = buildCookbookCommonRulesPreamble({ ...options, task });
  const repoRule = task.repo.toLowerCase() === "antigravity-sandbox"
    ? "\nCommit messages must never include a hostname, drive letter, port, network address or count of keys."
    : "";
  return `${preamble}${repoRule}\n\n# ${task.title}\n\n${task.taskText}`;
}

/**
 * Extracts a concise test summary from a lane's log output.
 */
export function extractTestSummaryFromLog(logText: string): string {
  if (!logText || !logText.trim()) {
    return "No test summary found in lane log.";
  }

  const lines = logText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const summaryLines = lines.filter((line) =>
    /^(?:ℹ\s*(?:tests|suites|pass|fail|duration_ms)\b|tests?\s+\d+|pass(?:ed)?\s*[:=]?\s*\d+|fail(?:ed)?\s*[:=]?\s*\d+|\d+\s+passing|\d+\/\d+\s+passed|Test Files\b|Tests\b)/i.test(
      line,
    ),
  );

  if (summaryLines.length > 0) {
    return summaryLines.join(" | ");
  }

  return "No test summary found in lane log.";
}

/**
 * Formats the PR comment whose first line is `Router report: <lane> on Alienware`
 * with the lane, the job class, the reason, the decision hash, and the test summary.
 */
export function formatRouterPrComment(params: {
  lane: string;
  node?: string;
  jobClass: JevJobClass;
  reason: string;
  decisionHash: string;
  testSummary: string;
  extraSecretsToRedact?: string[];
}): string {
  const node = params.node || "Alienware";
  const lines = [
    `Router report: ${params.lane} on ${node}`,
    `Lane: ${params.lane}`,
    `Job class: ${params.jobClass}`,
    `Reason: ${params.reason}`,
    `Decision hash: ${params.decisionHash}`,
    `Test summary: ${params.testSummary}`,
  ];
  return sanitizeDecisionLogText(lines.join("\n"), params.extraSecretsToRedact);
}

function listMarkdownTaskFilesSortedOldestFirst(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs
    .readdirSync(dirPath)
    .filter((name) => name.toLowerCase().endsWith(".md"));

  const withStats = entries.map((name) => {
    const full = path.join(dirPath, name);
    const stat = fs.statSync(full);
    return {
      name,
      mtimeMs: stat.mtimeMs,
      birthtimeMs: stat.birthtimeMs,
    };
  });

  withStats.sort((a, b) => {
    if (a.mtimeMs !== b.mtimeMs) return a.mtimeMs - b.mtimeMs;
    if (a.birthtimeMs !== b.birthtimeMs) return a.birthtimeMs - b.birthtimeMs;
    return a.name.localeCompare(b.name);
  });

  return withStats.map((item) => item.name);
}

/**
 * Headless inbox runner for the Alienware node.
 */
export class InboxRunner {
  public static readonly STOPPED_POLL_INTERVAL_MS = 60_000;

  private readonly inboxDir: string;
  private readonly ghConfigDir: string;
  private readonly worktreeParentDir: string;
  private readonly repoRoot: string;
  private readonly repoMap: RepoMap;
  private readonly env: NodeJS.ProcessEnv;
  /** The environment every lane and every runner git/gh call gets: GH_CONFIG_DIR set to the runner folder, GitHub token variables removed, no .env loaded. */
  private readonly laneEnv: NodeJS.ProcessEnv;
  private readonly configPath: string;
  private readonly explicitBaseBranch?: string;
  private readonly lanesPath: string;
  private readonly rankingsDir: string;
  private readonly decisionsLogPath: string;
  private readonly runnerRestartLogPath: string;
  private readonly stoppedPollIntervalMs: number;
  private readonly router: JevRouter;
  private readonly adapter: DispatchAdapter;
  private readonly codexCliAdapter: CodexCliDispatchAdapter;
  private readonly geminiCliAdapter: GeminiCliDispatchAdapter;
  private readonly lastResortAdapter: OmnirouteClaudeCodeAdapter;
  private readonly customAdapters: Partial<Record<string, DispatchAdapter>>;
  /** True only when the caller handed in its own single adapter, which then covers every lane including last-resort. */
  private readonly adapterWasInjected: boolean;
  private readonly maxWorkers: number;
  private readonly lanesNowPath: string;
  private readonly commandRunner: CommandRunner;
  private readonly now: () => Date;
  private readonly extraSecretsToRedact: string[];
  private readonly customHasAgyChildProcess?: () => Promise<boolean> | boolean;
  private readonly customPandaRoute?: InboxRunnerOptions["pandaRoute"];
  private readonly pandaFetch: typeof fetch;
  private readonly pandaUrl: string;
  private readonly pandaPoolPath?: string;
  private readonly pandaPool?: Record<string, string>;
  private readonly pandaTimeoutMs: number;
  private readonly codemapDir: string;
  private readonly codemapVaultDir: string;
  private readonly codemapScriptPath: string;
  private readonly codemapTimeoutMs: number;
  private readonly rosterPath?: string;
  /** Queues due routines from the kitchen folder's orders\routines (see routines.ts). */
  private readonly routineScheduler: RoutineScheduler;
  private readonly topicEngine: TopicEngine;

  private claimChain: Promise<void> = Promise.resolve();
  private startupGhChecked = false;
  private readonly activeTaskFiles = new Set<string>();
  private readonly activeRepos = new Set<string>();
  private readonly activeHarnesses = new Set<string>();
  private readonly harnessNowEntries = new Map<string, HarnessNowEntry>();
  private readonly livenessRequeuedTaskIds = new Set<string>();
  private consecutiveFailures = 0;
  private stoppedUntilFailedCleared = false;
  private stoppedCheckTimer: NodeJS.Timeout | null = null;

  constructor(options?: InboxRunnerOptions) {
    this.inboxDir = options?.inboxDir ?? DEFAULT_INBOX_DIR;
    this.worktreeParentDir =
      options?.worktreeParentDir ?? DEFAULT_WORKTREE_PARENT_DIR;
    this.repoRoot = options?.repoRoot ?? DEFAULT_REPO_ROOT;
    this.env = options?.env ?? process.env;
    this.ghConfigDir =
      options?.ghConfigDir ?? resolveRunnerGhConfigDir(this.env);
    // GH_TOKEN, GITHUB_TOKEN and GH_ENTERPRISE_TOKEN are removed from everything handed to a lane,
    // and GH_CONFIG_DIR is set to %USERPROFILE%\antigravity\.fable-kitchen\gh-runner so no other lane can switch it.
    this.laneEnv = scrubLaneEnv(this.env, this.ghConfigDir);
    // Fail fast at startup (before any task file moves) if the repo map cannot be loaded
    this.repoMap = loadRepoMap(options?.reposPath ?? DEFAULT_REPOS_PATH);
    this.configPath = options?.configPath ?? DEFAULT_INBOX_CONFIG_PATH;
    this.explicitBaseBranch = options?.baseBranch;
    this.lanesPath = options?.lanesPath ?? DEFAULT_LANES_PATH;
    this.rankingsDir = options?.rankingsDir ?? DEFAULT_RANKINGS_DIR;
    this.decisionsLogPath =
      options?.decisionsLogPath ?? DEFAULT_DECISIONS_LOG_PATH;
    this.runnerRestartLogPath =
      options?.runnerRestartLogPath ??
      path.join(path.dirname(this.inboxDir), "runner-restart.log");
    this.stoppedPollIntervalMs =
      options?.stoppedPollIntervalMs ?? InboxRunner.STOPPED_POLL_INTERVAL_MS;
    this.router =
      options?.router ??
      new JevRouter({
        lanesPath: this.lanesPath,
        rankingsDir: this.rankingsDir,
        decisionsLogPath: this.decisionsLogPath,
        lanesStatePath: path.join(
          path.dirname(this.inboxDir),
          "lanes-state.json",
        ),
      });
    this.commandRunner = options?.commandRunner ?? defaultCommandRunner;
    this.now = options?.now ?? (() => new Date());
    this.extraSecretsToRedact = options?.extraSecretsToRedact ?? [];
    this.customHasAgyChildProcess = options?.hasAgyChildProcess;
    this.customPandaRoute = options?.pandaRoute;
    const hasExplicitPandaConfig = Boolean(
      options?.pandaRoute ||
      options?.pandaFetch ||
      options?.pandaUrl ||
      options?.pandaPoolPath ||
      options?.pandaPool ||
      options?.pandaTimeoutMs !== undefined,
    );
    const isMockRunnerTest =
      Boolean(
        options?.adapter || options?.adapters || options?.commandRunner,
      ) && !hasExplicitPandaConfig;
    this.pandaFetch =
      options?.pandaFetch ??
      (isMockRunnerTest
        ? ((async () => {
            throw new Error("Panda /route disabled in mock runner test");
          }) as unknown as typeof fetch)
        : globalThis.fetch);
    this.pandaUrl = options?.pandaUrl ?? DEFAULT_PANDA_ROUTE_URL;
    this.pandaPoolPath = options?.pandaPoolPath;
    this.pandaPool = options?.pandaPool;
    this.pandaTimeoutMs = options?.pandaTimeoutMs ?? DEFAULT_PANDA_TIMEOUT_MS;
    this.codemapDir =
      options?.codemapDir ?? path.join(path.dirname(this.inboxDir), "codemap");
    this.codemapVaultDir =
      options?.codemapVaultDir ?? DEFAULT_CODEMAP_VAULT_DIR;
    this.codemapScriptPath =
      options?.codemapScriptPath ?? DEFAULT_CODEMAP_SCRIPT_PATH;
    this.codemapTimeoutMs =
      options?.codemapTimeoutMs ?? CODEMAP_BUILD_TIMEOUT_MS;
    this.rosterPath = options?.rosterPath;
    this.adapterWasInjected = Boolean(options?.adapter);
    this.customAdapters = options?.adapters ?? {};
    const envWorkers = Number.parseInt(
      String(readEnvValue(this.env, INBOX_RUNNER_WORKERS_ENV) ?? "").trim(),
      10,
    );
    const configuredWorkers =
      options?.maxWorkers ??
      options?.workers ??
      (Number.isFinite(envWorkers) && envWorkers > 0
        ? envWorkers
        : DEFAULT_INBOX_WORKERS);
    this.maxWorkers = Math.max(1, Math.floor(configuredWorkers));
    const kitchenDir = path.dirname(this.inboxDir);
    this.lanesNowPath = options?.lanesNowPath ?? lanesNowPath(kitchenDir);
    this.initHarnessNowEntries();
    // Routines: the kitchen folder is the inbox's parent, so a test inbox in a temp folder never reaches the real kitchen.
    this.topicEngine = new TopicEngine(kitchenDir, options?.fleetMapPath ?? DEFAULT_FLEET_MAP_PATH);
    this.routineScheduler = new RoutineScheduler({
      filterFor: file => this.topicEngine.filterFor(file),
      kitchenDir,
      queuedDir: path.join(this.inboxDir, "queued"),
      runningDir: path.join(this.inboxDir, "running"),
      now: this.now,
      isRunning: () =>
        this.activeTaskFiles.size > 0 ||
        this.activeRepos.size > 0 ||
        this.activeHarnesses.size > 0,
      log: (line) => {
        this.logSafetyDecision(line, "routine-scheduler");
      },
    });
    this.codexCliAdapter = new CodexCliDispatchAdapter({
      kitchenDir,
      ghConfigDir: this.ghConfigDir,
      runner: this.commandRunner,
      now: this.now,
    });
    this.geminiCliAdapter = new GeminiCliDispatchAdapter({
      kitchenDir,
      ghConfigDir: this.ghConfigDir,
      runner: this.commandRunner,
      now: this.now,
    });
    this.lastResortAdapter = new OmnirouteClaudeCodeAdapter({
      commandRunner: this.commandRunner,
      fleetMapPath: options?.fleetMapPath ?? DEFAULT_FLEET_MAP_PATH,
      kitchenDir,
      env: options?.env,
    });
    this.adapter =
      options?.adapter ??
      new AgyDispatchAdapter({
        kitchenDir,
        ghConfigDir: this.ghConfigDir,
        runner: this.commandRunner,
        lanesPath: this.lanesPath,
        now: this.now,
      });

    // If failed/ already holds 3 or more failed task files on startup, start in stopped state
    const failedDir = path.join(this.inboxDir, "failed");
    if (!isOneDrivePath(this.inboxDir) && fs.existsSync(failedDir)) {
      const existingFailed =
        listMarkdownTaskFilesSortedOldestFirst(failedDir).length;
      if (existingFailed >= MAX_CONSECUTIVE_FAILURES) {
        this.consecutiveFailures = existingFailed;
        this.enterStoppedState(failedDir);
      }
    }
  }

  public getRouter(): JevRouter {
    return this.router;
  }

  public getMaxWorkers(): number {
    return this.maxWorkers;
  }

  public getLanesNowPath(): string {
    return this.lanesNowPath;
  }

  private initHarnessNowEntries(): void {
    let existing: Record<string, HarnessNowEntry> = {};
    try {
      if (fs.existsSync(this.lanesNowPath)) {
        const parsed = JSON.parse(
          fs.readFileSync(this.lanesNowPath, "utf8"),
        ) as {
          harnesses?: Record<string, HarnessNowEntry>;
        };
        if (parsed?.harnesses && typeof parsed.harnesses === "object") {
          existing = parsed.harnesses;
        }
      }
    } catch {
      existing = {};
    }
    for (const h of WHEEL_HARNESSES) {
      const prev = existing[h];
      this.harnessNowEntries.set(h, {
        harness: h,
        status: "idle",
        running: null,
        taskId: null,
        fileName: null,
        title: null,
        repo: null,
        lane: null,
        jobClass: null,
        since: null,
        lastResult: prev?.lastResult ?? null,
      });
    }
  }

  private writeLanesNow(): void {
    if (isOneDrivePath(this.inboxDir)) return;
    try {
      const harnessesObj: Record<string, HarnessNowEntry> = {};
      for (const h of WHEEL_HARNESSES) {
        const entry = this.harnessNowEntries.get(h) ?? {
          harness: h,
          status: "idle" as const,
          running: null,
          taskId: null,
          fileName: null,
          title: null,
          repo: null,
          lane: null,
          jobClass: null,
          since: null,
          lastResult: null,
        };
        harnessesObj[h] = entry;
      }
      for (const [h, entry] of this.harnessNowEntries.entries()) {
        if (!harnessesObj[h]) {
          harnessesObj[h] = entry;
        }
      }
      const payload: LanesNowState = {
        updatedAt: this.now().toISOString(),
        maxWorkers: this.maxWorkers,
        activeWorkers: this.activeTaskFiles.size,
        harnesses: harnessesObj,
        ...harnessesObj,
      };
      const serialized = sanitizeDecisionLogText(
        `${JSON.stringify(payload, null, 2)}\n`,
        this.extraSecretsToRedact,
      );
      fs.mkdirSync(path.dirname(this.lanesNowPath), { recursive: true });
      fs.writeFileSync(this.lanesNowPath, serialized, "utf8");
    } catch {
      // Best-effort dashboard/judge tracking file; never stops the runner.
    }
  }

  private markHarnessRunning(harness: string, info: HarnessRunningNow): void {
    const prev = this.harnessNowEntries.get(harness);
    this.harnessNowEntries.set(harness, {
      harness,
      status: "running",
      running: info,
      taskId: info.taskId,
      fileName: info.fileName,
      title: info.title,
      repo: info.repo,
      lane: info.lane,
      jobClass: info.jobClass,
      since: info.since,
      lastResult: prev?.lastResult ?? null,
    });
    this.writeLanesNow();
  }

  private markHarnessIdle(
    harness: string,
    lastResult?: HarnessLastResult | null,
  ): void {
    const prev = this.harnessNowEntries.get(harness);
    this.harnessNowEntries.set(harness, {
      harness,
      status: "idle",
      running: null,
      taskId: null,
      fileName: null,
      title: null,
      repo: null,
      lane: null,
      jobClass: null,
      since: null,
      lastResult:
        lastResult !== undefined ? lastResult : (prev?.lastResult ?? null),
    });
    this.writeLanesNow();
  }

  private async withClaimLock<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.claimChain;
    this.claimChain = prev.then(
      () => next,
      () => next,
    );
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  /**
   * Resolves the dispatch adapter for a lane and harness:
   * - Custom per-lane or per-harness adapters win first.
   * - Single injected adapter covers all lanes in single-adapter unit tests.
   * - Otherwise dispatches codex-cli, gemini-cli, omniroute-claude-code (last-resort), or agy.
   */
  private adapterFor(lane: string, harness?: string): DispatchAdapter {
    const resolvedHarness =
      harness ?? resolveLaneHarness(loadLaneTable(this.lanesPath), lane);
    if (this.customAdapters[lane]) {
      return this.customAdapters[lane]!;
    }
    if (this.customAdapters[resolvedHarness]) {
      return this.customAdapters[resolvedHarness]!;
    }
    if (this.adapterWasInjected) {
      return this.adapter;
    }
    if (resolvedHarness === "codex-cli" || lane === "codex") {
      return this.codexCliAdapter;
    }
    if (resolvedHarness === "gemini-cli" || lane === "gemini-cli") {
      return this.geminiCliAdapter;
    }
    if (
      (resolvedHarness === "omniroute-claude-code" || lane === "last-resort") &&
      resolveLastResortEnabled(this.env)
    ) {
      return this.lastResortAdapter;
    }
    return this.adapter;
  }

  public getGhConfigDir(): string {
    return this.ghConfigDir;
  }

  public getConsecutiveFailures(): number {
    return this.consecutiveFailures;
  }

  public isStopped(): boolean {
    return this.stoppedUntilFailedCleared;
  }

  public getRunnerRestartLogPath(): string {
    return this.runnerRestartLogPath;
  }

  /**
   * Checks failed\ while stopped and resumes on its own once fewer than 3 task files remain.
   */
  public checkFailedFolderAndResume(): boolean {
    if (!this.stoppedUntilFailedCleared) {
      return true;
    }
    const failedDir = path.join(this.inboxDir, "failed");
    const failedCount = fs.existsSync(failedDir)
      ? listMarkdownTaskFilesSortedOldestFirst(failedDir).length
      : 0;
    if (failedCount < MAX_CONSECUTIVE_FAILURES) {
      this.consecutiveFailures = 0;
      this.stoppedUntilFailedCleared = false;
      this.stopFailedClearTimer();
      return true;
    }
    return false;
  }

  private startFailedClearTimer(): void {
    if (this.stoppedCheckTimer) return;
    this.stoppedCheckTimer = setInterval(() => {
      this.checkFailedFolderAndResume();
    }, this.stoppedPollIntervalMs);
    this.stoppedCheckTimer.unref?.();
  }

  private stopFailedClearTimer(): void {
    if (this.stoppedCheckTimer) {
      clearInterval(this.stoppedCheckTimer);
      this.stoppedCheckTimer = null;
    }
  }

  /**
   * Enters the stopped-until-failed-cleared state and writes one explanatory line to
   * ops/router/decisions.log and one line to runner-restart.log.
   */
  private enterStoppedState(failedDir: string): void {
    if (this.stoppedUntilFailedCleared) return;
    this.stoppedUntilFailedCleared = true;
    const failedFiles = listMarkdownTaskFilesSortedOldestFirst(failedDir);
    const fileList = failedFiles.length > 0 ? failedFiles.join(", ") : "none";
    const msg = `Inbox runner stopped: ${failedFiles.length} failures in failed\\ (${fileList}). Move them to failed-cleared\\ to resume.`;
    const rec = this.logSafetyDecision(msg, "stopped-three-failures");

    try {
      const restartLogDir = path.dirname(this.runnerRestartLogPath);
      if (!fs.existsSync(restartLogDir)) {
        fs.mkdirSync(restartLogDir, { recursive: true });
      }
      const iso = this.now().toISOString();
      const restartLogLine = `${iso} ${rec.reason}\n`;
      fs.appendFileSync(this.runnerRestartLogPath, restartLogLine, "utf8");
    } catch {
      // Best-effort writing to runner-restart.log
    }
    this.startFailedClearTimer();
  }

  /** Runs a git or gh command with the scrubbed environment (dedicated GH_CONFIG_DIR, no GitHub token variables). */
  private runCommand(req: CommandExecRequest): Promise<CommandExecResult> {
    return this.commandRunner({ ...req, env: this.laneEnv });
  }

  /**
   * Makes sure the repo's code map is current before a lane starts.
   * Missing or older than the worktree's base commit: rebuild it with build-codemap.mjs from the fresh worktree,
   * write it under the kitchen codemap folder and copy it to the vault codemap folder.
   * Never throws: a failed or slow build returns `skipped` with a short reason and the task goes on.
   */
  public async ensureCodemap(
    repoName: string,
    worktreePath: string,
  ): Promise<CodemapStatus> {
    const mapPath = path.join(this.codemapDir, `${repoName}.md`);
    const vaultPath = path.join(this.codemapVaultDir, `${repoName}.md`);
    const skipped = (reason: string): CodemapStatus => ({
      state: "skipped",
      reason,
      mapPath,
    });
    const copyToVault = (): string | null => {
      try {
        fs.mkdirSync(this.codemapVaultDir, { recursive: true });
        fs.copyFileSync(mapPath, vaultPath);
        return null;
      } catch {
        return "vault copy failed";
      }
    };

    try {
      if (!fs.existsSync(worktreePath)) {
        return skipped("worktree missing");
      }

      // Base commit time of the fresh worktree (HEAD is the base it was made from).
      let baseCommitMs: number | null = null;
      try {
        const logRes = await this.runCommand({
          command: "git",
          args: ["log", "-1", "--format=%ct", "HEAD"],
          cwd: worktreePath,
        });
        const seconds = Number.parseInt(String(logRes.stdout ?? "").trim(), 10);
        if (logRes.exitCode === 0 && Number.isFinite(seconds) && seconds > 0) {
          baseCommitMs = seconds * 1000;
        }
      } catch {
        baseCommitMs = null;
      }

      if (fs.existsSync(mapPath) && baseCommitMs !== null) {
        const mapMtimeMs = fs.statSync(mapPath).mtimeMs;
        if (mapMtimeMs >= baseCommitMs) {
          if (!fs.existsSync(vaultPath)) {
            copyToVault();
          }
          return { state: "fresh", reason: null, mapPath };
        }
      }

      if (!fs.existsSync(this.codemapScriptPath)) {
        return skipped("build script missing");
      }

      fs.mkdirSync(this.codemapDir, { recursive: true });
      const tmpPath = `${mapPath}.tmp`;
      try {
        fs.rmSync(tmpPath, { force: true });
      } catch {
        // best effort
      }

      let timer: NodeJS.Timeout | null = null;
      const timeoutSeconds = Math.round(this.codemapTimeoutMs / 1000);
      const timedOut = new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), this.codemapTimeoutMs);
        timer.unref?.();
      });
      const buildRun = this.runCommand({
        command: process.execPath,
        args: [
          this.codemapScriptPath,
          worktreePath,
          repoName,
          "--out",
          tmpPath,
        ],
        cwd: worktreePath,
        timeoutMs: this.codemapTimeoutMs,
      }).catch((err: unknown) => ({
        exitCode: 1,
        stdout: "",
        stderr: String((err as Error)?.message ?? err),
      }));
      const raced = await Promise.race([buildRun, timedOut]);
      if (timer) clearTimeout(timer);

      if (raced === "timeout") {
        return skipped(`build took over ${timeoutSeconds}s`);
      }
      if (raced.exitCode !== 0) {
        try {
          fs.rmSync(tmpPath, { force: true });
        } catch {
          // best effort
        }
        return skipped(`build failed, exit ${raced.exitCode}`);
      }
      if (!fs.existsSync(tmpPath) || fs.statSync(tmpPath).size === 0) {
        return skipped("build wrote no map");
      }
      fs.renameSync(tmpPath, mapPath);
      const copyNote = copyToVault();
      return { state: "rebuilt", reason: copyNote, mapPath };
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      return skipped(code ? `build error ${code}` : "build error");
    }
  }

  /**
   * Checks whether an agy child process is currently alive under the runner process.
   */
  public async hasLiveAgyChildProcess(): Promise<boolean> {
    if (this.customHasAgyChildProcess) {
      return Boolean(await this.customHasAgyChildProcess());
    }
    if (process.platform === "win32") {
      const res = await this.runCommand({
        command: "powershell.exe",
        args: [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `$p = ${process.pid}; Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $p -and $_.Name -match '^agy(\\.exe)?$' } | Select-Object -ExpandProperty Name`,
        ],
        cwd: this.repoRoot,
      });
      return res.exitCode === 0 && /\bagy(?:\.exe)?\b/i.test(res.stdout);
    }
    const res = await this.runCommand({
      command: "ps",
      args: ["-o", "comm=", "--ppid", String(process.pid)],
      cwd: this.repoRoot,
    });
    return res.exitCode === 0 && /\bagy(?:\.exe)?\b/i.test(res.stdout);
  }

  /**
   * Reads the signed-in GitHub login in the runner's dedicated GH_CONFIG_DIR with `gh api user`
   * and compares it to the expected owner from ops/router/repos.json.
   * Returns null when they match, otherwise the refusal to log and return.
   */
  private async checkGhOwner(): Promise<{
    status: "refused-gh-auth" | "refused-gh-owner";
    reason: string;
  } | null> {
    const expected = this.repoMap.expectedOwner;
    const portableFolder = toPortablePath(this.ghConfigDir, this.env);
    const res = await this.runCommand({
      command: "gh",
      args: ["api", "user", "--jq", ".login"],
      cwd: this.repoRoot,
    });
    const login = res.stdout.trim();
    if (res.exitCode !== 0 || !login) {
      return {
        status: "refused-gh-auth",
        reason: `runner gh config empty: run gh auth login with GH_CONFIG_DIR set to ${portableFolder}`,
      };
    }
    if (login.toLowerCase() !== expected.toLowerCase()) {
      return {
        status: "refused-gh-owner",
        reason: `Inbox runner refused to run: gh is signed in as ${login} in ${portableFolder} but ops/router/repos.json expects ${expected}; run gh auth switch to ${expected} and the task will start on the next tick.`,
      };
    }
    return null;
  }

  /** True when branchName exists on origin in the given repo root. */
  private async isBranchPushed(
    repoRoot: string,
    branchName: string,
  ): Promise<boolean> {
    const res = await this.runCommand({
      command: "git",
      args: ["ls-remote", "--heads", "origin", `refs/heads/${branchName}`],
      cwd: repoRoot,
    });
    return res.exitCode === 0 && res.stdout.trim().length > 0;
  }

  /**
   * After a lane pushed its branch, makes sure a PR exists: returns the PR the lane opened, an already open
   * PR for the branch, or opens one itself with gh (title and body from the lane's report). A lane's own gh
   * trouble therefore never marks finished work as failed. Returns the failure line when it cannot.
   */
  private async ensurePullRequest(params: {
    repoRoot: string;
    branchName: string;
    baseBranch: string;
    taskTitle: string;
    laneOutput: string;
    laneName: string;
  }): Promise<{ prUrl: string | null; note: string | null }> {
    if (!(await this.isBranchPushed(params.repoRoot, params.branchName))) {
      return { prUrl: null, note: null };
    }
    const existing = await this.runCommand({
      command: "gh",
      args: ["pr", "view", params.branchName, "--json", "url", "--jq", ".url"],
      cwd: params.repoRoot,
    });
    const existingUrl =
      existing.exitCode === 0 ? parsePrUrlFromOutput(existing.stdout) : null;
    if (existingUrl) {
      return {
        prUrl: existingUrl,
        note: "PR already open for the pushed branch",
      };
    }

    const report = sanitizeDecisionLogText(
      params.laneOutput,
      this.extraSecretsToRedact,
    );
    const titleLine = report
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => /^(?:PR title|Title)\s*:\s*\S/i.test(line));
    const title = (
      titleLine ? titleLine.replace(/^[^:]+:\s*/, "") : params.taskTitle
    ).slice(0, 200);
    const reportTail =
      report.length > 20_000 ? `...${report.slice(-20_000)}` : report;
    const body = [
      `Opened by the inbox runner because lane ${params.laneName} pushed ${params.branchName} but did not open a pull request.`,
      "",
      "Lane report:",
      "",
      reportTail.trim() || "(the lane printed no report)",
    ].join("\n");

    const created = await this.runCommand({
      command: "gh",
      args: [
        "pr",
        "create",
        "--base",
        params.baseBranch.replace(/^origin\//, ""),
        "--head",
        params.branchName,
        "--title",
        title,
        "--body",
        body,
      ],
      cwd: params.repoRoot,
    });
    const createdUrl =
      created.exitCode === 0 ? parsePrUrlFromOutput(created.stdout) : null;
    if (createdUrl) {
      return { prUrl: createdUrl, note: "runner opened the PR with gh" };
    }
    const detail = sanitizeDecisionLogText(
      (
        created.stderr ||
        created.stdout ||
        `gh exited with code ${created.exitCode}`
      )
        .trim()
        .split(/\r?\n/)[0],
      this.extraSecretsToRedact,
    );
    return {
      prUrl: null,
      note: `runner could not open the PR with gh: ${detail}`,
    };
  }

  private logSafetyDecision(
    reason: string,
    taskTextForHash: string,
  ): DecisionRecord {
    const now = this.now();
    const taskHash = hashTaskDescription(taskTextForHash);
    const sanitizedReason = sanitizeDecisionLogText(
      reason,
      this.extraSecretsToRedact,
    );
    const record: DecisionRecord = {
      timestamp: now.toISOString(),
      task_hash: taskHash,
      taskHash,
      job_class: "route",
      jobClass: "route",
      lane: "gemini-4-hydrogen-low",
      node: "Alienware",
      harness: "agy",
      headless: true,
      post_gate: null,
      reason: sanitizedReason,
      ranking_date: "safety-gate",
      rankingDateUsed: "safety-gate",
      ranking_status: "fresh ranking",
      stale_ranking: false,
      quota_fallback: false,
      cold_lanes: this.router.getActiveColdLanes(now),
      coldLaneState: this.router.getActiveColdLanes(now),
    };
    appendDecisionRecord(
      record,
      this.decisionsLogPath,
      this.extraSecretsToRedact,
    );
    return record;
  }

  /**
   * Moves a task that was refused before any run (unknown repo, missing repo root) from running/ to failed/
   * with a log beside it, records the safety decision, and counts it toward the three-failure stop.
   */
  private refuseTaskBeforeRun(params: {
    status:
      | "refused-malformed-header"
      | "refused-unknown-repo"
      | "refused-repo-root-missing";
    reason: string;
    parsed: ParsedInboxTask;
    oldestFileName: string;
    runningFilePath: string;
    failedDir: string;
    repoName: string;
    repoRoot: string | null;
    transitions: string[];
  }): InboxTickResult {
    const refusalRecord = this.logSafetyDecision(
      params.reason,
      params.parsed.rawContent,
    );
    const failedTaskPath = path.join(params.failedDir, params.oldestFileName);
    const failedLogPath = path.join(
      params.failedDir,
      `${params.parsed.id}.log`,
    );
    fs.renameSync(params.runningFilePath, failedTaskPath);
    fs.writeFileSync(failedLogPath, `${refusalRecord.reason}\n`, "utf8");
    params.transitions.push("running -> failed");
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      this.enterStoppedState(params.failedDir);
    }
    return {
      status: params.status,
      taskId: params.parsed.id,
      fileName: params.oldestFileName,
      repo: sanitizeDecisionLogText(params.repoName, this.extraSecretsToRedact),
      repoRoot: params.repoRoot,
      lane: null,
      jobClass: null,
      decisionHash: refusalRecord.task_hash,
      reason: refusalRecord.reason,
      prUrl: null,
      prCommentBody: null,
      requeued: false,
      requeueCount: 0,
      quotaFallbackTriggered: false,
      forcedLaneRequested: params.parsed.forcedLane,
      forcedLaneHonoured: false,
      worktreePath: null,
      branchName: null,
      baseBranch: null,
      worktreeRemoved: false,
      taskFinalPath: failedTaskPath,
      logFinalPath: failedLogPath,
      transitions: params.transitions,
      attempts: [],
    };
  }

  private officialWebLane(
    table: LaneTable,
    jobClass: JevJobClass,
    preferred?: string | null,
    ownHarness?: string,
  ): string | null {
    const row = table.lanes[jobClass];
    const candidates = [
      preferred,
      row?.lane,
      ...(row?.ladder ?? []),
      row?.fallback,
      ...Object.keys(table.laneSettings ?? {}),
    ];
    return (
      candidates.find((lane): lane is string =>
        Boolean(
          lane &&
          table.laneSettings?.[lane]?.officialWeb === true &&
          !this.router.isLaneCold(lane, this.now()) &&
          (!this.activeHarnesses.has(resolveLaneHarness(table, lane)) ||
            resolveLaneHarness(table, lane) === ownHarness),
        ),
      ) ?? null
    );
  }

  private routeTaskWithOptionalForcedLane(parsed: ParsedInboxTask): {
    decision: DecisionRecord;
    forcedLaneHonoured: boolean;
    headerModelHonoured: boolean;
    headerModelClampedByFloor?: boolean;
  } {
    const now = this.now();
    const table = loadLaneTable(this.lanesPath);
    const forcedLane = parsed.forcedLane?.trim() || null;
    const requestedModel = parsed.forcedModel?.trim() || null;
    const requestedLane =
      forcedLane && isExecutorJobClass(forcedLane.toLowerCase())
        ? forcedLane
        : requestedModel || forcedLane || null;

    if (requestedLane) {
      const lowerLane = requestedLane.toLowerCase();

      // 1. Explicit executor lane class name (engine, mechanical, code-bulk, code-hard, design-visual, research)
      if (isExecutorJobClass(lowerLane)) {
        const executorClass = lowerLane as ExecutorJobClass;
        let decision = this.router.route(parsed.taskText, {
          now,
          title: parsed.title,
          lane: executorClass,
          lanesPath: this.lanesPath,
          rankingsDir: this.rankingsDir,
          decisionsLogPath: this.decisionsLogPath,
          extraSecretsToRedact: this.extraSecretsToRedact,
        });
        let headerModelHonoured = false;
        let headerModelClampedByFloor = false;
        if (
          requestedModel &&
          !isExecutorJobClass(requestedModel.toLowerCase()) &&
          isKnownLaneInTable(table, requestedModel) &&
          !this.router.isLaneCold(requestedModel, now)
        ) {
          if (
            executorClass === "engine" &&
            !isEngineFloorModel(requestedModel)
          ) {
            const warmFloor = this.resolveWarmEngineFloorModel(
              decision.lane,
              now,
            );
            if (warmFloor) {
              decision = { ...decision, lane: warmFloor };
              headerModelClampedByFloor = true;
            }
          } else {
            decision = { ...decision, lane: requestedModel };
            headerModelHonoured = true;
          }
        }
        return {
          decision,
          forcedLaneHonoured: true,
          headerModelHonoured,
          headerModelClampedByFloor,
        };
      }

      // 2. Explicit model lane in lanes.json (only 'lane: fable' parks a task)
      const existsInTable = isKnownLaneInTable(table, requestedLane);
      const profile = profileTask(parsed.taskText, {
        title: parsed.title,
        lane: existsInTable ? requestedLane : null,
      });
      const isCold = existsInTable
        ? this.router.isLaneCold(requestedLane, now)
        : false;
      const forbiddenRouteToJudge =
        profile.jobClass === "route" &&
        (lowerLane === "fable" || lowerLane === "judge");

      if (existsInTable && !isCold && !forbiddenRouteToJudge) {
        const effectiveJobClass: JevJobClass =
          lowerLane === "fable" ? "judge" : profile.jobClass;
        const row = table.lanes[effectiveJobClass];
        const rankingEval = loadNewestWeeklyRanking(this.rankingsDir, now);
        const activeCold = this.router.getActiveColdLanes(now);
        const taskHash = hashTaskDescription(parsed.taskText);
        const rankingDateUsed = rankingEval.stale
          ? `${rankingEval.rankingDate} (stale ranking, default ladder)`
          : rankingEval.rankingDate;
        const reason = sanitizeDecisionLogText(
          `Forced lane ${requestedLane} exists in lanes.json and was honoured. ${profile.reason}`,
          this.extraSecretsToRedact,
        );

        const forcedHarness = resolveLaneHarness(table, requestedLane);
        const decision: DecisionRecord = {
          timestamp: now.toISOString(),
          task_hash: taskHash,
          taskHash,
          job_class: effectiveJobClass,
          jobClass: effectiveJobClass,
          lane: requestedLane,
          node: "Alienware",
          harness: forcedHarness,
          headless: forcedHarness !== JUDGE_HARNESS,
          post_gate: row.postGate,
          reason,
          ranking_date: rankingDateUsed,
          rankingDateUsed,
          ranking_status: rankingEval.statusNote,
          stale_ranking: rankingEval.stale,
          quota_fallback: false,
          cold_lanes: activeCold,
          coldLaneState: activeCold,
        };
        appendDecisionRecord(
          decision,
          this.decisionsLogPath,
          this.extraSecretsToRedact,
        );
        return {
          decision,
          forcedLaneHonoured: true,
          headerModelHonoured: true,
        };
      }

      // Forced lane does not exist in lanes.json (or is cold / forbidden): fall back to profiling
      const fallbackDecision = this.router.route(parsed.taskText, {
        now,
        title: parsed.title,
        lane: existsInTable && lowerLane !== "fable" ? requestedLane : null,
        lanesPath: this.lanesPath,
        rankingsDir: this.rankingsDir,
        decisionsLogPath: this.decisionsLogPath,
        extraSecretsToRedact: this.extraSecretsToRedact,
      });

      return {
        decision: fallbackDecision,
        forcedLaneHonoured: false,
        headerModelHonoured: false,
      };
    }

    const decision = this.router.route(parsed.taskText, {
      now,
      title: parsed.title,
      lanesPath: this.lanesPath,
      rankingsDir: this.rankingsDir,
      decisionsLogPath: this.decisionsLogPath,
      extraSecretsToRedact: this.extraSecretsToRedact,
    });
    return { decision, forcedLaneHonoured: false, headerModelHonoured: false };
  }

  /**
   * Resolves a warm engine floor model ('gemini-pro-orchestrator-argon' or 'claude-opus-5-5').
   * When the engine floor would pick a model the router marks cold, uses the other floor model;
   * if both are cold, returns null so the caller behaves exactly as before this PR.
   */
  private resolveWarmEngineFloorModel(
    preferredLane: string | null | undefined,
    now: Date = this.now(),
  ): string | null {
    const preferred = preferredLane?.trim() || "";
    const orderedFloorModels: string[] = isEngineFloorModel(preferred)
      ? [preferred, ...ENGINE_FLOOR_MODELS.filter((m) => m !== preferred)]
      : ["gemini-pro-orchestrator-argon", "claude-opus-5-5"];

    for (const candidate of orderedFloorModels) {
      if (!this.router.isLaneCold(candidate, now)) {
        return candidate;
      }
    }
    return null;
  }

  /**
   * Queries Panda Router /route before an agy run and resolves the model to use,
   * honouring a task header model line or the engine lane floor (claude-opus-5-5 or gemini-4-argon).
   */
  private async selectModelBeforeAgyRun(
    parsed: ParsedInboxTask,
    routed: {
      decision: DecisionRecord;
      forcedLaneHonoured: boolean;
      headerModelHonoured: boolean;
      headerModelClampedByFloor?: boolean;
    },
  ): Promise<{
    decision: DecisionRecord;
    pickedBy: ModelPickerSource;
    pandaFallbackLogLine: string | null;
  }> {
    const now = this.now();
    const table = loadLaneTable(this.lanesPath);
    const initialHarness = resolveLaneHarness(table, routed.decision.lane);
    const isEngineLane =
      routed.decision.job_class === "engine" ||
      parsed.forcedLane?.trim().toLowerCase() === "engine";

    // Non-agy harnesses (codex-cli, gemini-cli, omniroute-claude-code) and review tickets do not query Panda's agy model pool
    if (routed.decision.job_class === "review" || initialHarness !== "agy") {
      if (!this.router.isLaneCold(routed.decision.lane, now)) {
        return {
          decision: { ...routed.decision, harness: initialHarness },
          pickedBy: routed.headerModelHonoured ? "header" : "fallback",
          pandaFallbackLogLine: null,
        };
      }
      const warm = this.router.firstWarmRung(
        routed.decision.job_class,
        now,
        routed.decision.lane,
      );
      const nextLane = warm ?? routed.decision.lane;
      return {
        decision: {
          ...routed.decision,
          lane: nextLane,
          harness: resolveLaneHarness(table, nextLane),
        },
        pickedBy: "fallback",
        pandaFallbackLogLine: null,
      };
    }

    // 1. Task header model line wins over Panda — when a header decides the model, do not call Panda at all
    if (
      routed.headerModelClampedByFloor &&
      !this.router.isLaneCold(routed.decision.lane, now)
    ) {
      return {
        decision: routed.decision,
        pickedBy: "floor",
        pandaFallbackLogLine: null,
      };
    }
    if (
      routed.headerModelHonoured &&
      !this.router.isLaneCold(routed.decision.lane, now)
    ) {
      if (isEngineLane && !isEngineFloorModel(routed.decision.lane)) {
        const floorLane = this.resolveWarmEngineFloorModel(
          routed.decision.lane,
          now,
        );
        if (floorLane) {
          return {
            decision: { ...routed.decision, lane: floorLane },
            pickedBy: "floor",
            pandaFallbackLogLine: null,
          };
        }
        return {
          decision: routed.decision,
          pickedBy: "fallback",
          pandaFallbackLogLine: null,
        };
      }
      return {
        decision: routed.decision,
        pickedBy: "header",
        pandaFallbackLogLine: null,
      };
    }

    const pool = loadPandaPool({
      pool: this.pandaPool,
      poolPath: this.pandaPoolPath,
    });
    let pandaRes: PandaRouteResult;

    if (this.customPandaRoute) {
      if (!pool) {
        pandaRes = {
          model: null,
          pandaModelId: null,
          reason: `Panda pool unavailable at ${PANDA_POOL_PORTABLE_PATH}`,
        };
      } else {
        let timer: NodeJS.Timeout | null = null;
        try {
          const timeoutPromise = new Promise<never>((_resolve, reject) => {
            timer = setTimeout(
              () => reject(new Error(`timeout after ${this.pandaTimeoutMs}ms`)),
              this.pandaTimeoutMs,
            );
            timer.unref?.();
          });
          const raw = await Promise.race([
            Promise.resolve(this.customPandaRoute(parsed.taskText)),
            timeoutPromise,
          ]);
          if (raw && typeof raw === "object" && "reason" in raw) {
            const candidate = raw.model
              ? resolveAgyModelFromPool(raw.model, pool)
              : null;
            pandaRes = candidate
              ? {
                  model: candidate,
                  pandaModelId: raw.pandaModelId ?? candidate,
                  reason: raw.reason,
                }
              : {
                  model: null,
                  pandaModelId: raw.pandaModelId ?? raw.model,
                  reason: raw.model
                    ? `Panda /route model "${raw.model}" is not in pool`
                    : raw.reason,
                };
          } else if (typeof raw === "string" && raw.trim()) {
            const resolved = resolveAgyModelFromPool(raw.trim(), pool);
            pandaRes = resolved
              ? {
                  model: resolved,
                  pandaModelId: raw.trim(),
                  reason: `Panda /route selected ${resolved}`,
                }
              : {
                  model: null,
                  pandaModelId: raw.trim(),
                  reason: `Panda /route model "${raw.trim()}" is not in pool`,
                };
          } else {
            pandaRes = {
              model: null,
              pandaModelId: null,
              reason: "Panda /route returned no model_id",
            };
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          pandaRes = {
            model: null,
            pandaModelId: null,
            reason: /timeout|abort/i.test(msg)
              ? `Panda /route timed out (${this.pandaTimeoutMs}ms limit)`
              : `Panda /route unreachable (${msg})`,
          };
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
    } else {
      pandaRes = await askPandaRouteDetailed(parsed.taskText, {
        url: this.pandaUrl,
        poolPath: this.pandaPoolPath,
        pool: this.pandaPool,
        timeoutMs: this.pandaTimeoutMs,
        fetchImpl: this.pandaFetch,
      });
    }

    // 2. Valid Panda model answer (unless cold or below the engine floor)
    if (pandaRes.model && !this.router.isLaneCold(pandaRes.model, now)) {
      if (isEngineLane && !isEngineFloorModel(pandaRes.model)) {
        const floorLane = this.resolveWarmEngineFloorModel(
          routed.decision.lane,
          now,
        );
        if (floorLane) {
          return {
            decision: { ...routed.decision, lane: floorLane },
            pickedBy: "floor",
            pandaFallbackLogLine: null,
          };
        }
        return {
          decision: routed.decision,
          pickedBy: "fallback",
          pandaFallbackLogLine: null,
        };
      }
      return {
        decision: { ...routed.decision, lane: pandaRes.model },
        pickedBy: "panda",
        pandaFallbackLogLine: null,
      };
    }

    // 3. Fallback when Panda is down, slow, or answers something not in the pool (or cold).
    // A cold lane is never picked on this path either: walk the ladder to the first warm rung.
    const warmRung = this.router.firstWarmRung(
      routed.decision.job_class,
      now,
      routed.decision.lane,
    );
    const engineFloor = isEngineLane
      ? this.resolveWarmEngineFloorModel(routed.decision.lane, now)
      : null;
    const fallbackLane = isEngineLane
      ? (engineFloor ?? warmRung ?? routed.decision.lane)
      : (warmRung ?? routed.decision.lane);
    const reasonText =
      pandaRes.model && this.router.isLaneCold(pandaRes.model, now)
        ? `Panda /route selected cold lane ${pandaRes.model}`
        : pandaRes.reason;
    const pandaFallbackLogLine = `[panda] fallback to ${fallbackLane}: ${reasonText}`;

    return {
      decision: {
        ...routed.decision,
        lane: fallbackLane,
        harness: resolveLaneHarness(table, fallbackLane),
      },
      pickedBy: "fallback",
      pandaFallbackLogLine,
    };
  }

  /**
   * Executes one tick of the headless inbox runner.
   * Up to maxWorkers (default 2) tickets may run at the same time when they go to different
   * harnesses (agy, gemini-cli, codex-cli, omniroute-claude-code) and different repos.
   */
  public async tick(): Promise<InboxTickResult> {
    type ClaimOutcome =
      | { kind: "early"; result: InboxTickResult }
      | {
          kind: "claimed";
          folders: InboxFolders;
          oldestFileName: string;
          isLivenessRequeue: boolean;
          queuedFilePath: string;
          runningFilePath: string;
          rawContent: string;
          parsed: ParsedInboxTask;
          repoTarget: ResolvedRepoTarget;
          routed: ReturnType<InboxRunner["routeTaskWithOptionalForcedLane"]>;
          routedHarness: string;
          transitions: string[];
        };

    const claim = await this.withClaimLock(async (): Promise<ClaimOutcome> => {
      // Safety 1: Refuse if inboxDir itself is under OneDrive
      if (isOneDrivePath(this.inboxDir)) {
        const rec = this.logSafetyDecision(
          "Inbox runner refused to run: configured inbox directory is under OneDrive.",
          "inbox-onedrive-guard",
        );
        return {
          kind: "early",
          result: {
            status: "refused-onedrive-inbox",
            taskId: null,
            fileName: null,
            repo: null,
            repoRoot: null,
            lane: null,
            jobClass: null,
            decisionHash: rec.task_hash,
            reason: rec.reason,
            prUrl: null,
            prCommentBody: null,
            requeued: false,
            requeueCount: 0,
            quotaFallbackTriggered: false,
            forcedLaneRequested: null,
            forcedLaneHonoured: false,
            worktreePath: null,
            branchName: null,
            baseBranch: null,
            worktreeRemoved: false,
            taskFinalPath: null,
            logFinalPath: null,
            transitions: [],
            attempts: [],
          },
        };
      }

      const folders = ensureInboxFolders(this.inboxDir);

      // Start refills only while the wheel is idle; model requests never block ticket dispatch.
      if (this.activeTaskFiles.size === 0 && !fs.readdirSync(folders.queued).some((name) => name.endsWith(".md")) && !fs.readdirSync(folders.running).some((name) => name.endsWith(".md"))) {
        this.topicEngine.runDue();
      }

      // Routines: queue any that are due and have no copy queued or running. Never stops the runner.
      this.routineScheduler.runDue();

      // Worker capacity guard: at most maxWorkers concurrent tickets across all harnesses
      if (this.activeTaskFiles.size >= this.maxWorkers) {
        return {
          kind: "early",
          result: {
            status: "busy",
            taskId: null,
            fileName: null,
            repo: null,
            repoRoot: null,
            lane: null,
            jobClass: null,
            decisionHash: null,
            reason: `Inbox runner is busy: all ${this.maxWorkers} workers are active.`,
            prUrl: null,
            prCommentBody: null,
            requeued: false,
            requeueCount: 0,
            quotaFallbackTriggered: false,
            forcedLaneRequested: null,
            forcedLaneHonoured: false,
            worktreePath: null,
            branchName: null,
            baseBranch: null,
            worktreeRemoved: false,
            taskFinalPath: null,
            logFinalPath: null,
            transitions: [],
            attempts: [],
          },
        };
      }

      // Lane liveness check on any orphaned file in running\ (not owned by an active in-process worker):
      // If a task sits in running\ for more than ten minutes with no agy child process under the runner,
      // the runner marks it failed with the reason 'lane process missing' and re-queues it once.
      let livenessRequeuedFileName: string | null = null;
      const preTransitions: string[] = [];
      const orphanRunningFiles = listMarkdownTaskFilesSortedOldestFirst(
        folders.running,
      ).filter((name) => !this.activeTaskFiles.has(name));
      if (orphanRunningFiles.length > 0) {
        const runningFileName = orphanRunningFiles[0];
        const runningPath = path.join(folders.running, runningFileName);
        const stat = fs.statSync(runningPath);
        const runningAgeMs = this.now().getTime() - stat.mtimeMs;
        const isStale = runningAgeMs > LANE_LIVENESS_TIMEOUT_MS;
        const agyAlive = isStale ? await this.hasLiveAgyChildProcess() : true;

        if (!isStale || agyAlive) {
          return {
            kind: "early",
            result: {
              status: "busy",
              taskId: null,
              fileName: null,
              repo: null,
              repoRoot: null,
              lane: null,
              jobClass: null,
              decisionHash: null,
              reason:
                "Inbox runner is busy: one task at a time, never two agy runs at once.",
              prUrl: null,
              prCommentBody: null,
              requeued: false,
              requeueCount: 0,
              quotaFallbackTriggered: false,
              forcedLaneRequested: null,
              forcedLaneHonoured: false,
              worktreePath: null,
              branchName: null,
              baseBranch: null,
              worktreeRemoved: false,
              taskFinalPath: null,
              logFinalPath: null,
              transitions: [],
              attempts: [],
            },
          };
        }

        const rawStuck = fs.readFileSync(runningPath, "utf8");
        const parsedStuck = parseInboxTaskFile(rawStuck, runningFileName);
        if (this.livenessRequeuedTaskIds.has(parsedStuck.id)) {
          this.livenessRequeuedTaskIds.delete(parsedStuck.id);
          const livenessRecord = this.logSafetyDecision(
            LANE_PROCESS_MISSING_REASON,
            rawStuck,
          );
          const failedTaskPath = path.join(folders.failed, runningFileName);
          const failedLogPath = path.join(
            folders.failed,
            `${parsedStuck.id}.log`,
          );
          fs.renameSync(runningPath, failedTaskPath);
          fs.writeFileSync(
            failedLogPath,
            `${LANE_PROCESS_MISSING_REASON}\n`,
            "utf8",
          );
          preTransitions.push("running -> failed");
          this.consecutiveFailures += 1;
          if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
            this.enterStoppedState(folders.failed);
          }
          return {
            kind: "early",
            result: {
              status: "failed",
              taskId: parsedStuck.id,
              fileName: runningFileName,
              repo: parsedStuck.repo,
              repoRoot: null,
              lane: null,
              jobClass: null,
              decisionHash: livenessRecord.task_hash,
              reason: LANE_PROCESS_MISSING_REASON,
              prUrl: null,
              prCommentBody: null,
              requeued: true,
              requeueCount: 1,
              quotaFallbackTriggered: false,
              forcedLaneRequested: parsedStuck.forcedLane,
              forcedLaneHonoured: false,
              worktreePath: null,
              branchName: null,
              baseBranch: null,
              worktreeRemoved: false,
              taskFinalPath: failedTaskPath,
              logFinalPath: failedLogPath,
              transitions: preTransitions,
              attempts: [],
            },
          };
        }

        // Mark failed with reason 'lane process missing' and re-queue it once
        this.logSafetyDecision(LANE_PROCESS_MISSING_REASON, rawStuck);
        this.livenessRequeuedTaskIds.add(parsedStuck.id);
        fs.renameSync(runningPath, path.join(folders.queued, runningFileName));
        preTransitions.push("running -> queued (re-queue 1)");
        livenessRequeuedFileName = runningFileName;
      }

      // Safety 2: Stop after three consecutive failures until fewer than 3 task files remain in failed/
      this.checkFailedFolderAndResume();
      const failedFilesOnDisk = listMarkdownTaskFilesSortedOldestFirst(
        folders.failed,
      );
      if (
        this.stoppedUntilFailedCleared ||
        this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES ||
        failedFilesOnDisk.length >= MAX_CONSECUTIVE_FAILURES
      ) {
        if (!this.stoppedUntilFailedCleared) {
          this.enterStoppedState(folders.failed);
        }
        const fileList =
          failedFilesOnDisk.length > 0 ? failedFilesOnDisk.join(", ") : "none";
        return {
          kind: "early",
          result: {
            status: "stopped-three-failures",
            taskId: null,
            fileName: null,
            repo: null,
            repoRoot: null,
            lane: null,
            jobClass: null,
            decisionHash: null,
            reason: `Inbox runner stopped: ${failedFilesOnDisk.length} failures in failed\\ (${fileList}). Move them to failed-cleared\\ to resume.`,
            prUrl: null,
            prCommentBody: null,
            requeued: false,
            requeueCount: 0,
            quotaFallbackTriggered: false,
            forcedLaneRequested: null,
            forcedLaneHonoured: false,
            worktreePath: null,
            branchName: null,
            baseBranch: null,
            worktreeRemoved: false,
            taskFinalPath: null,
            logFinalPath: null,
            transitions: [],
            attempts: [],
          },
        };
      }

      // Check queued/ for markdown task files
      const queuedFiles = listMarkdownTaskFilesSortedOldestFirst(
        folders.queued,
      );
      if (queuedFiles.length === 0) {
        if (!this.startupGhChecked) {
          this.startupGhChecked = true;
          const startupRefusal = await this.checkGhOwner();
          if (startupRefusal) {
            const rec = this.logSafetyDecision(
              startupRefusal.reason,
              "startup-gh-config",
            );
            return {
              kind: "early",
              result: {
                status: startupRefusal.status,
                taskId: null,
                fileName: null,
                repo: null,
                repoRoot: null,
                lane: null,
                jobClass: null,
                decisionHash: rec.task_hash,
                reason: rec.reason,
                prUrl: null,
                prCommentBody: null,
                requeued: false,
                requeueCount: 0,
                quotaFallbackTriggered: false,
                forcedLaneRequested: null,
                forcedLaneHonoured: false,
                worktreePath: null,
                branchName: null,
                baseBranch: null,
                worktreeRemoved: false,
                taskFinalPath: null,
                logFinalPath: null,
                transitions: [],
                attempts: [],
              },
            };
          }
        }
        return {
          kind: "early",
          result: {
            status: "idle",
            taskId: null,
            fileName: null,
            repo: null,
            repoRoot: null,
            lane: null,
            jobClass: null,
            decisionHash: null,
            reason: "No task files in queued/.",
            prUrl: null,
            prCommentBody: null,
            requeued: false,
            requeueCount: 0,
            quotaFallbackTriggered: false,
            forcedLaneRequested: null,
            forcedLaneHonoured: false,
            worktreePath: null,
            branchName: null,
            baseBranch: null,
            worktreeRemoved: false,
            taskFinalPath: null,
            logFinalPath: null,
            transitions: [],
            attempts: [],
          },
        };
      }

      this.startupGhChecked = true;

      // Safety 3a: before any other gh call, gh api user must report the expected owner from repos.json.
      const ownerRefusal = await this.checkGhOwner();
      if (ownerRefusal) {
        const rec = this.logSafetyDecision(ownerRefusal.reason, queuedFiles[0]);
        return {
          kind: "early",
          result: {
            status: ownerRefusal.status,
            taskId: null,
            fileName: queuedFiles[0],
            repo: null,
            repoRoot: null,
            lane: null,
            jobClass: null,
            decisionHash: rec.task_hash,
            reason: rec.reason,
            prUrl: null,
            prCommentBody: null,
            requeued: false,
            requeueCount: 0,
            quotaFallbackTriggered: false,
            forcedLaneRequested: null,
            forcedLaneHonoured: false,
            worktreePath: null,
            branchName: null,
            baseBranch: null,
            worktreeRemoved: false,
            taskFinalPath: null,
            logFinalPath: null,
            transitions: [],
            attempts: [],
          },
        };
      }

      // Safety 3b: Refuse to run if gh is not signed in
      const ghAuthRes = await this.runCommand({
        command: "gh",
        args: ["auth", "status"],
        cwd: this.repoRoot,
      });
      if (ghAuthRes.exitCode !== 0) {
        const portableFolder = toPortablePath(this.ghConfigDir, this.env);
        const rec = this.logSafetyDecision(
          `runner gh config empty: run gh auth login with GH_CONFIG_DIR set to ${portableFolder}`,
          queuedFiles[0],
        );
        return {
          kind: "early",
          result: {
            status: "refused-gh-auth",
            taskId: null,
            fileName: queuedFiles[0],
            repo: null,
            repoRoot: null,
            lane: null,
            jobClass: null,
            decisionHash: rec.task_hash,
            reason: rec.reason,
            prUrl: null,
            prCommentBody: null,
            requeued: false,
            requeueCount: 0,
            quotaFallbackTriggered: false,
            forcedLaneRequested: null,
            forcedLaneHonoured: false,
            worktreePath: null,
            branchName: null,
            baseBranch: null,
            worktreeRemoved: false,
            taskFinalPath: null,
            logFinalPath: null,
            transitions: [],
            attempts: [],
          },
        };
      }

      const orderedCandidates =
        livenessRequeuedFileName &&
        queuedFiles.includes(livenessRequeuedFileName)
          ? [
              livenessRequeuedFileName,
              ...queuedFiles.filter((f) => f !== livenessRequeuedFileName),
            ]
          : queuedFiles;

      let firstBusyResult: InboxTickResult | null = null;
      const laneTable = loadLaneTable(this.lanesPath);

      for (const candidateFileName of orderedCandidates) {
        const isLivenessRequeue =
          candidateFileName === livenessRequeuedFileName;
        const transitions = isLivenessRequeue ? [...preTransitions] : [];
        const queuedFilePath = path.join(folders.queued, candidateFileName);
        const runningFilePath = path.join(folders.running, candidateFileName);
        if (!fs.existsSync(queuedFilePath)) continue;

        // Move candidate file from queued/ to running/
        fs.renameSync(queuedFilePath, runningFilePath);
        transitions.push(
          isLivenessRequeue
            ? "queued -> running (re-queue 1)"
            : "queued -> running",
        );

        const rawContent = fs.readFileSync(runningFilePath, "utf8");
        const parsed = parseInboxTaskFile(rawContent, candidateFileName);

        if (parsed.headerError) {
          return {
            kind: "early",
            result: this.refuseTaskBeforeRun({
              status: "refused-malformed-header",
              reason: parsed.headerError,
              parsed,
              oldestFileName: candidateFileName,
              runningFilePath,
              failedDir: folders.failed,
              repoName: parsed.repo,
              repoRoot: null,
              transitions,
            }),
          };
        }

        // Resolve repo: through the repo map (ops/router/repos.json); an unknown repo or a missing root is refused
        const repoResolution = resolveRepoTarget(parsed.repo, {
          map: this.repoMap,
          env: this.env,
          selfRoot: this.repoRoot,
        });
        if (!repoResolution.ok) {
          return {
            kind: "early",
            result: this.refuseTaskBeforeRun({
              status: "refused-unknown-repo",
              reason: `Refused task ${parsed.id}: ${repoResolution.reason}`,
              parsed,
              oldestFileName: candidateFileName,
              runningFilePath,
              failedDir: folders.failed,
              repoName: parsed.repo,
              repoRoot: null,
              transitions,
            }),
          };
        }
        const repoTarget = repoResolution.target;
        if (!fs.existsSync(repoTarget.root)) {
          return {
            kind: "early",
            result: this.refuseTaskBeforeRun({
              status: "refused-repo-root-missing",
              reason: `Refused task ${parsed.id}: root folder for repo ${repoTarget.name} does not exist (${toPortablePath(repoTarget.root, this.env)}); the root came from ${repoTarget.rootSource}.`,
              parsed,
              oldestFileName: candidateFileName,
              runningFilePath,
              failedDir: folders.failed,
              repoName: repoTarget.name,
              repoRoot: repoTarget.root,
              transitions,
            }),
          };
        }

        // Repo-level concurrency guard: never two tickets on the same repo at once
        if (this.activeRepos.has(repoTarget.name)) {
          fs.renameSync(runningFilePath, queuedFilePath);
          transitions.push("running -> queued");
          if (!firstBusyResult) {
            firstBusyResult = {
              status: "busy",
              taskId: parsed.id,
              fileName: candidateFileName,
              repo: repoTarget.name,
              repoRoot: repoTarget.root,
              lane: null,
              jobClass: null,
              decisionHash: null,
              reason: `Repo ${repoTarget.name} already has an active agy run.`,
              prUrl: null,
              prCommentBody: null,
              requeued: false,
              requeueCount: 0,
              quotaFallbackTriggered: false,
              forcedLaneRequested: parsed.forcedLane,
              forcedLaneHonoured: false,
              worktreePath: null,
              branchName: null,
              baseBranch: null,
              worktreeRemoved: false,
              taskFinalPath: null,
              logFinalPath: null,
              transitions,
              attempts: [],
            };
          }
          continue;
        }

        // Safety 4: Refuse a task file that names a path under OneDrive as its inbox
        if (taskNamesOneDriveInbox(rawContent, parsed.inboxHeader)) {
          const refusalRecord = this.logSafetyDecision(
            `Refused task ${parsed.id}: task file names a path under OneDrive as its inbox.`,
            rawContent,
          );
          const failedTaskPath = path.join(folders.failed, candidateFileName);
          const failedLogPath = path.join(folders.failed, `${parsed.id}.log`);
          fs.renameSync(runningFilePath, failedTaskPath);
          fs.writeFileSync(
            failedLogPath,
            `${sanitizeDecisionLogText(refusalRecord.reason, this.extraSecretsToRedact)}\n`,
            "utf8",
          );
          transitions.push("running -> failed");
          this.consecutiveFailures += 1;
          if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
            this.enterStoppedState(folders.failed);
          }

          return {
            kind: "early",
            result: {
              status: "refused-onedrive-inbox",
              taskId: parsed.id,
              fileName: candidateFileName,
              repo: repoTarget.name,
              repoRoot: repoTarget.root,
              lane: null,
              jobClass: null,
              decisionHash: refusalRecord.task_hash,
              reason: refusalRecord.reason,
              prUrl: null,
              prCommentBody: null,
              requeued: false,
              requeueCount: 0,
              quotaFallbackTriggered: false,
              forcedLaneRequested: parsed.forcedLane,
              forcedLaneHonoured: false,
              worktreePath: null,
              branchName: null,
              baseBranch: null,
              worktreeRemoved: false,
              taskFinalPath: failedTaskPath,
              logFinalPath: failedLogPath,
              transitions,
              attempts: [],
            },
          };
        }

        // Profile the task with the core and select the lane before any worktree exists
        let routed = this.routeTaskWithOptionalForcedLane(parsed);
        if (parsed.web === "official") {
          const lane = this.officialWebLane(
            laneTable,
            routed.decision.job_class,
            routed.decision.lane,
          );
          if (!lane) {
            fs.renameSync(runningFilePath, queuedFilePath);
            const reason =
              "[web] waiting: no official web lane free (cooldown, quota, or busy)";
            fs.writeFileSync(
              path.join(folders.queued, `${parsed.id}.log`),
              `${reason}\n`,
              "utf8",
            );
            transitions.push("running -> queued");
            firstBusyResult = {
              status: "busy",
              taskId: parsed.id,
              fileName: candidateFileName,
              repo: repoTarget.name,
              repoRoot: repoTarget.root,
              lane: null,
              jobClass: routed.decision.job_class,
              decisionHash: routed.decision.task_hash,
              reason,
              prUrl: null,
              prCommentBody: null,
              requeued: true,
              requeueCount: 0,
              quotaFallbackTriggered: false,
              forcedLaneRequested: parsed.forcedLane,
              forcedLaneHonoured: false,
              worktreePath: null,
              branchName: null,
              baseBranch: null,
              worktreeRemoved: false,
              taskFinalPath: queuedFilePath,
              logFinalPath: path.join(folders.queued, `${parsed.id}.log`),
              transitions,
              attempts: [],
            };
            continue;
          }
          routed = {
            ...routed,
            decision: {
              ...routed.decision,
              lane,
              harness: resolveLaneHarness(laneTable, lane),
            },
          };
        }
        const routedHarness = resolveLaneHarness(
          laneTable,
          routed.decision.lane,
        );
        if (
          routed.decision.job_class === "judge" ||
          routed.decision.harness === JUDGE_HARNESS ||
          routedHarness === JUDGE_HARNESS
        ) {
          // The judge lane (a live signed-in Claude session) is not an executor: park the task for it and never start agy
          const parkNote = sanitizeDecisionLogText(
            `Parked ${parsed.id} for the judge lane in for-judge/: job class ${routed.decision.job_class}, lane ${routed.decision.lane} (${routedHarness}) is not an executor, so agy was not started.`,
            this.extraSecretsToRedact,
          );
          const parkedTaskPath = path.join(folders.forJudge, candidateFileName);
          const parkedLogPath = path.join(folders.forJudge, `${parsed.id}.log`);
          fs.renameSync(runningFilePath, parkedTaskPath);
          fs.writeFileSync(parkedLogPath, `${parkNote}\n`, "utf8");
          transitions.push("running -> for-judge");
          return {
            kind: "early",
            result: {
              status: "parked-for-judge",
              taskId: parsed.id,
              fileName: candidateFileName,
              repo: repoTarget.name,
              repoRoot: repoTarget.root,
              lane: routed.decision.lane,
              jobClass: routed.decision.job_class,
              decisionHash: routed.decision.task_hash,
              reason: parkNote,
              prUrl: null,
              prCommentBody: null,
              requeued: false,
              requeueCount: 0,
              quotaFallbackTriggered: false,
              forcedLaneRequested: parsed.forcedLane,
              forcedLaneHonoured: routed.forcedLaneHonoured,
              worktreePath: null,
              branchName: null,
              baseBranch: null,
              worktreeRemoved: false,
              taskFinalPath: parkedTaskPath,
              logFinalPath: parkedLogPath,
              transitions,
              attempts: [],
            },
          };
        }

        // Harness-level concurrency guard: one worker per harness (agy, gemini-cli, codex-cli, omniroute-claude-code)
        if (this.activeHarnesses.has(routedHarness)) {
          fs.renameSync(runningFilePath, queuedFilePath);
          transitions.push("running -> queued");
          if (!firstBusyResult) {
            firstBusyResult = {
              status: "busy",
              taskId: parsed.id,
              fileName: candidateFileName,
              repo: repoTarget.name,
              repoRoot: repoTarget.root,
              lane: routed.decision.lane,
              jobClass: routed.decision.job_class,
              decisionHash: routed.decision.task_hash,
              reason: `Harness ${routedHarness} already has an active run.`,
              prUrl: null,
              prCommentBody: null,
              requeued: false,
              requeueCount: 0,
              quotaFallbackTriggered: false,
              forcedLaneRequested: parsed.forcedLane,
              forcedLaneHonoured: routed.forcedLaneHonoured,
              worktreePath: null,
              branchName: null,
              baseBranch: null,
              worktreeRemoved: false,
              taskFinalPath: null,
              logFinalPath: null,
              transitions,
              attempts: [],
            };
          }
          continue;
        }

        // Claim worker slot, repo, and harness atomically before releasing the claim lock
        this.activeTaskFiles.add(candidateFileName);
        this.activeRepos.add(repoTarget.name);
        this.activeHarnesses.add(routedHarness);
        this.markHarnessRunning(routedHarness, {
          taskId: parsed.id,
          fileName: candidateFileName,
          title: parsed.title,
          repo: repoTarget.name,
          lane: routed.decision.lane,
          jobClass: routed.decision.job_class,
          since: this.now().toISOString(),
        });

        return {
          kind: "claimed",
          folders,
          oldestFileName: candidateFileName,
          isLivenessRequeue,
          queuedFilePath,
          runningFilePath,
          rawContent,
          parsed,
          repoTarget,
          routed,
          routedHarness,
          transitions,
        };
      }

      return {
        kind: "early",
        result: firstBusyResult ?? {
          status: "idle",
          taskId: null,
          fileName: null,
          repo: null,
          repoRoot: null,
          lane: null,
          jobClass: null,
          decisionHash: null,
          reason: "No runnable task files in queued/.",
          prUrl: null,
          prCommentBody: null,
          requeued: false,
          requeueCount: 0,
          quotaFallbackTriggered: false,
          forcedLaneRequested: null,
          forcedLaneHonoured: false,
          worktreePath: null,
          branchName: null,
          baseBranch: null,
          worktreeRemoved: false,
          taskFinalPath: null,
          logFinalPath: null,
          transitions: [],
          attempts: [],
        },
      };
    });

    if (claim.kind === "early") {
      return claim.result;
    }

    const {
      folders,
      oldestFileName,
      isLivenessRequeue,
      queuedFilePath,
      runningFilePath,
      parsed,
      repoTarget,
      routed,
      transitions,
    } = claim;
    let activeHarness = claim.routedHarness;
    const claimedSince = this.now().toISOString();

    const switchActiveHarness = (
      nextLane: string,
      nextJobClass: JevJobClass,
    ): string => {
      const nextHarness = resolveLaneHarness(
        loadLaneTable(this.lanesPath),
        nextLane,
      );
      if (nextHarness !== activeHarness) {
        this.activeHarnesses.delete(activeHarness);
        this.markHarnessIdle(activeHarness);
        activeHarness = nextHarness;
        this.activeHarnesses.add(activeHarness);
      }
      this.markHarnessRunning(activeHarness, {
        taskId: parsed.id,
        fileName: oldestFileName,
        title: parsed.title,
        repo: repoTarget.name,
        lane: nextLane,
        jobClass: nextJobClass,
        since: claimedSince,
      });
      return activeHarness;
    };

    try {
      try {
        // Resolve base branch from config line (or explicit override) and worktree paths
        const configuredBase =
          parsed.baseOverride ??
          this.explicitBaseBranch ??
          readBaseBranchFromConfig(this.configPath);
        const branchName = `ai/inbox/${parsed.id}`;
        if (branchName === "main" || branchName === "master") {
          throw new Error(
            "Safety violation: inbox runner never checks out or touches main/master.",
          );
        }

        const worktreePath = path.join(
          this.worktreeParentDir,
          `${repoTarget.worktreePrefix}${parsed.id}`,
        );

        // Current beats existing: fetch origin in the target repo so the base (origin/main) is fresh
        await this.runCommand({
          command: "git",
          args: ["fetch", "origin"],
          cwd: repoTarget.root,
        });

        // Create worktree under %USERPROFILE%\antigravity\<repo prefix><id> on branch ai/inbox/<id> from base,
        // inside the target repo (dream-online or ANTIGRAVITY).
        let reuseWorktree = false;
        let existingBranch = false;
        if (parsed.web === "official") {
          const listed = await this.runCommand({
            command: "git",
            args: ["worktree", "list", "--porcelain"],
            cwd: repoTarget.root,
          });
          if (listed.exitCode === 0) {
            reuseWorktree = listed.stdout.split(/\r?\n\r?\n/).some((entry) => {
              const lines = entry.split(/\r?\n/);
              const location = lines
                .find((line) => line.startsWith("worktree "))
                ?.slice(9);
              return (
                location !== undefined &&
                path.resolve(location) === path.resolve(worktreePath) &&
                lines.includes(`branch refs/heads/${branchName}`)
              );
            });
          }
          if (!reuseWorktree) {
            const branch = await this.runCommand({
              command: "git",
              args: [
                "show-ref",
                "--verify",
                "--quiet",
                `refs/heads/${branchName}`,
              ],
              cwd: repoTarget.root,
            });
            existingBranch = branch.exitCode === 0;
          }
        }
        const worktreeAddRes = reuseWorktree
          ? { exitCode: 0, stdout: "", stderr: "" }
          : await this.runCommand({
              command: "git",
              args: existingBranch
                ? ["worktree", "add", worktreePath, branchName]
                : [
                    "worktree",
                    "add",
                    "-B",
                    branchName,
                    worktreePath,
                    configuredBase,
                  ],
              cwd: repoTarget.root,
            });

        // Code map: after the worktree is made and before the lane starts. Never blocks the task.
        const codemapStatus: CodemapStatus =
          worktreeAddRes.exitCode === 0
            ? await this.ensureCodemap(repoTarget.name, worktreePath)
            : {
                state: "skipped",
                reason: "worktree add failed",
                mapPath: path.join(this.codemapDir, `${repoTarget.name}.md`),
              };

        let activeRouted = routed;
        let selectedModel =
          parsed.web === "official"
            ? {
                decision: activeRouted.decision,
                pickedBy: "fallback" as const,
                pandaFallbackLogLine: null,
              }
            : await this.selectModelBeforeAgyRun(parsed, activeRouted);
        let decision = selectedModel.decision;
        let modelPickedBy: ModelPickerSource = selectedModel.pickedBy;
        let lastPandaFallbackLogLine: string | null =
          selectedModel.pandaFallbackLogLine;
        const forcedLaneHonoured = routed.forcedLaneHonoured;
        switchActiveHarness(decision.lane, decision.job_class);

        const basePromptWithRules = prependCookbookRulesToTask(parsed, {
          branchName,
          baseBranch: configuredBase,
          codemapPath: toPortablePath(codemapStatus.mapPath, this.env),
          jobClass: decision.job_class,
          rosterPath: this.rosterPath,
          env: this.env,
        });

        let currentPrompt = isLivenessRequeue
          ? `${basePromptWithRules}\n\n[Re-queued after failure: ${LANE_PROCESS_MISSING_REASON}]`
          : basePromptWithRules;
        let requeueCount = isLivenessRequeue ? 1 : 0;
        let quotaFallbackTriggered = false;
        let officialWebWaiting = false;
        const attempts: InboxAttemptRecord[] = [];
        const combinedLogs: string[] = [];

        if (lastPandaFallbackLogLine) {
          combinedLogs.push(lastPandaFallbackLogLine);
        }

        if (codemapStatus.state === "skipped" || codemapStatus.reason) {
          combinedLogs.push(
            `[codemap] ${repoTarget.name}: ${formatCodemapStatus(codemapStatus)}${codemapStatus.state === "rebuilt" && codemapStatus.reason ? ` (${codemapStatus.reason})` : ""}`,
          );
        }

        if (worktreeAddRes.exitCode !== 0) {
          const wtErr = [worktreeAddRes.stdout, worktreeAddRes.stderr]
            .filter(Boolean)
            .join("\n")
            .trim();
          combinedLogs.push(
            `[runner] git worktree add exited with code ${worktreeAddRes.exitCode}${wtErr ? `:\n${wtErr}` : ""}`,
          );
        }

        if (isLivenessRequeue) {
          attempts.push({
            attemptNumber: 1,
            lane: decision.lane,
            modelPickedBy,
            jobClass: decision.job_class,
            decisionHash: decision.task_hash,
            prompt: basePromptWithRules,
            prUrl: null,
            eyesReportFirstLine: null,
            quotaError: false,
            passedJudge: false,
            failureReason: LANE_PROCESS_MISSING_REASON,
            output: LANE_PROCESS_MISSING_REASON,
          });
          combinedLogs.push(LANE_PROCESS_MISSING_REASON);
        }

        const pollUntilDone = async (
          pollFn: () => Promise<DispatchPollResult>,
        ): Promise<DispatchPollResult> => {
          let res = await pollFn();
          let polls = 1;
          while (!res.done && polls < 10) {
            res = await pollFn();
            polls += 1;
          }
          return res;
        };

        // Run attempt
        let handle = await this.adapterFor(
          decision.lane,
          activeHarness,
        ).dispatch({
          jobId: isLivenessRequeue
            ? `${parsed.id}-requeue-1`
            : `${parsed.id}-attempt-1`,
          prompt: currentPrompt,
          jobClass: decision.job_class,
          web: parsed.web,
          lane: decision.lane,
          harness: activeHarness,
          node: "Alienware",
          cwd: worktreePath,
          env: this.laneEnv,
        });
        let pollResult = await pollUntilDone(handle.poll);
        combinedLogs.push(pollResult.output);

        // A quota or invalid/retired model error marks that lane cold and does not
        // count as an attempt. Keep walking the job class ladder until a lane
        // runs the work or every rung is cold.
        const walkQuotaOrInvalidModelLadder = async (): Promise<void> => {
          let quotaCheck = detectQuotaOr429Error(
            pollResult.output,
            pollResult.error,
            pollResult.exitCode,
          );
          while (quotaCheck.isQuotaError && !hasConsentPrompt(pollResult.output)) {
            attempts.push({
              attemptNumber: attempts.length + 1,
              lane: decision.lane,
              modelPickedBy,
              jobClass: decision.job_class,
              decisionHash: decision.task_hash,
              prompt: currentPrompt,
              prUrl: null,
              eyesReportFirstLine: null,
              quotaError: true,
              passedJudge: false,
              failureReason: `Quota or 429 error on ${decision.lane}: ${quotaCheck.errorSummary}`,
              output: pollResult.output,
              exitCode: pollResult.exitCode,
            });

            const quotaReport = this.router.reportQuotaError(
              decision.lane,
              decision.lane === "gemini-cli" &&
                GEMINI_AUTH_METHOD_ERROR_REGEX.test(
                  `${pollResult.output}\n${pollResult.error ?? ""}`,
                )
                ? "Gemini CLI authentication method unavailable"
                : [pollResult.output, pollResult.error, quotaCheck.errorSummary]
                    .filter(Boolean)
                    .join("\n"),
              this.now(),
            );
            combinedLogs.push(quotaReport.logLine);
            quotaFallbackTriggered = true;

            const nextLane =
              parsed.web === "official"
                ? this.officialWebLane(
                    loadLaneTable(this.lanesPath),
                    decision.job_class,
                    null,
                    activeHarness,
                  )
                : this.router.firstWarmRung(
                    decision.job_class,
                    this.now(),
                    decision.lane,
                  );
            if (!nextLane || nextLane === decision.lane) {
              if (parsed.web === "official") officialWebWaiting = true;
              break;
            }

            fs.renameSync(runningFilePath, queuedFilePath);
            transitions.push("running -> queued (quota fallback)");
            fs.renameSync(queuedFilePath, runningFilePath);
            transitions.push("queued -> running (quota fallback)");

            const nextHarness = switchActiveHarness(
              nextLane,
              decision.job_class,
            );
            decision = { ...decision, lane: nextLane, harness: nextHarness };
            modelPickedBy = "fallback";

            handle = await this.adapterFor(
              decision.lane,
              activeHarness,
            ).dispatch({
              jobId: `${parsed.id}-fallback-${attempts.length}`,
              prompt: currentPrompt,
              jobClass: decision.job_class,
              web: parsed.web,
              lane: decision.lane,
              harness: activeHarness,
              node: "Alienware",
              cwd: worktreePath,
              env: this.laneEnv,
            });
            pollResult = await pollUntilDone(handle.poll);
            combinedLogs.push(pollResult.output);
            quotaCheck = detectQuotaOr429Error(
              pollResult.output,
              pollResult.error,
              pollResult.exitCode,
            );
          }
        };

        await walkQuotaOrInvalidModelLadder();

        // Judge evaluation helper (PR URL present, plus Eyes PASS for design-visual; review tickets read a PR and leave one comment)
        const evaluateJudge = (
          res: DispatchPollResult,
          activeDecision: DecisionRecord,
        ): {
          passed: boolean;
          prUrl: string | null;
          eyesFirstLine: string | null;
          failureReason: string | null;
        } => {
          const isReviewJob = activeDecision.job_class === "review";
          const prUrl =
            res.prUrl ??
            parsePrUrlFromOutput(res.output) ??
            (isReviewJob ? parsePrUrlFromOutput(currentPrompt) : null);
          const isDesignVisual =
            activeDecision.job_class === "design-visual" ||
            activeDecision.post_gate === "eyes";
          const eyesVerdict = isDesignVisual
            ? parseEyesGateVerdictFromOutput(
                res.output,
                res.eyesReportFirstLine,
              )
            : null;

          if (hasConsentPrompt(res.output)) {
            return { passed: false, prUrl, eyesFirstLine: null, failureReason: PROMPT_BLOCK };
          }
          const failures: string[] = [];
          if (typeof res.exitCode === "number" && res.exitCode !== 0) {
            failures.push(`lane exited with code ${res.exitCode}`);
          }
          if (!prUrl && !isReviewJob) {
            failures.push("missing PR URL in lane output");
          }
          if (isDesignVisual && (!eyesVerdict || !eyesVerdict.passed)) {
            failures.push(
              eyesVerdict?.firstLine
                ? `Eyes gate report did not pass (first line: "${eyesVerdict.firstLine}")`
                : "missing Eyes gate PASS report for design-visual task",
            );
          }

          return {
            passed: failures.length === 0 && (Boolean(prUrl) || isReviewJob),
            prUrl: prUrl ?? null,
            eyesFirstLine:
              eyesVerdict?.firstLine ?? res.eyesReportFirstLine ?? null,
            failureReason:
              failures.length > 0
                ? `Judge check failed: ${failures.join("; ")}.`
                : null,
          };
        };

        // When the lane pushed but did not open a PR (its own gh trouble), the runner opens it with gh
        // so finished work is never marked failed because of the lane's gh. Review tickets never push or open a PR.
        const ensurePrForResult = async (
          res: DispatchPollResult,
          activeDecision: DecisionRecord,
        ): Promise<DispatchPollResult> => {
          if (activeDecision.job_class === "review" || hasConsentPrompt(res.output)) return res;
          if (res.prUrl ?? parsePrUrlFromOutput(res.output)) return res;
          const ensured = await this.ensurePullRequest({
            repoRoot: repoTarget.root,
            branchName,
            baseBranch: configuredBase,
            taskTitle: parsed.title,
            laneOutput: res.output,
            laneName: activeDecision.lane,
          });
          if (ensured.note) {
            combinedLogs.push(`[runner] ${ensured.note}`);
          }
          return ensured.prUrl ? { ...res, prUrl: ensured.prUrl } : res;
        };

        pollResult = await ensurePrForResult(pollResult, decision);
        let judgeEval = evaluateJudge(pollResult, decision);
        attempts.push({
          attemptNumber: attempts.length + 1,
          lane: decision.lane,
          modelPickedBy,
          jobClass: decision.job_class,
          decisionHash: decision.task_hash,
          prompt: currentPrompt,
          prUrl: judgeEval.prUrl,
          eyesReportFirstLine: judgeEval.eyesFirstLine,
          quotaError: false,
          passedJudge: judgeEval.passed,
          failureReason: judgeEval.failureReason,
          output: pollResult.output,
          exitCode: pollResult.exitCode,
        });

        // If judge step failed (e.g. task without a PR or fallback exited non-zero), re-queue once then fail if still missing
        if (!judgeEval.passed && judgeEval.failureReason !== PROMPT_BLOCK && parsed.web === "official") {
          officialWebWaiting = true;
          if (!this.router.isLaneCold(decision.lane, this.now())) {
            this.router.reportQuotaError(
              decision.lane,
              { message: "Lane failure; retry after cooldown" },
              this.now(),
            );
          }
        }
        if (
          !judgeEval.passed &&
          judgeEval.failureReason !== PROMPT_BLOCK &&
          parsed.web !== "official" &&
          requeueCount === 0
        ) {
          requeueCount = 1;
          fs.renameSync(runningFilePath, queuedFilePath);
          transitions.push("running -> queued (re-queue 1)");
          fs.renameSync(queuedFilePath, runningFilePath);
          transitions.push("queued -> running (re-queue 1)");

          currentPrompt = `${basePromptWithRules}\n\n[Re-queued after failure: ${judgeEval.failureReason}]`;
          activeRouted = this.routeTaskWithOptionalForcedLane(parsed);
          selectedModel = await this.selectModelBeforeAgyRun(
            parsed,
            activeRouted,
          );
          decision = selectedModel.decision;
          modelPickedBy = selectedModel.pickedBy;
          lastPandaFallbackLogLine = selectedModel.pandaFallbackLogLine;
          if (lastPandaFallbackLogLine) {
            combinedLogs.push(lastPandaFallbackLogLine);
          }
          switchActiveHarness(decision.lane, decision.job_class);

          handle = await this.adapterFor(decision.lane, activeHarness).dispatch(
            {
              jobId: `${parsed.id}-requeue-1`,
              prompt: currentPrompt,
              jobClass: decision.job_class,
              lane: decision.lane,
              harness: activeHarness,
              node: "Alienware",
              cwd: worktreePath,
              env: this.laneEnv,
            },
          );
          pollResult = await pollUntilDone(handle.poll);
          combinedLogs.push(pollResult.output);
          await walkQuotaOrInvalidModelLadder();

          pollResult = await ensurePrForResult(pollResult, decision);
          judgeEval = evaluateJudge(pollResult, decision);
          attempts.push({
            attemptNumber: attempts.length + 1,
            lane: decision.lane,
            modelPickedBy,
            jobClass: decision.job_class,
            decisionHash: decision.task_hash,
            prompt: currentPrompt,
            prUrl: judgeEval.prUrl,
            eyesReportFirstLine: judgeEval.eyesFirstLine,
            quotaError: false,
            passedJudge: judgeEval.passed,
            failureReason: judgeEval.failureReason,
            output: pollResult.output,
            exitCode: pollResult.exitCode,
          });
        }

        void lastPandaFallbackLogLine;
        const rolePickedBy: RolePickerSource = parsed.role ? "ticket" : "lane";
        const roleNameForResult =
          parsed.role?.trim() ||
          parseRoleFromLaneOutput(pollResult.output) ||
          "lane";
        const firstLogLine = `${formatTaskLogFirstLine(decision.lane, modelPickedBy)} | ${formatCodemapStatus(codemapStatus)} | ${formatRoleLogSegment(parsed.role, pollResult.output)}`;
        const bodyLogContent = combinedLogs
          .filter(Boolean)
          .join("\n--- attempt ---\n");
        const sanitizedLogContent = sanitizeDecisionLogText(
          bodyLogContent ? `${firstLogLine}\n${bodyLogContent}` : firstLogLine,
          this.extraSecretsToRedact,
        );

        let prCommentBody: string | null = null;
        let taskFinalPath: string;
        let logFinalPath: string;
        let finalStatus: "done" | "failed" | "busy" | "blocked";
        this.livenessRequeuedTaskIds.delete(parsed.id);

        // The final state of a task comes from its last attempt.
        // If the last attempt (fallback or requeue) exits 0, the task goes to done\ and consecutiveFailures resets to 0.
        // Earlier failed attempts of that same task do not count toward the three-failure stop.
        const effectivePrUrl =
          judgeEval.prUrl ??
          attempts.find((a) => Boolean(a.prUrl))?.prUrl ??
          null;
        const isReviewJob = decision.job_class === "review";
        const isFallbackOrRequeue = quotaFallbackTriggered || requeueCount > 0;
        const lastAttemptExitedZero =
          pollResult.exitCode === 0 ||
          /\b(?:agy|codex-cli|gemini-cli) exit 0\b/i.test(pollResult.output);
        const hadPriorProcessOrQuotaFailure =
          quotaFallbackTriggered ||
          attempts
            .slice(0, -1)
            .some(
              (a) =>
                a.quotaError ||
                (typeof a.exitCode === "number" && a.exitCode !== 0),
            );
        const succeeded =
          (judgeEval.passed && (Boolean(effectivePrUrl) || isReviewJob)) ||
          (isFallbackOrRequeue &&
            lastAttemptExitedZero &&
            (Boolean(effectivePrUrl) ||
              isReviewJob ||
              hadPriorProcessOrQuotaFailure ||
              /\b(?:agy|codex-cli|gemini-cli) exit 0\b/i.test(
                pollResult.output,
              )));

        const blocked = judgeEval.failureReason === PROMPT_BLOCK;
        if (blocked) {
          finalStatus = "blocked";
          taskFinalPath = path.join(folders.blocked, oldestFileName);
          logFinalPath = path.join(folders.blocked, `${parsed.id}.log`);
          fs.renameSync(runningFilePath, taskFinalPath);
          fs.writeFileSync(logFinalPath, `${sanitizedLogContent}\n[runner] ${PROMPT_BLOCK}\n`, "utf8");
          transitions.push("running -> blocked");
        } else if (officialWebWaiting) {
          finalStatus = "busy";
          taskFinalPath = queuedFilePath;
          logFinalPath = path.join(folders.queued, `${parsed.id}.log`);
          fs.renameSync(runningFilePath, taskFinalPath);
          fs.writeFileSync(
            logFinalPath,
            "[web] waiting: official lanes unavailable after quota or failure\n",
            "utf8",
          );
          transitions.push("running -> queued");
        } else if (succeeded) {
          finalStatus = "done";
          const lastAttempt = attempts[attempts.length - 1];
          if (lastAttempt) {
            lastAttempt.passedJudge = true;
            lastAttempt.failureReason = null;
            if (!lastAttempt.prUrl && effectivePrUrl) {
              lastAttempt.prUrl = effectivePrUrl;
            }
          }
          const testSummary = extractTestSummaryFromLog(pollResult.output);
          if (effectivePrUrl && !isReviewJob) {
            prCommentBody = formatRouterPrComment({
              lane: decision.lane,
              node: "Alienware",
              jobClass: decision.job_class,
              reason: decision.reason,
              decisionHash: decision.task_hash,
              testSummary,
              extraSecretsToRedact: this.extraSecretsToRedact,
            });

            // Post router report comment on the PR via gh
            await this.runCommand({
              command: "gh",
              args: ["pr", "comment", effectivePrUrl, "--body", prCommentBody],
              cwd: repoTarget.root,
            });
          }

          taskFinalPath = path.join(folders.done, oldestFileName);
          logFinalPath = path.join(folders.done, `${parsed.id}.log`);
          fs.renameSync(runningFilePath, taskFinalPath);
          fs.writeFileSync(logFinalPath, `${sanitizedLogContent}\n`, "utf8");
          transitions.push("running -> done");
          this.consecutiveFailures = 0;
          this.stoppedUntilFailedCleared = false;
          this.stopFailedClearTimer();
        } else {
          finalStatus = "failed";
          taskFinalPath = path.join(folders.failed, oldestFileName);
          logFinalPath = path.join(folders.failed, `${parsed.id}.log`);
          fs.renameSync(runningFilePath, taskFinalPath);
          fs.writeFileSync(logFinalPath, `${sanitizedLogContent}\n`, "utf8");
          transitions.push("running -> failed");
          this.consecutiveFailures += 1;
          if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
            this.enterStoppedState(folders.failed);
          }
        }

        // Remove the worktree ONLY if the branch was pushed to origin
        const lsRemoteRes = await this.runCommand({
          command: "git",
          args: ["ls-remote", "--heads", "origin", `refs/heads/${branchName}`],
          cwd: repoTarget.root,
        });
        const branchWasPushed =
          lsRemoteRes.exitCode === 0 && lsRemoteRes.stdout.trim().length > 0;
        let worktreeRemoved = false;
        if (branchWasPushed) {
          const rmRes = await this.runCommand({
            command: "git",
            args: ["worktree", "remove", worktreePath, "--force"],
            cwd: repoTarget.root,
          });
          worktreeRemoved = rmRes.exitCode === 0;
        }

        const finalReason = blocked ? PROMPT_BLOCK : officialWebWaiting
          ? "Official web lanes unavailable after quota or failure."
          : succeeded
            ? decision.reason
            : isLivenessRequeue
              ? `${LANE_PROCESS_MISSING_REASON}; ${judgeEval.failureReason ?? "Judge check failed."}`
              : (judgeEval.failureReason ?? "Judge check failed.");

        this.markHarnessIdle(activeHarness, {
          taskId: parsed.id,
          fileName: oldestFileName,
          repo: repoTarget.name,
          lane: decision.lane,
          jobClass: decision.job_class,
          status: finalStatus === "busy" ? "failed" : finalStatus,
          prUrl: effectivePrUrl,
          exitCode: pollResult.exitCode ?? null,
          finishedAt: this.now().toISOString(),
          reason: finalReason,
        });

        return {
          status: finalStatus,
          taskId: parsed.id,
          fileName: oldestFileName,
          repo: repoTarget.name,
          repoRoot: repoTarget.root,
          lane: decision.lane,
          modelPickedBy,
          role: roleNameForResult,
          rolePickedBy,
          jobClass: decision.job_class,
          decisionHash: decision.task_hash,
          reason: finalReason,
          prUrl: effectivePrUrl,
          prCommentBody,
          requeued: requeueCount > 0,
          requeueCount,
          quotaFallbackTriggered,
          forcedLaneRequested: parsed.forcedModel ?? parsed.forcedLane,
          forcedLaneHonoured,
          worktreePath,
          branchName,
          baseBranch: configuredBase,
          worktreeRemoved,
          taskFinalPath,
          logFinalPath,
          transitions,
          attempts,
        };
      } finally {
        this.activeRepos.delete(repoTarget.name);
      }
    } finally {
      this.activeHarnesses.delete(activeHarness);
      this.activeTaskFiles.delete(oldestFileName);
      const currentEntry = this.harnessNowEntries.get(activeHarness);
      if (currentEntry?.status === "running") {
        this.markHarnessIdle(activeHarness);
      }
    }
  }
}

/**
 * Helper for creating a mock CommandRunner in tests (simulating gh auth, git worktree, gh pr comment, git ls-remote).
 */
export function createMockInboxCommandRunner(options?: {
  ghSignedIn?: boolean;
  /** Login `gh api user` reports (default: the expected owner in ops/router/repos.json). */
  ghLogin?: string;
  branchPushed?: boolean | ((branchName: string) => boolean);
  /** Whether an agy child process is running under the runner (for lane liveness tests). */
  agyChildProcessRunning?: boolean | (() => boolean);
  onCommand?: (req: CommandExecRequest) => void;
  /** Answers a command before the defaults do; return undefined to fall through. */
  respond?: (req: CommandExecRequest) => CommandExecResult | undefined;
}): {
  runner: CommandRunner;
  commands: CommandExecRequest[];
} {
  const commands: CommandExecRequest[] = [];
  const ghSignedIn = options?.ghSignedIn ?? true;
  const ghLogin = options?.ghLogin ?? loadRepoMap().expectedOwner;

  const runner: CommandRunner = async (
    req: CommandExecRequest,
  ): Promise<CommandExecResult> => {
    commands.push(req);
    options?.onCommand?.(req);

    const custom = options?.respond?.(req);
    if (custom) return custom;

    if (
      (req.command === "powershell.exe" &&
        req.args.some((a) => a.includes("Win32_Process"))) ||
      (req.command === "ps" && req.args.includes("--ppid"))
    ) {
      const alive =
        typeof options?.agyChildProcessRunning === "function"
          ? options.agyChildProcessRunning()
          : Boolean(options?.agyChildProcessRunning);
      return {
        exitCode: 0,
        stdout: alive ? "agy.exe\n" : "",
        stderr: "",
      };
    }

    if (
      req.command === "gh" &&
      req.args[0] === "api" &&
      req.args[1] === "user"
    ) {
      return ghSignedIn
        ? { exitCode: 0, stdout: `${ghLogin}\n`, stderr: "" }
        : {
            exitCode: 1,
            stdout: "",
            stderr: "You are not logged into any GitHub hosts.",
          };
    }

    if (
      req.command === "gh" &&
      req.args[0] === "auth" &&
      req.args[1] === "status"
    ) {
      return ghSignedIn
        ? { exitCode: 0, stdout: "Logged in to github.com", stderr: "" }
        : {
            exitCode: 1,
            stdout: "",
            stderr: "You are not logged into any GitHub hosts.",
          };
    }

    if (req.command === "git" && req.args[0] === "ls-remote") {
      const refArg = req.args[3] ?? "";
      const branchName = refArg.replace(/^refs\/heads\//, "");
      const pushed =
        typeof options?.branchPushed === "function"
          ? options.branchPushed(branchName)
          : (options?.branchPushed ?? true);
      return {
        exitCode: 0,
        stdout: pushed ? `deadbeef1234567890\trefs/heads/${branchName}\n` : "",
        stderr: "",
      };
    }

    return { exitCode: 0, stdout: "ok", stderr: "" };
  };

  return { runner, commands };
}

export interface InboxSupervisorOptions {
  /** Single runner invocation returning an exit code (and optional stop signal for testing). */
  runOnce: () => Promise<{ exitCode: number; stop?: boolean }>;
  /** Delay between restart attempts in milliseconds (default: 5000). */
  restartDelayMs?: number;
  /** Maximum number of restarts before returning (default: Infinity for continuous daemon supervision). */
  maxRestarts?: number;
  /** Sleep implementation (injectable for deterministic tests). */
  sleep?: (ms: number) => Promise<void>;
  /** Callback invoked whenever the runner throws or exits and is about to be restarted. */
  onRestart?: (errorOrReason: unknown, restartAttempt: number) => void;
}

/**
 * Supervising restart loop: brings the inbox runner back if its iteration throws an unhandled error
 * or exits unexpectedly, so the wheel never stays dead when the scheduled task is idle.
 */
export async function runInboxRunnerWithRestart(
  options: InboxSupervisorOptions,
): Promise<void> {
  const restartDelayMs = options.restartDelayMs ?? 5_000;
  const maxRestarts = options.maxRestarts ?? Number.POSITIVE_INFINITY;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let restarts = 0;
  while (true) {
    try {
      const res = await options.runOnce();
      if (res.stop) {
        return;
      }
      throw new Error(`runner exited with code ${res.exitCode}`);
    } catch (err) {
      restarts += 1;
      options.onRestart?.(err, restarts);
      if (restarts > maxRestarts) {
        return;
      }
      await sleep(restartDelayMs);
    }
  }
}

// CLI entrypoint when invoked directly (e.g. by DreamRouterInbox scheduled task)
const isMainModule =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMainModule) {
  const once = process.argv.includes("--once");
  const intervalIdx = process.argv.indexOf("--interval-ms");
  const intervalMs =
    intervalIdx >= 0 && process.argv[intervalIdx + 1]
      ? Math.max(1000, Number(process.argv[intervalIdx + 1]) || 15_000)
      : 15_000;

  const writeSanitizedError = (err: unknown): void => {
    process.stderr.write(
      `${sanitizeDecisionLogText(err instanceof Error ? err.message : String(err))}\n`,
    );
  };

  const runner = new InboxRunner();
  let fixPollRunning = false;
  const pollFixIssues = async () => {
    if (fixPollRunning) return;
    fixPollRunning = true;
    try {
      await pollFixRequests({ kitchenDir: path.dirname(DEFAULT_INBOX_DIR), repoRoot: DEFAULT_REPO_ROOT,
        run: (req) => defaultCommandRunner({ ...req, env: scrubLaneEnv(process.env, resolveRunnerGhConfigDir(process.env)) }) });
    } catch (err) { writeSanitizedError(err); }
    finally { fixPollRunning = false; }
  };
  void pollFixIssues();
  if (!once) setInterval(() => { void pollFixIssues(); }, 5 * 60_000);
  if (once) {
    runner.tick().catch((err) => {
      writeSanitizedError(err);
      process.exitCode = 1;
    });
  } else {
    process.on("uncaughtException", (err) => {
      writeSanitizedError(err);
    });
    process.on("unhandledRejection", (reason) => {
      writeSanitizedError(reason);
    });

    let timer: NodeJS.Timeout | null = null;
    const scheduleNext = (delayMs: number) => {
      timer = setTimeout(async () => {
        try {
          const res = await runner.tick();
          const nextDelay =
            res.status === "stopped-three-failures"
              ? InboxRunner.STOPPED_POLL_INTERVAL_MS
              : intervalMs;
          scheduleNext(nextDelay);
        } catch (err) {
          writeSanitizedError(err);
          scheduleNext(intervalMs);
        }
      }, delayMs);
    };
    scheduleNext(0);
  }
}
