import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadFleetMap } from "./fleet-map.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.join(here, "house-probe.ps1");
const testsPath = path.join(here, "house-probe.Tests.ps1");
const POWERSHELL = "powershell.exe";

function runPowerShell(args) {
  return spawnSync(POWERSHELL, ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args], {
    encoding: "utf8",
    cwd: here,
  });
}

test("house-probe.ps1 keeps no list of its own: it names no address of the house and no port of the map", () => {
  assert.ok(fs.existsSync(scriptPath), "ops/fleet/house-probe.ps1 must exist");
  const src = fs.readFileSync(scriptPath, "utf8");
  assert.match(src, /fleet-map\.json/);
  assert.doesNotMatch(src, /192\.168\./);
  const map = loadFleetMap();
  for (const svc of map.services) {
    assert.ok(
      !new RegExp(`\\b${svc.port}\\b`).test(src),
      `the port ${svc.port} of ${svc.id} must come from the map, not from the script`,
    );
  }
});

test("house-probe.ps1 passes its Pester tests", () => {
  assert.ok(fs.existsSync(scriptPath), "ops/fleet/house-probe.ps1 must exist");
  const command =
    "$r = Invoke-Pester -Path './ops/fleet/house-probe.Tests.ps1' -PassThru; " +
    "if ($r.FailedCount -gt 0) { exit 1 }; exit 0";
  const res = runPowerShell(["-Command", command]);
  assert.equal(
    res.status,
    0,
    `Pester failed or did not run:\n${res.stdout}\n${res.stderr}`,
  );
  assert.match(res.stdout, /Passed:\s*\d+/i);
  assert.match(res.stdout, /Failed:\s*0/i);
});
