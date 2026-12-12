import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadFleetMap } from "./fleet-map.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.join(here, "start-ollama.ps1");
const POWERSHELL = "powershell.exe";

function runPowerShell(args) {
  return spawnSync(
    POWERSHELL,
    ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args],
    { encoding: "utf8", cwd: here }
  );
}

function listenersOn(port) {
  const res = runPowerShell([
    "-Command",
    "@(Get-NetTCPConnection -State Listen -LocalPort " +
      port +
      " -ErrorAction SilentlyContinue).Count",
  ]);
  return Number(String(res.stdout).trim());
}

test("start-ollama.ps1 keeps no list of its own: it names no address of the house and no port of the map", () => {
  assert.ok(fs.existsSync(scriptPath), "ops/fleet/start-ollama.ps1 must exist");
  const src = fs.readFileSync(scriptPath, "utf8");
  assert.match(src, /fleet-map\.json/);
  assert.doesNotMatch(src, /192\.168\./);
  const map = loadFleetMap();
  for (const svc of map.services) {
    assert.ok(
      !new RegExp(`\\b${svc.port}\\b`).test(src),
      `the port ${svc.port} of ${svc.id} must come from the map`
    );
  }
});

test("start-ollama.ps1 prints its plan by default and starts nothing", () => {
  assert.ok(fs.existsSync(scriptPath), "ops/fleet/start-ollama.ps1 must exist");
  const map = loadFleetMap();
  const ollama = map.services.find((svc) => svc.id === "alienware-ollama");
  const before = listenersOn(ollama.port);
  const res = runPowerShell(["-File", scriptPath]);
  assert.equal(
    res.status,
    0,
    `the script failed:\n${res.stdout}\n${res.stderr}`
  );
  assert.match(res.stdout, /\[PRINT\]/);
  assert.match(res.stdout, /Nothing is started without -Apply\./);
  assert.doesNotMatch(res.stdout, /\[STARTED\]/);
  assert.equal(
    listenersOn(ollama.port),
    before,
    "the run without -Apply changed what listens on the port"
  );
});

test("start-ollama.ps1 passes its Pester tests", () => {
  assert.ok(fs.existsSync(scriptPath), "ops/fleet/start-ollama.ps1 must exist");
  // The working folder is this one, so the path is relative to it. A wrong path
  // runs no test at all and still prints a zero count, so the count is checked.
  const res = runPowerShell([
    "-Command",
    "$r = Invoke-Pester -Path './start-ollama.Tests.ps1' -PassThru; " +
      "if ($r.FailedCount -gt 0) { exit 1 }; exit 0",
  ]);
  const passed = /Passed:\s*(\d+)/i.exec(res.stdout);
  assert.ok(passed, `Pester reported no count:\n${res.stdout}\n${res.stderr}`);
  assert.ok(
    Number(passed[1]) >= 8,
    `Pester ran only ${passed[1]} tests, so its path is wrong or the tests are gone`
  );
  assert.equal(
    res.status,
    0,
    `Pester failed or did not run:\n${res.stdout}\n${res.stderr}`
  );
  assert.match(res.stdout, /Failed:\s*0/i);
});
