import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_DECISIONS_LOG_PATH,
  type DispatchAdapter,
  type DispatchHandle,
  type DispatchJobInput,
  parsePrUrlFromOutput,
  readDecisionLog,
} from "./dream-task-router.ts";
import {
  createMockInboxCommandRunner,
  DEFAULT_INBOX_CONFIG_PATH,
  DEFAULT_REPO_ROOT,
  ensureInboxFolders,
  hasConsentPrompt,
  InboxRunner,
  loadRepoMap,
  parseInboxTaskFile,
  prependCookbookRulesToTask,
  readBaseBranchFromConfig,
  resolveRepoTarget,
} from "./inbox-runner.ts";

test("Inbox format doc (ops/router/INBOX.md) and base config line", () => {
  assert.ok(
    fs.existsSync(DEFAULT_INBOX_CONFIG_PATH),
    "ops/router/INBOX.md must exist",
  );
  const docText = fs.readFileSync(DEFAULT_INBOX_CONFIG_PATH, "utf8");
  assert.ok(
    docText.includes("%USERPROFILE%\\antigravity\\.fable-kitchen\\inbox\\"),
  );
  assert.ok(docText.includes("queued"));
  assert.ok(docText.includes("running"));
  assert.ok(docText.includes("done"));
  assert.ok(docText.includes("failed"));
  assert.equal(
    readBaseBranchFromConfig(DEFAULT_INBOX_CONFIG_PATH),
    "origin/main",
  );
  assert.equal(readBaseBranchFromConfig("base: main\n"), "main");
});

test("Inbox Item 5a: a task flows queued to done with a PR (oldest first, worktree created, cookbook rules prepended, PR comment posted, worktree removed only if pushed)", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jev-inbox-done-"));
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const decisionsLogPath = path.join(tmpRoot, "decisions.log");
    const folders = ensureInboxFolders(inboxDir);

    // Drop two task files with different mtimes so oldest is picked first
    const olderTaskPath = path.join(folders.queued, "01-shader-water.md");
    const newerTaskPath = path.join(folders.queued, "02-later-task.md");

    fs.writeFileSync(
      olderTaskPath,
      [
        "# Optimize WebGPU water shader",
        "repo: dream-online",
        "",
        "Optimize WebGPU ocean shader in src/shaders/water.wgsl and run unit tests.",
      ].join("\n"),
      "utf8",
    );
    const oldTime = new Date("2026-11-04T01:00:00Z");
    fs.utimesSync(olderTaskPath, oldTime, oldTime);

    fs.writeFileSync(
      newerTaskPath,
      [
        "# Unpushed branch task",
        "",
        "Optimize WebGPU mesh raycast in src/shaders/mesh.wgsl.",
      ].join("\n"),
      "utf8",
    );
    const newTime = new Date("2026-11-04T02:00:00Z");
    fs.utimesSync(newerTaskPath, newTime, newTime);

    const dispatchedInputs: DispatchJobInput[] = [];
    const mockAdapter: DispatchAdapter = {
      name: "agy",
      async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
        dispatchedInputs.push(input);
        const prNumber = dispatchedInputs.length === 1 ? 101 : 102;
        const output = [
          "Running tests...",
          "ℹ tests 124",
          "ℹ pass 124",
          "ℹ fail 0",
          `Opened pull request https://github.com/Trollz1004/dream-online/pull/${prNumber}`,
        ].join("\n");
        return {
          jobId: input.jobId ?? "mock-job",
          adapter: "agy",
          lane: input.lane,
          harness: "agy",
          promptPath: path.join(tmpRoot, `${input.jobId ?? "job"}.txt`),
          sanitizedPrompt: input.prompt,
          mode: "headless-cli",
          httpSessionSupported: false,
          note: "mock agy run with PR",
          poll: async () => ({
            done: true,
            prUrl: parsePrUrlFromOutput(output),
            output,
            exitCode: 0,
          }),
        };
      },
    };

    // First task's branch is pushed -> worktree removed; second task's branch is NOT pushed -> worktree kept
    const { runner: cmdRunner, commands } = createMockInboxCommandRunner({
      ghSignedIn: true,
      branchPushed: (branch) => branch === "ai/inbox/01-shader-water",
    });

    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mockAdapter,
      commandRunner: cmdRunner,
      now: () => new Date("2026-11-04T03:00:00Z"),
    });

    // Tick 1: picks 01-shader-water.md (oldest)
    const tick1 = await inboxRunner.tick();
    assert.equal(tick1.status, "done");
    assert.equal(tick1.taskId, "01-shader-water");
    assert.equal(tick1.jobClass, "engine");
    assert.equal(tick1.lane, "gemini-pro-orchestrator-argon");
    assert.equal(
      tick1.prUrl,
      "https://github.com/Trollz1004/dream-online/pull/101",
    );
    assert.equal(tick1.branchName, "ai/inbox/01-shader-water");
    assert.equal(tick1.baseBranch, "origin/main");
    assert.equal(
      tick1.worktreePath,
      path.join(worktreeParentDir, "DREAM-Engine-wt-inbox-01-shader-water"),
    );
    assert.equal(tick1.worktreeRemoved, true);
    assert.deepEqual(tick1.transitions, [
      "queued -> running",
      "running -> done",
    ]);

    // Verify task file and log moved to done/
    assert.ok(fs.existsSync(path.join(folders.done, "01-shader-water.md")));
    assert.ok(fs.existsSync(path.join(folders.done, "01-shader-water.log")));
    assert.ok(!fs.existsSync(path.join(folders.queued, "01-shader-water.md")));
    assert.ok(!fs.existsSync(path.join(folders.running, "01-shader-water.md")));

    // Verify cookbook common rules were prepended to the dispatched prompt
    assert.equal(dispatchedInputs.length, 1);
    const promptSent = dispatchedInputs[0].prompt;
    assert.ok(promptSent.includes("PR only:"));
    assert.ok(promptSent.includes("No user folder names:"));
    assert.ok(promptSent.includes("No secrets:"));
    assert.ok(promptSent.includes("Proof pasted:"));
    assert.ok(promptSent.includes("Obsidian note:"));

    // Verify PR comment format and gh pr comment command
    assert.ok(tick1.prCommentBody);
    const commentLines = tick1.prCommentBody!.split("\n");
    assert.equal(
      commentLines[0],
      "Router report: gemini-pro-orchestrator-argon on Alienware",
    );
    assert.ok(
      tick1.prCommentBody!.includes("Lane: gemini-pro-orchestrator-argon"),
    );
    assert.ok(tick1.prCommentBody!.includes("Job class: engine"));
    assert.ok(
      tick1.prCommentBody!.includes(`Decision hash: ${tick1.decisionHash}`),
    );
    assert.ok(
      tick1.prCommentBody!.includes("ℹ tests 124 | ℹ pass 124 | ℹ fail 0"),
    );

    const prCommentCmd = commands.find(
      (c) =>
        c.command === "gh" && c.args[0] === "pr" && c.args[1] === "comment",
    );
    assert.ok(prCommentCmd, "Expected gh pr comment to be called");
    assert.equal(
      prCommentCmd!.args[2],
      "https://github.com/Trollz1004/dream-online/pull/101",
    );

    // Tick 2: picks 02-later-task.md whose branch was NOT pushed -> worktree is NOT removed
    const tick2 = await inboxRunner.tick();
    assert.equal(tick2.status, "done");
    assert.equal(tick2.taskId, "02-later-task");
    assert.equal(tick2.worktreeRemoved, false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Inbox Item 5b: a task without a PR is re-queued once then failed", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jev-inbox-nopr-"));
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const decisionsLogPath = path.join(tmpRoot, "decisions.log");
    const folders = ensureInboxFolders(inboxDir);

    fs.writeFileSync(
      path.join(folders.queued, "missing-pr-task.md"),
      [
        "# Add inventory handler",
        "",
        "Implement CRUD endpoints in src/api/inventory.ts.",
      ].join("\n"),
      "utf8",
    );

    const seenPrompts: string[] = [];
    const mockNoPrAdapter: DispatchAdapter = {
      name: "agy",
      async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
        seenPrompts.push(input.prompt);
        return {
          jobId: input.jobId ?? `attempt-${seenPrompts.length}`,
          adapter: "agy",
          lane: input.lane,
          harness: "agy",
          promptPath: path.join(tmpRoot, `prompt-${seenPrompts.length}.txt`),
          sanitizedPrompt: input.prompt,
          mode: "headless-cli",
          httpSessionSupported: false,
          note: "mock without PR URL",
          poll: async () => ({
            done: true,
            prUrl: null,
            output: `Attempt ${seenPrompts.length} finished edits without opening a PR.`,
            exitCode: 0,
          }),
        };
      },
    };

    const { runner: cmdRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mockNoPrAdapter,
      commandRunner: cmdRunner,
      now: () => new Date("2026-11-04T03:10:00Z"),
    });

    const result = await inboxRunner.tick();
    assert.equal(result.status, "failed");
    assert.equal(result.requeued, true);
    assert.equal(result.requeueCount, 1);
    assert.equal(result.attempts.length, 2);
    assert.equal(seenPrompts.length, 2);
    assert.ok(seenPrompts[1].includes("[Re-queued after failure:"));
    assert.ok(seenPrompts[1].includes("missing PR URL in lane output"));
    assert.deepEqual(result.transitions, [
      "queued -> running",
      "running -> queued (re-queue 1)",
      "queued -> running (re-queue 1)",
      "running -> failed",
    ]);

    // Task file and log are in failed/ beside each other
    assert.ok(fs.existsSync(path.join(folders.failed, "missing-pr-task.md")));
    assert.ok(fs.existsSync(path.join(folders.failed, "missing-pr-task.log")));
    assert.ok(!fs.existsSync(path.join(folders.queued, "missing-pr-task.md")));
    assert.ok(!fs.existsSync(path.join(folders.running, "missing-pr-task.md")));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Inbox Item 5c: a forced lane that does not exist falls back to profiling, while a valid forced lane in lanes.json is honoured", async () => {
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-forced-lane-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const decisionsLogPath = path.join(tmpRoot, "decisions.log");
    const folders = ensureInboxFolders(inboxDir);

    // Task 1: invalid forced lane -> falls back to profiling (engine -> gemini-pro-orchestrator-argon)
    const invalidTaskPath = path.join(folders.queued, "01-invalid-lane.md");
    fs.writeFileSync(
      invalidTaskPath,
      [
        "# Shader task with nonexistent forced lane",
        "lane: nonexistent-model-999",
        "",
        "Optimize WebGPU shader in src/shaders/sky.wgsl.",
      ].join("\n"),
      "utf8",
    );
    const t1Time = new Date("2026-11-04T01:00:00Z");
    fs.utimesSync(invalidTaskPath, t1Time, t1Time);

    // Task 2: valid forced lane in lanes.json (gemini-4-hydrogen-low) -> honoured
    const validTaskPath = path.join(folders.queued, "02-valid-lane.md");
    fs.writeFileSync(
      validTaskPath,
      [
        "# Bulk task with valid forced Flash lane",
        "lane: gemini-4-hydrogen-low",
        "",
        "Implement CRUD endpoints across src/api/profile.ts.",
      ].join("\n"),
      "utf8",
    );
    const t2Time = new Date("2026-11-04T02:00:00Z");
    fs.utimesSync(validTaskPath, t2Time, t2Time);

    const mockAdapter: DispatchAdapter = {
      name: "agy",
      async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
        const output = `Opened PR https://github.com/Trollz1004/dream-online/pull/110 on ${input.lane}`;
        return {
          jobId: input.jobId ?? "mock-forced",
          adapter: "agy",
          lane: input.lane,
          harness: "agy",
          promptPath: path.join(tmpRoot, "prompt.txt"),
          sanitizedPrompt: input.prompt,
          mode: "headless-cli",
          httpSessionSupported: false,
          note: "mock forced lane test",
          poll: async () => ({
            done: true,
            prUrl: parsePrUrlFromOutput(output),
            output,
            exitCode: 0,
          }),
        };
      },
    };

    const { runner: cmdRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mockAdapter,
      commandRunner: cmdRunner,
      now: () => new Date("2026-11-04T03:20:00Z"),
    });

    // Tick 1: nonexistent-model-999 is not in lanes.json -> falls back to profiling (engine -> gemini-pro-orchestrator-argon)
    const res1 = await inboxRunner.tick();
    assert.equal(res1.status, "done");
    assert.equal(res1.forcedLaneRequested, "nonexistent-model-999");
    assert.equal(res1.forcedLaneHonoured, false);
    assert.equal(res1.jobClass, "engine");
    assert.equal(res1.lane, "gemini-pro-orchestrator-argon");

    // Tick 2: gemini-4-hydrogen-low exists in lanes.json -> honoured even though task profiles as code-bulk
    const res2 = await inboxRunner.tick();
    assert.equal(res2.status, "done");
    assert.equal(res2.forcedLaneRequested, "gemini-4-hydrogen-low");
    assert.equal(res2.forcedLaneHonoured, true);
    assert.equal(res2.jobClass, "code-bulk");
    assert.equal(res2.lane, "gemini-4-hydrogen-low");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Inbox Item 5d: a 429 marks the lane cold through the core and retries on the fallback lane", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jev-inbox-429-"));
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const decisionsLogPath = path.join(tmpRoot, "decisions.log");
    const folders = ensureInboxFolders(inboxDir);

    fs.writeFileSync(
      path.join(folders.queued, "deadlock-fix.md"),
      [
        "# Fix concurrency deadlock",
        "",
        "Fix race condition and concurrency deadlock in distributed state machine.",
      ].join("\n"),
      "utf8",
    );

    const lanesCalled: string[] = [];
    const mock429Adapter: DispatchAdapter = {
      name: "agy",
      async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
        lanesCalled.push(input.lane);
        const isFirstClaudeAttempt = input.lane === "claude-opus-5-5";
        const output = isFirstClaudeAttempt
          ? "Error: HTTP 429 Too Many Requests: quota exceeded for 5 hours"
          : "ℹ tests 124\nℹ pass 124\nOpened PR https://github.com/Trollz1004/dream-online/pull/125";
        return {
          jobId: input.jobId ?? `job-${lanesCalled.length}`,
          adapter: "agy",
          lane: input.lane,
          harness: "agy",
          promptPath: path.join(tmpRoot, `job-${lanesCalled.length}.txt`),
          sanitizedPrompt: input.prompt,
          mode: "headless-cli",
          httpSessionSupported: false,
          note: "mock 429 then fallback",
          poll: async () => ({
            done: true,
            prUrl: parsePrUrlFromOutput(output),
            output,
            exitCode: isFirstClaudeAttempt ? 1 : 0,
          }),
        };
      },
    };

    const now = new Date("2026-11-04T03:30:00Z");
    const { runner: cmdRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mock429Adapter,
      commandRunner: cmdRunner,
      now: () => now,
    });

    const result = await inboxRunner.tick();
    assert.equal(result.status, "done");
    assert.equal(result.quotaFallbackTriggered, true);
    assert.deepEqual(lanesCalled, ["claude-opus-5-5", "gemini-4-carbon"]);
    assert.equal(result.lane, "gemini-4-carbon");
    assert.equal(
      result.prUrl,
      "https://github.com/Trollz1004/dream-online/pull/125",
    );
    assert.ok(
      result.prCommentBody?.startsWith(
        "Router report: gemini-4-carbon on Alienware",
      ),
    );

    // Verify core marked claude-opus-5-5 (and shared agy-claude lane claude-sonnet-5-5) cold
    assert.equal(
      inboxRunner.getRouter().isLaneCold("claude-opus-5-5", now),
      true,
    );
    assert.equal(
      inboxRunner.getRouter().isLaneCold("claude-sonnet-5-5", now),
      true,
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Inbox Item 5e: the three-failure stop halts after three consecutive failures until a human clears failed/", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jev-inbox-3fail-"));
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const decisionsLogPath = path.join(tmpRoot, "decisions.log");
    const folders = ensureInboxFolders(inboxDir);

    for (let i = 1; i <= 4; i += 1) {
      const p = path.join(folders.queued, `0${i}-task.md`);
      fs.writeFileSync(
        p,
        `# Task ${i}\n\nImplement endpoint ${i} in src/api/item${i}.ts.`,
        "utf8",
      );
      const t = new Date(Date.UTC(2026, 10, 4, 1, i, 0));
      fs.utimesSync(p, t, t);
    }

    let shouldSucceed = false;
    const mockAdapter: DispatchAdapter = {
      name: "agy",
      async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
        const output = shouldSucceed
          ? "Opened PR https://github.com/Trollz1004/dream-online/pull/140"
          : "Completed without opening a PR.";
        return {
          jobId: input.jobId ?? "mock-3fail",
          adapter: "agy",
          lane: input.lane,
          harness: "agy",
          promptPath: path.join(tmpRoot, "prompt.txt"),
          sanitizedPrompt: input.prompt,
          mode: "headless-cli",
          httpSessionSupported: false,
          note: "mock 3-failure stop test",
          poll: async () => ({
            done: true,
            prUrl: parsePrUrlFromOutput(output),
            output,
            exitCode: shouldSucceed ? 0 : 1,
          }),
        };
      },
    };

    const { runner: cmdRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mockAdapter,
      commandRunner: cmdRunner,
      now: () => new Date("2026-11-04T03:40:00Z"),
    });

    const r1 = await inboxRunner.tick();
    const r2 = await inboxRunner.tick();
    const r3 = await inboxRunner.tick();
    assert.equal(r1.status, "failed");
    assert.equal(r2.status, "failed");
    assert.equal(r3.status, "failed");
    assert.equal(inboxRunner.getConsecutiveFailures(), 3);

    // 4th tick must stop without picking up 04-task.md
    assert.equal(InboxRunner.STOPPED_POLL_INTERVAL_MS, 60_000);
    const r4Stopped = await inboxRunner.tick();
    assert.equal(r4Stopped.status, "stopped-three-failures");
    assert.ok(fs.existsSync(path.join(folders.queued, "04-task.md")));
    assert.equal(inboxRunner.isStopped(), true);

    // Verify line written to decisions.log
    const logged = readDecisionLog(decisionsLogPath);
    const stoppedRecord = logged.find((r) => r.reason.includes("stopped:"));
    assert.ok(stoppedRecord, "decisions.log carries the stopped entry");
    assert.ok(stoppedRecord.reason.includes("01-task.md"));
    assert.ok(stoppedRecord.reason.includes("02-task.md"));
    assert.ok(stoppedRecord.reason.includes("03-task.md"));
    assert.ok(stoppedRecord.reason.includes("failed-cleared"));

    // Verify line written to runner-restart.log
    assert.ok(fs.existsSync(inboxRunner.getRunnerRestartLogPath()));
    const restartLog = fs.readFileSync(
      inboxRunner.getRunnerRestartLogPath(),
      "utf8",
    );
    assert.ok(restartLog.includes("runner stopped: 3 failures in failed"));
    assert.ok(restartLog.includes("01-task.md"));
    assert.ok(restartLog.includes("02-task.md"));
    assert.ok(restartLog.includes("03-task.md"));
    assert.ok(restartLog.includes("failed-cleared"));

    // Moving 1 file to failed-cleared/ leaves 2 in failed/ (< 3) -> resumes on its own without restart
    const failedClearedDir = path.join(inboxDir, "failed-cleared");
    fs.mkdirSync(failedClearedDir, { recursive: true });
    fs.renameSync(
      path.join(folders.failed, "01-task.md"),
      path.join(failedClearedDir, "01-task.md"),
    );
    shouldSucceed = true;

    const r4Resumed = await inboxRunner.tick();
    assert.equal(r4Resumed.status, "done");
    assert.equal(r4Resumed.taskId, "04-task");
    assert.ok(fs.existsSync(path.join(folders.done, "04-task.md")));
    assert.equal(inboxRunner.isStopped(), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("router: a requeue that exits 0 lands in done, and earlier failed attempts do not count toward the three-failure stop", async () => {
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-requeue-done-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const decisionsLogPath = path.join(tmpRoot, "decisions.log");
    const folders = ensureInboxFolders(inboxDir);

    const t1 = path.join(folders.queued, "01-prior-fail.md");
    const t2 = path.join(folders.queued, "02-prior-fail.md");
    const t3 = path.join(folders.queued, "03-requeued-task.md");
    fs.writeFileSync(
      t1,
      "# Prior fail 1\n\nImplement item 1 in src/api/a.ts.",
      "utf8",
    );
    fs.writeFileSync(
      t2,
      "# Prior fail 2\n\nImplement item 2 in src/api/b.ts.",
      "utf8",
    );
    fs.writeFileSync(
      t3,
      [
        "# Phone fixes",
        "lane: design-visual",
        "repo: dream-online",
        "",
        "Fix phone header and run Eyes gate.",
      ].join("\n"),
      "utf8",
    );
    fs.utimesSync(
      t1,
      new Date("2026-11-08T19:01:00Z"),
      new Date("2026-11-08T19:01:00Z"),
    );
    fs.utimesSync(
      t2,
      new Date("2026-11-08T19:02:00Z"),
      new Date("2026-11-08T19:02:00Z"),
    );
    fs.utimesSync(
      t3,
      new Date("2026-11-08T19:03:00Z"),
      new Date("2026-11-08T19:03:00Z"),
    );

    let requeuedTaskAttempt = 0;
    const mockAdapter: DispatchAdapter = {
      name: "agy",
      async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
        const isRequeuedTask = (input.jobId ?? "").startsWith(
          "03-requeued-task",
        );
        if (!isRequeuedTask) {
          return {
            jobId: input.jobId ?? "mock-fail",
            adapter: "agy",
            lane: input.lane,
            harness: "agy",
            promptPath: path.join(tmpRoot, `${input.jobId ?? "fail"}.txt`),
            sanitizedPrompt: input.prompt,
            mode: "headless-cli",
            httpSessionSupported: false,
            note: "mock prior failure",
            poll: async () => ({
              done: true,
              prUrl: null,
              output: "Failed without opening a PR.",
              exitCode: 1,
            }),
          };
        }

        requeuedTaskAttempt += 1;
        // Attempt 1: hits agy Claude quota (exit 3)
        // Attempt 2 (fallback): times out (exit 1)
        // Attempt 3 (requeue-1): finishes cleanly on gemini-4-argon (exit 0, PR #362)
        let output: string;
        let exitCode: number;
        if (requeuedTaskAttempt === 1) {
          output =
            'AGY_ERROR: {"short_error":"RESOURCE_EXHAUSTED (code 429): Individual quota reached."}\nagy exit 3 at 2026-11-08T23:53:03.422Z';
          exitCode = 3;
        } else if (requeuedTaskAttempt === 2) {
          output =
            "started 2026-11-08T23:53:03.438Z\nagy exit 1 at 2026-11-09T00:13:03.515Z";
          exitCode = 1;
        } else {
          output = [
            "- **Pull Request**: https://github.com/Trollz1004/dream-online/pull/362",
            "- **Eyes gate (`--spec docs/house/HOUSE-MOTION-RULE.md`)**: `PASS · Eyes gate v1.1 · average 4.71 of 5 · lowest 3 (Layout match) · requeued-task`",
            "agy exit 0 at 2026-11-09T00:30:50.433Z",
          ].join("\n");
          exitCode = 0;
        }

        return {
          jobId: input.jobId ?? `mock-${requeuedTaskAttempt}`,
          adapter: "agy",
          lane: input.lane,
          harness: "agy",
          promptPath: path.join(tmpRoot, `prompt-${requeuedTaskAttempt}.txt`),
          sanitizedPrompt: input.prompt,
          mode: "headless-cli",
          httpSessionSupported: false,
          note: "mock requeue success test",
          poll: async () => ({
            done: true,
            prUrl: parsePrUrlFromOutput(output),
            output,
            exitCode,
          }),
        };
      },
    };

    const { runner: cmdRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mockAdapter,
      commandRunner: cmdRunner,
      now: () => new Date("2026-11-08T20:00:00Z"),
    });

    const fail1 = await inboxRunner.tick();
    const fail2 = await inboxRunner.tick();
    assert.equal(fail1.status, "failed");
    assert.equal(fail2.status, "failed");
    assert.equal(inboxRunner.getConsecutiveFailures(), 2);

    const result = await inboxRunner.tick();
    assert.equal(result.status, "done");
    assert.equal(result.taskId, "03-requeued-task");
    assert.equal(result.quotaFallbackTriggered, true);
    assert.equal(result.requeued, true);
    assert.equal(result.requeueCount, 1);
    assert.equal(result.attempts.length, 3);
    assert.equal(
      result.prUrl,
      "https://github.com/Trollz1004/dream-online/pull/362",
    );
    assert.equal(inboxRunner.getConsecutiveFailures(), 0);
    assert.equal(inboxRunner.isStopped(), false);

    assert.ok(fs.existsSync(path.join(folders.done, "03-requeued-task.md")));
    assert.ok(fs.existsSync(path.join(folders.done, "03-requeued-task.log")));
    assert.ok(!fs.existsSync(path.join(folders.failed, "03-requeued-task.md")));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Inbox Item 3 & 4: Safety gates (refuses OneDrive inbox, refuses when gh is not signed in, redacts decisions.log, and registration scripts exist)", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jev-inbox-safety-"));
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const decisionsLogPath = path.join(tmpRoot, "decisions.log");
    const folders = ensureInboxFolders(inboxDir);

    // 1. Refuses task file that names a path under OneDrive as its inbox
    const badOneDriveTask = path.join(folders.queued, "onedrive-task.md");
    const fakeSecret = ["sk", "inboxsecret99999999999"].join("-");
    fs.writeFileSync(
      badOneDriveTask,
      [
        "# Bad OneDrive inbox task",
        "inbox: %USERPROFILE%\\OneDrive\\claude-to-claude\\inbox",
        "",
        `Use token=${fakeSecret} and read from OneDrive inbox.`,
      ].join("\n"),
      "utf8",
    );

    const mockAdapter: DispatchAdapter = {
      name: "agy",
      async dispatch(): Promise<DispatchHandle> {
        throw new Error("Adapter must never be called for refused tasks");
      },
    };

    // First test gh not signed in: leaves task in queued/
    const { runner: unsignedGhRunner } = createMockInboxCommandRunner({
      ghSignedIn: false,
    });
    const runnerUnsigned = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mockAdapter,
      commandRunner: unsignedGhRunner,
    });
    const ghRefused = await runnerUnsigned.tick();
    assert.equal(ghRefused.status, "refused-gh-auth");
    assert.ok(
      fs.existsSync(badOneDriveTask),
      "Task must remain in queued/ when gh is not signed in",
    );

    // Now test with gh signed in: refuses the task naming OneDrive as its inbox
    const { runner: signedGhRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const runnerSigned = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath,
      adapter: mockAdapter,
      commandRunner: signedGhRunner,
      extraSecretsToRedact: [fakeSecret],
    });
    const oneDriveRefused = await runnerSigned.tick();
    assert.equal(oneDriveRefused.status, "refused-onedrive-inbox");
    assert.ok(fs.existsSync(path.join(folders.failed, "onedrive-task.md")));

    // Verify decisions.log has both safety records and no secret leaked
    const logged = readDecisionLog(decisionsLogPath);
    assert.equal(logged.length, 2);
    const rawLog = fs.readFileSync(decisionsLogPath, "utf8");
    assert.ok(!rawLog.includes(fakeSecret));

    // Also verify default decisionsLogPath writes to ops/router/decisions.log with redaction
    fs.writeFileSync(
      path.join(folders.queued, "default-log-check.md"),
      "# Default log check\n\nCheck default decisions.log.",
      "utf8",
    );
    const defaultRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      adapter: mockAdapter,
      commandRunner: unsignedGhRunner,
    });
    const defaultRefused = await defaultRunner.tick();
    assert.equal(defaultRefused.status, "refused-gh-auth");
    assert.ok(fs.existsSync(DEFAULT_DECISIONS_LOG_PATH));

    // Verify ops/node/register-inbox-runner.ps1 and ops/node/unregister-inbox-runner.ps1 exist and configure DreamRouterInbox hidden
    const regScriptPath = path.resolve(
      path.dirname(DEFAULT_INBOX_CONFIG_PATH),
      "..",
      "node",
      "register-inbox-runner.ps1",
    );
    const unregScriptPath = path.resolve(
      path.dirname(DEFAULT_INBOX_CONFIG_PATH),
      "..",
      "node",
      "unregister-inbox-runner.ps1",
    );
    assert.ok(fs.existsSync(regScriptPath));
    assert.ok(fs.existsSync(unregScriptPath));
    const regText = fs.readFileSync(regScriptPath, "utf8");
    assert.ok(regText.includes("DreamRouterInbox"));
    assert.ok(regText.includes("-AtLogOn"));
    assert.ok(regText.includes("-WindowStyle Hidden"));
    assert.ok(regText.includes("-Hidden"));
    assert.ok(regText.includes("[switch]$Apply"));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

function resolvePowerShell(): string | null {
  const probeEnv: NodeJS.ProcessEnv = {
    ...process.env,
    XDG_CACHE_HOME: path.join(os.tmpdir(), "dream-pwsh-probe-cache"),
  };
  for (const exe of ["pwsh", "powershell.exe", "powershell"]) {
    try {
      const probe = spawnSync(exe, ["-NoProfile", "-Command", "exit 0"], {
        env: probeEnv,
        stdio: "ignore",
        windowsHide: true,
      });
      if (!probe.error && probe.status === 0) {
        return exe;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

test("Inbox runner registration scripts dry-run by default without -Apply under temp HOME", (t) => {
  const psCandidate = resolvePowerShell();
  if (!psCandidate) {
    t.skip("PowerShell not available on this runner");
    return;
  }

  const isWindows = process.platform === "win32";

  const regScriptPath = path.resolve(
    path.dirname(DEFAULT_INBOX_CONFIG_PATH),
    "..",
    "node",
    "register-inbox-runner.ps1",
  );
  const unregScriptPath = path.resolve(
    path.dirname(DEFAULT_INBOX_CONFIG_PATH),
    "..",
    "node",
    "unregister-inbox-runner.ps1",
  );

  assert.ok(
    fs.existsSync(regScriptPath),
    "register-inbox-runner.ps1 must exist",
  );
  assert.ok(
    fs.existsSync(unregScriptPath),
    "unregister-inbox-runner.ps1 must exist",
  );

  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "jev-ps-dryrun-"));
  try {
    const customEnv: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: tmpHome,
      USERPROFILE: tmpHome,
      XDG_CACHE_HOME: path.join(tmpHome, ".cache"),
      LOCALAPPDATA: path.join(tmpHome, "AppData", "Local"),
      APPDATA: path.join(tmpHome, "AppData", "Roaming"),
    };

    // Snapshot the DreamRouterInbox definition (Get-ScheduledTask XML) before the dry runs; the real task
    // may be registered on this machine, so the test compares before and after instead of expecting it absent.
    const readTaskDefinition = (): string => {
      const probe = spawnSync(
        psCandidate,
        [
          "-NoProfile",
          "-ExecutionPolicy",
          "Bypass",
          "-Command",
          "$t = Get-ScheduledTask -TaskName DreamRouterInbox -ErrorAction SilentlyContinue; if ($t) { Export-ScheduledTask -InputObject $t } else { 'TASK_NOT_FOUND' }",
        ],
        { env: customEnv, encoding: "utf8" },
      );
      assert.equal(
        probe.status,
        0,
        `task definition read failed: ${probe.stderr}`,
      );
      return probe.stdout.trim();
    };
    const taskDefinitionBefore = isWindows ? readTaskDefinition() : "";

    // 1. Run register script through powershell with no flags under temp HOME
    const regRun = spawnSync(
      psCandidate,
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", regScriptPath],
      {
        env: customEnv,
        encoding: "utf8",
      },
    );
    assert.equal(regRun.status, 0, `register script failed: ${regRun.stderr}`);
    assert.ok(
      regRun.stdout.includes("[DRY RUN]"),
      "register output must contain [DRY RUN]",
    );
    assert.ok(
      regRun.stdout.includes(
        "[DRY RUN] nothing registered; pass -Apply to write",
      ),
      "register output must contain exact dry run notice line",
    );
    assert.ok(
      regRun.stdout.includes("DreamRouterInbox"),
      "register output must mention DreamRouterInbox",
    );
    assert.ok(
      regRun.stdout.includes("%USERPROFILE%"),
      "register output must show user folder as %USERPROFILE%",
    );

    // 2. Run unregister script through powershell with no flags under temp HOME
    const unregRun = spawnSync(
      psCandidate,
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", unregScriptPath],
      {
        env: customEnv,
        encoding: "utf8",
      },
    );
    assert.equal(
      unregRun.status,
      0,
      `unregister script failed: ${unregRun.stderr}`,
    );
    assert.ok(
      unregRun.stdout.includes("[DRY RUN]"),
      "unregister output must contain [DRY RUN]",
    );
    assert.ok(
      unregRun.stdout.includes(
        "[DRY RUN] nothing unregistered; pass -Apply to write",
      ),
      "unregister output must contain dry run notice line",
    );
    assert.ok(
      unregRun.stdout.includes("DreamRouterInbox"),
      "unregister output must mention DreamRouterInbox",
    );

    // 3. Assert the dry run did not change DreamRouterInbox: the task definition XML (or its absence) is
    // identical before and after, so the test also passes when the real task is registered on this machine.
    if (isWindows) {
      const taskDefinitionAfter = readTaskDefinition();
      assert.equal(
        taskDefinitionAfter,
        taskDefinitionBefore,
        "Get-ScheduledTask XML for DreamRouterInbox must be unchanged by the dry runs",
      );
    }
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

// ---- repo selector (ops/router/repos.json) ----

function makePrAdapter(
  tmpRoot: string,
  seen: DispatchJobInput[],
  output = "Opened pull request https://github.com/Trollz1004/dream-online/pull/201",
): DispatchAdapter {
  return {
    name: "agy",
    async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
      seen.push(input);
      return {
        jobId: input.jobId ?? "mock-repo-job",
        adapter: "agy",
        lane: input.lane,
        harness: "agy",
        promptPath: path.join(tmpRoot, "prompt.txt"),
        sanitizedPrompt: input.prompt,
        mode: "headless-cli",
        httpSessionSupported: false,
        note: "mock repo selector run",
        poll: async () => ({
          done: true,
          prUrl: parsePrUrlFromOutput(output),
          output,
          exitCode: 0,
        }),
      };
    },
  };
}

test("consent prompts require a notice and an answer request", () => {
  assert.ok(hasConsentPrompt("Telemetry consent\nSend usage-data? [y/N]"));
  assert.ok(!hasConsentPrompt("Usage data notice: telemetry is disabled."));
  assert.ok(!hasConsentPrompt("Continue building? [y/N]"));
});

test("three consent prompts park tickets without stopping the wheel", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "inbox-consent-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const folders = ensureInboxFolders(path.join(root, "inbox"));
  const seen: DispatchJobInput[] = [];
  const runner = new InboxRunner({
    inboxDir: folders.root,
    worktreeParentDir: root,
    decisionsLogPath: path.join(root, "decisions.log"),
    commandRunner: createMockInboxCommandRunner({ ghSignedIn: true }).runner,
    adapter: makePrAdapter(root, seen,
      'AWS Startup Advisor plugin — usage data notice\n\nDo you acknowledge this notice? Reply "yes" to acknowledge, or "opt out".'),
  });
  for (let i = 1; i <= 3; i++) {
    fs.writeFileSync(path.join(folders.queued, `task-${i}.md`), "# Task\n\nImplement endpoint in src/api.ts.");
    const result = await runner.tick();
    assert.equal(result.status, "blocked");
    assert.match(fs.readFileSync(result.logFinalPath!, "utf8"), /blocked by a prompt/);
    assert.ok(fs.existsSync(path.join(folders.root, "blocked", `task-${i}.md`)));
  }
  assert.equal(seen.length, 3);
  assert.deepEqual(fs.readdirSync(folders.failed), []);
  assert.equal(runner.getConsecutiveFailures(), 0);
  assert.equal((await runner.tick()).status, "idle");
});

test("Only sandbox commit messages get the extra lane rule", () => {
  const prompt = (repo: string) =>
    prependCookbookRulesToTask(
      parseInboxTaskFile(`# Test\nrepo: ${repo}\n\nDo work.`, "test.md"),
    );
  const rule = /Commit messages must never include a hostname, drive letter, port, network address or count of keys/;
  assert.match(prompt("ANTIGRAVITY-sandbox"), rule);
  assert.match(prompt("antigravity-SANDBOX"), rule);
  assert.doesNotMatch(prompt("ANTIGRAVITY"), rule);
});

test("Repo map (ops/router/repos.json): dream-online is the runner root and ANTIGRAVITY comes from ANTIGRAVITY_REPO_ROOT", () => {
  const map = loadRepoMap();
  assert.deepEqual(Object.keys(map.repos).sort(), [
    "ANTIGRAVITY",
    "ANTIGRAVITY-sandbox",
    "dream-intake",
    "dream-online",
    "swarm-command",
  ]);
  const selfRoot = path.join(os.tmpdir(), "jev-self-root");
  const fakeHome = path.join(os.tmpdir(), "jev-fake-home");
  const siblingRoot = path.join(os.tmpdir(), "jev-antigravity-sibling");

  const sandbox = resolveRepoTarget("ANTIGRAVITY-sandbox", {
    map, selfRoot, env: { USERPROFILE: fakeHome },
  });
  assert.ok(sandbox.ok);
  assert.equal(sandbox.target.root, path.resolve(fakeHome, "antigravity", "ANTIGRAVITY-sandbox"));
  assert.equal(sandbox.target.worktreePrefix, "ANTIGRAVITY-sandbox-wt-inbox-");

  assert.equal(
    parseInboxTaskFile("# No repo line\n\nDo a thing.", "a.md").repo,
    "dream-online",
  );

  const own = resolveRepoTarget("dream-online", { map, env: {}, selfRoot });
  assert.ok(own.ok);
  assert.equal(own.ok && own.target.root, path.resolve(selfRoot));
  assert.equal(own.ok && own.target.worktreePrefix, "DREAM-Engine-wt-inbox-");

  // Env variable wins
  const fromEnv = resolveRepoTarget("ANTIGRAVITY", {
    map,
    env: { ANTIGRAVITY_REPO_ROOT: siblingRoot, USERPROFILE: fakeHome },
    selfRoot,
  });
  assert.ok(fromEnv.ok);
  assert.equal(fromEnv.ok && fromEnv.target.root, path.resolve(siblingRoot));
  assert.equal(fromEnv.ok && fromEnv.target.name, "ANTIGRAVITY");
  assert.equal(
    fromEnv.ok && fromEnv.target.worktreePrefix,
    "ANTIGRAVITY-wt-inbox-",
  );

  // Unset or empty env variable falls back to the default written with %USERPROFILE%
  for (const env of [
    { USERPROFILE: fakeHome },
    { USERPROFILE: fakeHome, ANTIGRAVITY_REPO_ROOT: "  " },
  ]) {
    const fallback = resolveRepoTarget("antigravity", { map, env, selfRoot });
    assert.ok(fallback.ok);
    assert.equal(
      fallback.ok && fallback.target.root,
      path.resolve(path.join(fakeHome, "antigravity", "ANTIGRAVITY-wt-pr335")),
    );
    assert.equal(fallback.ok && fallback.target.name, "ANTIGRAVITY");
  }

  // repos.json itself never types a user folder name
  const rawMap = fs.readFileSync(
    path.join(path.dirname(DEFAULT_INBOX_CONFIG_PATH), "repos.json"),
    "utf8",
  );
  assert.ok(rawMap.includes("%USERPROFILE%"));
  assert.ok(!/Users[\\/]/i.test(rawMap.replace(/%USERPROFILE%/g, "")));
});

test("Repo map: an unknown repo is refused with a clear message", () => {
  const map = loadRepoMap();
  for (const name of [
    "nope-repo",
    "__proto__",
    "constructor",
    "../ANTIGRAVITY",
  ]) {
    const res = resolveRepoTarget(name, { map, env: {} });
    assert.equal(res.ok, false, `${name} must be refused`);
    assert.ok(!res.ok && res.reason.includes(`unknown repo "${name}"`));
    assert.ok(
      !res.ok &&
        res.reason.includes(
          "Known repos: ANTIGRAVITY, ANTIGRAVITY-sandbox, dream-intake, dream-online, swarm-command",
        ),
    );
  }
});

test("Repo selector: a task file with repo: ANTIGRAVITY gets its worktree, branch and PR commands in the ANTIGRAVITY root", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jev-inbox-repo-ag-"));
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const agRoot = path.join(tmpRoot, "antigravity", "ANTIGRAVITY-sibling");
    fs.mkdirSync(agRoot, { recursive: true });
    const folders = ensureInboxFolders(inboxDir);
    fs.writeFileSync(
      path.join(folders.queued, "ag-task.md"),
      [
        "# Edit the ANTIGRAVITY standard",
        "repo: ANTIGRAVITY",
        "",
        "Implement a docs change in docs/standards/note.ts.",
      ].join("\n"),
      "utf8",
    );

    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner, commands } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: { ANTIGRAVITY_REPO_ROOT: agRoot },
      now: () => new Date("2026-11-07T03:00:00Z"),
    });

    const res = await inboxRunner.tick();
    assert.equal(res.status, "done");
    assert.equal(res.repo, "ANTIGRAVITY");
    assert.equal(res.repoRoot, path.resolve(agRoot));
    assert.equal(res.branchName, "ai/inbox/ag-task");
    assert.equal(res.baseBranch, "origin/main");
    assert.equal(
      res.worktreePath,
      path.join(worktreeParentDir, "ANTIGRAVITY-wt-inbox-ag-task"),
    );

    // dispatch runs inside the ANTIGRAVITY worktree, with the PR base main in the prompt
    assert.equal(seen.length, 1);
    assert.equal(seen[0].cwd, res.worktreePath);
    assert.ok(
      seen[0].prompt.includes("open a pull request with gh against base main"),
    );

    // every repo-scoped git/gh command ran in the ANTIGRAVITY root (gh auth status is the only runner-level call)
    const repoScoped = commands.filter(
      (c) =>
        (c.command === "git" &&
          ["fetch", "worktree", "ls-remote"].includes(c.args[0])) ||
        (c.command === "gh" && c.args[0] === "pr"),
    );
    assert.ok(
      repoScoped.length >= 4,
      "expected fetch, worktree add, pr comment, ls-remote, worktree remove",
    );
    for (const c of repoScoped) {
      assert.equal(
        c.cwd,
        path.resolve(agRoot),
        `${c.command} ${c.args[0]} must run in the ANTIGRAVITY root`,
      );
    }
    const add = commands.find(
      (c) =>
        c.command === "git" && c.args[0] === "worktree" && c.args[1] === "add",
    );
    assert.ok(add);
    assert.deepEqual(add!.args, [
      "worktree",
      "add",
      "-B",
      "ai/inbox/ag-task",
      res.worktreePath,
      "origin/main",
    ]);
    const fetchIdx = commands.findIndex(
      (c) => c.command === "git" && c.args[0] === "fetch",
    );
    assert.equal(commands[fetchIdx].args.join(" "), "fetch origin");
    assert.ok(
      fetchIdx < commands.indexOf(add!),
      "fetch origin comes before worktree add",
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Repo selector: an unknown repo is refused, never dispatched, and lands in failed/ with a clear log", async () => {
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-repo-unknown-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const folders = ensureInboxFolders(inboxDir);
    fs.writeFileSync(
      path.join(folders.queued, "typo-task.md"),
      [
        "# Wrong repo",
        "repo: dream-offline",
        "",
        "Implement a thing in src/api/x.ts.",
      ].join("\n"),
      "utf8",
    );
    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner, commands } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir: path.join(tmpRoot, "antigravity"),
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: {},
    });

    const res = await inboxRunner.tick();
    assert.equal(res.status, "refused-unknown-repo");
    assert.ok(res.reason.includes('unknown repo "dream-offline"'));
    assert.ok(
      res.reason.includes(
        "Known repos: ANTIGRAVITY, ANTIGRAVITY-sandbox, dream-intake, dream-online, swarm-command",
      ),
    );
    assert.equal(seen.length, 0, "adapter must never be called");
    assert.equal(
      commands.filter((c) => c.command === "git").length,
      0,
      "no git command may run for an unknown repo",
    );
    assert.ok(fs.existsSync(path.join(folders.failed, "typo-task.md")));
    const log = fs.readFileSync(
      path.join(folders.failed, "typo-task.log"),
      "utf8",
    );
    assert.ok(log.includes('unknown repo "dream-offline"'));
    assert.ok(!fs.existsSync(path.join(folders.running, "typo-task.md")));
    assert.deepEqual(res.transitions, [
      "queued -> running",
      "running -> failed",
    ]);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Repo selector: a task with repo: dream-intake resolves to that folder", async () => {
  const map = loadRepoMap();
  const fakeHome = path.join(os.tmpdir(), "jev-fake-home-intake");
  const customIntake = path.join(os.tmpdir(), "jev-intake-custom");

  // 1. Task file repo line parsing
  assert.equal(
    parseInboxTaskFile("# Intake\nrepo: dream-intake\n\nTask body.", "b.md")
      .repo,
    "dream-intake",
  );

  // 2. Default root from %USERPROFILE%\\antigravity\\dream-intake
  const resolvedDefault = resolveRepoTarget("dream-intake", {
    map,
    env: { USERPROFILE: fakeHome },
  });
  assert.ok(resolvedDefault.ok);
  assert.equal(
    resolvedDefault.ok && resolvedDefault.target.root,
    path.resolve(path.join(fakeHome, "antigravity", "dream-intake")),
  );
  assert.equal(
    resolvedDefault.ok && resolvedDefault.target.name,
    "dream-intake",
  );
  assert.equal(
    resolvedDefault.ok && resolvedDefault.target.worktreePrefix,
    "dream-intake-wt-inbox-",
  );

  // 3. Env variable DREAM_INTAKE_REPO_ROOT override
  const resolvedEnv = resolveRepoTarget("dream-intake", {
    map,
    env: { DREAM_INTAKE_REPO_ROOT: customIntake, USERPROFILE: fakeHome },
  });
  assert.ok(resolvedEnv.ok);
  assert.equal(
    resolvedEnv.ok && resolvedEnv.target.root,
    path.resolve(customIntake),
  );
  assert.equal(resolvedEnv.ok && resolvedEnv.target.name, "dream-intake");

  // 4. Inbox runner tick execution resolving repo: dream-intake to that folder
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-repo-intake-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const intakeRoot = path.join(tmpRoot, "antigravity", "dream-intake");
    fs.mkdirSync(intakeRoot, { recursive: true });
    const folders = ensureInboxFolders(inboxDir);
    fs.writeFileSync(
      path.join(folders.queued, "intake-task.md"),
      [
        "# Sync intake drop",
        "repo: dream-intake",
        "",
        "Copy drop into dream-intake.",
      ].join("\n"),
      "utf8",
    );

    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner, commands } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: { DREAM_INTAKE_REPO_ROOT: intakeRoot },
      now: () => new Date("2026-11-07T03:00:00Z"),
    });

    const res = await inboxRunner.tick();
    assert.equal(res.status, "done");
    assert.equal(res.repo, "dream-intake");
    assert.equal(res.repoRoot, path.resolve(intakeRoot));
    assert.equal(res.branchName, "ai/inbox/intake-task");
    assert.equal(
      res.worktreePath,
      path.join(worktreeParentDir, "dream-intake-wt-inbox-intake-task"),
    );

    // Verify git worktree and commands ran in dream-intake root
    const add = commands.find(
      (c) =>
        c.command === "git" && c.args[0] === "worktree" && c.args[1] === "add",
    );
    assert.ok(add);
    assert.deepEqual(add!.args, [
      "worktree",
      "add",
      "-B",
      "ai/inbox/intake-task",
      res.worktreePath,
      "origin/main",
    ]);
    assert.equal(add!.cwd, path.resolve(intakeRoot));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Repo selector: a task with repo: swarm-command resolves to that folder", async () => {
  const map = loadRepoMap();
  const fakeHome = path.join(os.tmpdir(), "jev-fake-home-swarm");
  const customSwarm = path.join(os.tmpdir(), "jev-swarm-custom");

  // 1. Task file repo line parsing
  assert.equal(
    parseInboxTaskFile("# Swarm\nrepo: swarm-command\n\nTask body.", "c.md")
      .repo,
    "swarm-command",
  );

  // 2. Default root from %USERPROFILE%\\antigravity\\tools\\swarm-command
  const resolvedDefault = resolveRepoTarget("swarm-command", {
    map,
    env: { USERPROFILE: fakeHome },
  });
  assert.ok(resolvedDefault.ok);
  assert.equal(
    resolvedDefault.ok && resolvedDefault.target.root,
    path.resolve(path.join(fakeHome, "antigravity", "tools", "swarm-command")),
  );
  assert.equal(
    resolvedDefault.ok && resolvedDefault.target.name,
    "swarm-command",
  );
  assert.equal(
    resolvedDefault.ok && resolvedDefault.target.worktreePrefix,
    "swarm-command-wt-inbox-",
  );

  // 3. Env variable SWARM_COMMAND_REPO_ROOT override
  const resolvedEnv = resolveRepoTarget("swarm-command", {
    map,
    env: { SWARM_COMMAND_REPO_ROOT: customSwarm, USERPROFILE: fakeHome },
  });
  assert.ok(resolvedEnv.ok);
  assert.equal(
    resolvedEnv.ok && resolvedEnv.target.root,
    path.resolve(customSwarm),
  );
  assert.equal(resolvedEnv.ok && resolvedEnv.target.name, "swarm-command");

  // 4. Inbox runner tick execution resolving repo: swarm-command to that folder
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-repo-swarm-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const swarmRoot = path.join(
      tmpRoot,
      "antigravity",
      "tools",
      "swarm-command",
    );
    fs.mkdirSync(swarmRoot, { recursive: true });
    const folders = ensureInboxFolders(inboxDir);
    fs.writeFileSync(
      path.join(folders.queued, "swarm-task.md"),
      [
        "# Update swarm dashboard",
        "repo: swarm-command",
        "",
        "Update dashboard route in swarm-command.",
      ].join("\n"),
      "utf8",
    );

    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner, commands } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: { SWARM_COMMAND_REPO_ROOT: swarmRoot },
      now: () => new Date("2026-11-20T03:00:00Z"),
    });

    const res = await inboxRunner.tick();
    assert.equal(res.status, "done");
    assert.equal(res.repo, "swarm-command");
    assert.equal(res.repoRoot, path.resolve(swarmRoot));
    assert.equal(res.branchName, "ai/inbox/swarm-task");
    assert.equal(
      res.worktreePath,
      path.join(worktreeParentDir, "swarm-command-wt-inbox-swarm-task"),
    );

    // Verify git worktree and commands ran in swarm-command root
    const add = commands.find(
      (c) =>
        c.command === "git" && c.args[0] === "worktree" && c.args[1] === "add",
    );
    assert.ok(add);
    assert.deepEqual(add!.args, [
      "worktree",
      "add",
      "-B",
      "ai/inbox/swarm-task",
      res.worktreePath,
      "origin/main",
    ]);
    assert.equal(add!.cwd, path.resolve(swarmRoot));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Repo selector: a missing ANTIGRAVITY root is refused with the portable path, not a silent git failure", async () => {
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-repo-noroot-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const folders = ensureInboxFolders(inboxDir);
    fs.writeFileSync(
      path.join(folders.queued, "ag-missing.md"),
      [
        "# AG task",
        "repo: ANTIGRAVITY",
        "",
        "Implement a thing in src/api/y.ts.",
      ].join("\n"),
      "utf8",
    );
    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner, commands } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir: path.join(tmpRoot, "antigravity"),
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: { USERPROFILE: path.join(tmpRoot, "no-such-home") },
    });
    const res = await inboxRunner.tick();
    assert.equal(res.status, "refused-repo-root-missing");
    assert.equal(res.repo, "ANTIGRAVITY");
    assert.ok(res.reason.includes("does not exist"));
    assert.ok(res.reason.includes("ANTIGRAVITY_REPO_ROOT"));
    assert.equal(seen.length, 0);
    assert.equal(commands.filter((c) => c.command === "git").length, 0);
    assert.ok(fs.existsSync(path.join(folders.failed, "ag-missing.md")));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Repo selector: the default stays dream-online at the runner root", async () => {
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-repo-default-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const folders = ensureInboxFolders(inboxDir);
    fs.writeFileSync(
      path.join(folders.queued, "plain-task.md"),
      ["# No repo line", "", "Implement a thing in src/api/z.ts."].join("\n"),
      "utf8",
    );
    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner, commands } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: { ANTIGRAVITY_REPO_ROOT: path.join(tmpRoot, "must-not-be-used") },
    });
    const res = await inboxRunner.tick();
    assert.equal(res.status, "done");
    assert.equal(res.repo, "dream-online");
    assert.equal(res.repoRoot, DEFAULT_REPO_ROOT);
    assert.equal(res.baseBranch, "origin/main");
    assert.equal(
      res.worktreePath,
      path.join(worktreeParentDir, "DREAM-Engine-wt-inbox-plain-task"),
    );
    const add = commands.find(
      (c) =>
        c.command === "git" && c.args[0] === "worktree" && c.args[1] === "add",
    );
    assert.equal(add!.cwd, DEFAULT_REPO_ROOT);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Wheel v2 roles (1 & 3): ticket with role: and skills: (at most two) prepends roster file paths from ROSTER_PATH with one "read these first" line (paths only, never bodies) and logs role picked by ticket on line 1', async () => {
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-role-ticket-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const folders = ensureInboxFolders(inboxDir);

    const roleMdPath = path.join(
      tmpRoot,
      "antigravity",
      "tools",
      "agency-agents",
      "engineering",
      "engineering-backend-architect.md",
    );
    const skill1MdPath = path.join(
      tmpRoot,
      "antigravity",
      "skills",
      "tdd",
      "SKILL.md",
    );
    const skill2MdPath = path.join(
      tmpRoot,
      "antigravity",
      "skills",
      "caveman",
      "SKILL.md",
    );
    const skill3MdPath = path.join(
      tmpRoot,
      "antigravity",
      "skills",
      "extra-ignored",
      "SKILL.md",
    );
    for (const p of [roleMdPath, skill1MdPath, skill2MdPath, skill3MdPath]) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, "SENTINEL_ROLE_FILE_BODY_NEVER_IN_PROMPT\n", "utf8");
    }

    const rosterPath = path.join(tmpRoot, "custom-roster.json");
    fs.writeFileSync(
      rosterPath,
      JSON.stringify(
        [
          {
            id: "engineering-backend-architect",
            name: "Backend Architect",
            path: "%USERPROFILE%\\antigravity\\tools\\agency-agents\\engineering\\engineering-backend-architect.md",
          },
          {
            id: "tdd",
            name: "tdd",
            path: "%USERPROFILE%\\antigravity\\skills\\tdd\\SKILL.md",
          },
          {
            id: "caveman",
            name: "caveman",
            path: "%USERPROFILE%\\antigravity\\skills\\caveman\\SKILL.md",
          },
          {
            id: "extra-ignored",
            name: "extra-ignored",
            path: "%USERPROFILE%\\antigravity\\skills\\extra-ignored\\SKILL.md",
          },
        ],
        null,
        2,
      ),
      "utf8",
    );

    const taskRaw = [
      "# Wire role header in runner",
      "role: engineering-backend-architect",
      "skills: tdd, caveman, extra-ignored",
      "",
      "Update ops/router/inbox-runner.ts to prepend roster paths.",
    ].join("\n");

    const parsed = parseInboxTaskFile(taskRaw, "role-ticket-task.md");
    assert.equal(parsed.role, "engineering-backend-architect");
    assert.deepEqual(
      parsed.skills,
      ["tdd", "caveman"],
      "skills must be capped at most two",
    );

    fs.writeFileSync(
      path.join(folders.queued, "role-ticket-task.md"),
      taskRaw,
      "utf8",
    );

    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: { USERPROFILE: tmpRoot, ROSTER_PATH: rosterPath },
    });

    const res = await inboxRunner.tick();
    assert.equal(res.status, "done");
    assert.equal(seen.length, 1);

    const prompt = seen[0].prompt;
    const promptLines = prompt.split(/\r?\n/);
    const readFirstLine = promptLines.find((line) =>
      /read these first/i.test(line),
    );
    assert.ok(
      readFirstLine,
      `Expected a "read these first" line in prompt, got:\n${prompt}`,
    );
    assert.ok(
      readFirstLine!.includes(
        "%USERPROFILE%\\antigravity\\tools\\agency-agents\\engineering\\engineering-backend-architect.md",
      ),
      readFirstLine,
    );
    assert.ok(
      readFirstLine!.includes(
        "%USERPROFILE%\\antigravity\\skills\\tdd\\SKILL.md",
      ),
      readFirstLine,
    );
    assert.ok(
      readFirstLine!.includes(
        "%USERPROFILE%\\antigravity\\skills\\caveman\\SKILL.md",
      ),
      readFirstLine,
    );
    assert.ok(
      !readFirstLine!.includes("extra-ignored"),
      "third skill beyond the two-skill cap must not be included",
    );
    assert.ok(
      !prompt.includes("SENTINEL_ROLE_FILE_BODY_NEVER_IN_PROMPT"),
      "prompt must contain paths only, never file bodies",
    );

    const logText = fs.readFileSync(
      path.join(folders.done, "role-ticket-task.log"),
      "utf8",
    );
    const firstLogLine = logText.split(/\r?\n/)[0];
    assert.match(
      firstLogLine,
      /role:\s*engineering-backend-architect\s*\(picked by:\s*ticket\)/,
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Wheel v2 roles (2 & 3): when no role line is present, runner prepends one line telling the lane to open the roster, pick one lead role and at most two companions, and name them in the PR first line, and logs role picked by lane", async () => {
  const tmpRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "jev-inbox-role-lane-"),
  );
  try {
    const inboxDir = path.join(
      tmpRoot,
      "antigravity",
      ".fable-kitchen",
      "inbox",
    );
    const worktreeParentDir = path.join(tmpRoot, "antigravity");
    const folders = ensureInboxFolders(inboxDir);

    const taskRaw = [
      "# Fix typo in router doc",
      "",
      "Fix a small typo in ops/router/INBOX.md.",
    ].join("\n");

    const parsed = parseInboxTaskFile(taskRaw, "role-lane-task.md");
    assert.equal(parsed.role, null);
    assert.deepEqual(parsed.skills, []);

    fs.writeFileSync(
      path.join(folders.queued, "role-lane-task.md"),
      taskRaw,
      "utf8",
    );

    const seen: DispatchJobInput[] = [];
    const { runner: cmdRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
    });
    const inboxRunner = new InboxRunner({
      inboxDir,
      worktreeParentDir,
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter: makePrAdapter(tmpRoot, seen),
      commandRunner: cmdRunner,
      env: { USERPROFILE: tmpRoot },
    });

    const res = await inboxRunner.tick();
    assert.equal(res.status, "done");
    assert.equal(seen.length, 1);

    const prompt = seen[0].prompt;
    const promptLines = prompt.split(/\r?\n/);
    const pickRoleLine = promptLines.find(
      (line) =>
        /open the roster/i.test(line) &&
        /pick one lead role and at most two companions/i.test(line) &&
        /name them in the PR's first line/i.test(line),
    );
    assert.ok(
      pickRoleLine,
      `Expected one-line role instruction in prompt, got:\n${prompt}`,
    );
    assert.ok(
      pickRoleLine!.includes(
        "%USERPROFILE%\\antigravity\\.fable-kitchen\\roster\\roster.json",
      ),
      pickRoleLine,
    );

    const logText = fs.readFileSync(
      path.join(folders.done, "role-lane-task.log"),
      "utf8",
    );
    const firstLogLine = logText.split(/\r?\n/)[0];
    assert.match(firstLogLine, /role:\s*\S+\s*\(picked by:\s*lane\)/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

// Web tickets must never dispatch a wrapper, even while walking a quota ladder.
test("web official header and last-resort refusal", async () => {
  assert.equal(
    parseInboxTaskFile("# Research\nweb: official\n\nFind facts.", "web.md")
      .web,
    "official",
  );
  assert.equal(
    parseInboxTaskFile("# Research\nweb: other\n\nFind facts.", "web.md")
      .headerError,
    "Invalid web header: other",
  );
  const result = await runOfficialWebTicket("lane: last-resort", new Set());
  assert.ok(!result.called.includes("last-resort"));
});

test("web official fallback stays on official lanes", async () => {
  const result = await runOfficialWebTicket(
    "lane: mechanical",
    new Set(["gemini-4-hydrogen-low"]),
  );
  assert.equal(result.status, "done");
  assert.ok(result.called.length >= 2);
  assert.ok(
    result.called.every((lane) =>
      [
        "gemini-4-hydrogen-low",
        "gemini-pro-orchestrator-argon",
        "gemini-4-carbon",
        "gemini-4-neon",
        "codex",
      ].includes(lane),
    ),
  );
});

test("web official waits queued when every official lane has quota failure", async () => {
  const result = await runOfficialWebTicket(
    "lane: mechanical",
    new Set([
      "gemini-4-hydrogen-low",
      "gemini-pro-orchestrator-argon",
      "gemini-4-carbon",
      "gemini-4-neon",
      "codex",
    ]),
  );
  assert.ok(result.queued);
  assert.ok(result.called.length > 0);
  assert.ok(!result.called.includes("last-resort"));
});

test("web official retries a queued ticket using its existing worktree", async () => {
  const result = await runOfficialWebTicket(
    "lane: mechanical",
    new Set([
      "gemini-4-hydrogen-low",
      "gemini-pro-orchestrator-argon",
      "gemini-4-carbon",
      "gemini-4-neon",
      "codex",
    ]),
    true,
  );
  assert.equal(result.retryStatus, "done");
  assert.equal(result.worktreeAdds, 1);
});

test("web official stays queued when all agy search lanes are cold", async () => {
  const result = await runOfficialWebTicket(
    "lane: mechanical",
    new Set(),
    false,
    true,
  );
  assert.equal(result.status, "busy");
  assert.equal(result.queued, true);
  assert.deepEqual(result.called, []);
});

test("codex search flag is exclusive to web official tickets", async () => {
  const { buildCodexCliCommand } = await import("./adapters/codex-cli.ts");
  assert.ok(
    buildCodexCliCommand({ prompt: "Research", web: "official" }).args.includes(
      "--search",
    ),
  );
  assert.ok(
    !buildCodexCliCommand({ prompt: "Code" }).args.includes("--search"),
  );
});

async function runOfficialWebTicket(
  header: string,
  quota: Set<string>,
  retry = false,
  preCold = false,
) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "web-official-"));
  try {
    const inboxDir = path.join(tmpRoot, "inbox");
    const folders = ensureInboxFolders(inboxDir);
    fs.writeFileSync(
      path.join(folders.queued, "web.md"),
      `# Research\n${header}\nweb: official\n\nResearch the task.`,
      "utf8",
    );
    const called: string[] = [];
    const adapter: DispatchAdapter = {
      name: "agy",
      async dispatch(input: DispatchJobInput): Promise<DispatchHandle> {
        called.push(input.lane);
        const cold = quota.has(input.lane);
        const output = cold
          ? "HTTP 429 quota exceeded"
          : "Opened pull request https://github.com/Trollz1004/dream-online/pull/501";
        return {
          jobId: input.jobId ?? "web",
          adapter: "agy",
          lane: input.lane,
          harness: input.harness,
          promptPath: path.join(tmpRoot, "web.txt"),
          sanitizedPrompt: input.prompt,
          mode: "headless-cli",
          httpSessionSupported: false,
          note: "test",
          poll: async () => ({
            done: true,
            output,
            exitCode: cold ? 1 : 0,
            prUrl: parsePrUrlFromOutput(output),
          }),
        };
      },
    };
    let worktreeAdds = 0;
    const worktreePath = path.join(tmpRoot, "DREAM-Engine-wt-inbox-web");
    const { runner: commandRunner } = createMockInboxCommandRunner({
      ghSignedIn: true,
      branchPushed: false,
      respond: (req) => {
        if (
          req.command === "git" &&
          req.args[0] === "worktree" &&
          req.args[1] === "add"
        ) {
          worktreeAdds++;
          if (worktreeAdds > 1)
            return {
              exitCode: 1,
              stdout: "",
              stderr: "worktree already exists",
            };
          fs.mkdirSync(worktreePath, { recursive: true });
        }
        if (
          req.command === "git" &&
          req.args[0] === "worktree" &&
          req.args[1] === "list"
        ) {
          return {
            exitCode: 0,
            stdout: worktreeAdds
              ? `worktree ${worktreePath}\nHEAD abc\nbranch refs/heads/ai/inbox/web\n\n`
              : "",
            stderr: "",
          };
        }
        return undefined;
      },
    });
    const runner = new InboxRunner({
      inboxDir,
      worktreeParentDir: tmpRoot,
      decisionsLogPath: path.join(tmpRoot, "decisions.log"),
      adapter,
      commandRunner,
      now: () => new Date("2026-12-08T12:00:00Z"),
    });
    if (preCold) {
      for (const lane of [
        "gemini-4-hydrogen-low",
        "gemini-pro-orchestrator-argon",
        "gemini-4-carbon",
        "gemini-4-neon",
      ]) {
        runner
          .getRouter()
          .reportQuotaError(
            lane,
            "HTTP 429 quota exceeded",
            new Date("2026-12-08T12:00:00Z"),
          );
      }
    }
    const result = await runner.tick();
    let retryStatus: string | undefined;
    if (retry) {
      quota.clear();
      const retryRunner = new InboxRunner({
        inboxDir,
        worktreeParentDir: tmpRoot,
        decisionsLogPath: path.join(tmpRoot, "decisions.log"),
        adapter,
        commandRunner,
        now: () => new Date("2026-12-09T12:00:00Z"),
      });
      retryStatus = (await retryRunner.tick()).status;
    }
    return {
      called,
      status: result.status,
      retryStatus,
      worktreeAdds,
      queued: fs.existsSync(path.join(folders.queued, "web.md")),
    };
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}
