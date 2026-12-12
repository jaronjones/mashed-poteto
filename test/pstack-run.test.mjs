import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCommand, chooseCli, clampEffort, parseModel } from "../src/skills/poteto-mode/scripts/pstack/pstack-run.mjs";

const bin = new URL("../src/skills/poteto-mode/scripts/pstack/pstack-run", import.meta.url).pathname;

test("parseModel splits provider, model and effort", () => {
  assert.deepEqual(parseModel("anthropic/claude-opus-5-5#xhigh"), { provider: "anthropic", model: "claude-opus-5-5", effort: "xhigh" });
  assert.deepEqual(parseModel("xai/grok-4.7"), { provider: "xai", model: "grok-4.7", effort: undefined });
  assert.deepEqual(parseModel("inherit-parent"), { alias: "inherit-parent" });
  assert.throws(() => parseModel("grok-4.7-xhigh-fast"), /provider\/model#effort/);
  assert.throws(() => parseModel("xai/grok-4.7#ultra"), /bad effort/);
});

test("chooseCli prefers the provider's own CLI, then opencode", () => {
  const spec = parseModel("xai/grok-4.7#high");
  assert.equal(chooseCli(spec, undefined, ["claude", "grok"]), "grok");
  assert.equal(chooseCli(spec, undefined, ["claude", "opencode"]), "opencode");
  assert.throws(() => chooseCli(spec, undefined, ["claude"]), /no installed CLI serves provider "xai"/);
  assert.equal(chooseCli(spec, "opencode", ["grok", "opencode"]), "opencode");
  assert.equal(chooseCli(parseModel("google/gemini-4-neon#xhigh"), undefined, ["claude", "agy"]), "agy");
  assert.equal(chooseCli(parseModel("anthropic/claude-opus-5-5#high"), undefined, ["agy"]), "agy");
  assert.equal(chooseCli(parseModel("auto"), undefined, ["codex", "grok"]), "codex");
});

test("clampEffort picks the highest supported effort at or below the request", () => {
  assert.equal(clampEffort("max", ["low", "medium", "high", "xhigh"]), "xhigh");
  assert.equal(clampEffort("xhigh", ["low", "medium", "high"]), "high");
  assert.equal(clampEffort("high", []), "high");
  assert.equal(clampEffort(undefined, ["low"]), undefined);
});

test("buildCommand maps read-only, model and effort per CLI", () => {
  const spec = parseModel("anthropic/claude-opus-5-5#xhigh");
  const opts = { spec, readonly: true, cwd: "/w", promptFile: "/p", outFile: "/o" };
  assert.deepEqual(buildCommand("claude", opts).args, ["-p", "--output-format", "json", "--permission-mode", "plan", "--model", "claude-opus-5-5", "--effort", "xhigh"]);
  const codex = buildCommand("codex", { ...opts, spec: parseModel("openai/gpt-5.5#high") }).args;
  assert.deepEqual(codex.slice(codex.indexOf("-s"), codex.indexOf("-s") + 2), ["-s", "read-only"]);
  assert.ok(codex.includes('model_reasoning_effort="high"'));
  const grokWrite = buildCommand("grok", { ...opts, readonly: false, spec: parseModel("xai/grok-4.7#xhigh") }).args;
  assert.ok(grokWrite.includes("acceptEdits"), "write runs stay sandboxed by default");
  const grokFull = buildCommand("grok", { ...opts, readonly: false, permissions: "full", spec: parseModel("xai/grok-4.7#xhigh") }).args;
  assert.ok(grokFull.includes("bypassPermissions"));
  const codexFull = buildCommand("codex", { ...opts, readonly: false, permissions: "full", spec: parseModel("openai/gpt-5.5") }).args;
  assert.deepEqual(codexFull.slice(codexFull.indexOf("-s"), codexFull.indexOf("-s") + 2), ["-s", "danger-full-access"]);
  const readonlyFull = buildCommand("claude", { ...opts, permissions: "full" }).args;
  assert.ok(readonlyFull.includes("plan"), "--readonly wins over full");
  assert.deepEqual(buildCommand("codex", { ...opts, resume: "abc" }).args.slice(0, 3), ["exec", "resume", "abc"]);
  const agyRead = buildCommand("agy", { ...opts, spec: parseModel("google/gemini-4-neon#xhigh") });
  assert.deepEqual(agyRead.args, ["--output-format", "json", "--mode", "plan", "--model", "gemini-4-neon", "--effort", "xhigh", "-p", "Follow the instructions provided on stdin exactly."]);
  assert.equal(agyRead.stdin, true);
  assert.deepEqual(agyRead.parse(JSON.stringify({ conversation_id: "c-9", status: "SUCCESS", response: "hi" })), { text: "hi", session: "c-9", error: null });
  const agyFull = buildCommand("agy", { ...opts, readonly: false, permissions: "full", resume: "c-9", spec: parseModel("google/gemini-4-neon#high") }).args;
  assert.ok(agyFull.includes("--dangerously-skip-permissions"));
  assert.ok(agyFull.includes("--conversation"));
});

test("end to end through a fake CLI: prompt, agent preamble, out file, session id", () => {
  const dir = mkdtempSync(join(tmpdir(), "pstack-run-test-"));
  const fake = join(dir, "fake-claude");
  writeFileSync(
    fake,
    `#!/bin/sh\ncat > "${dir}/stdin.txt"\necho "$@" > "${dir}/args.txt"\necho '{"result":"done","session_id":"s-1","is_error":false}'\n`,
  );
  chmodSync(fake, 0o755);
  const env = { ...process.env, PSTACK_RUN_INSTALLED: "claude", PSTACK_RUN_BIN_CLAUDE: fake, PSTACK_HOME: join(dir, "none") };
  const out = join(dir, "out.md");
  const r = spawnSync(bin, ["--model", "anthropic/claude-haiku-5-5#low", "--agent", "poteto-agent", "--prompt", "do the thing", "--out", out, "--cwd", dir], { env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(out, "utf8"), "done");
  assert.match(r.stderr, /session s-1 \(via claude\)/);
  const stdin = readFileSync(join(dir, "stdin.txt"), "utf8");
  assert.match(stdin, /poteto-mode skill is at .*poteto-mode\/SKILL\.md/);
  assert.match(stdin, /do the thing$/);
  assert.match(readFileSync(join(dir, "args.txt"), "utf8"), /--permission-mode acceptEdits --model claude-haiku-5-5 --effort low/);
});

test("exits 3 with a clear message when no CLI serves the provider", () => {
  const r = spawnSync(bin, ["--model", "xai/grok-4.7", "--prompt", "x"], { env: { ...process.env, PSTACK_RUN_INSTALLED: "claude" }, encoding: "utf8" });
  assert.equal(r.status, 3);
  assert.match(r.stderr, /no installed CLI serves provider "xai"/);
});

test("--list marks the harness's native models", () => {
  const out = execFileSync(bin, ["--list", "--harness", "claude"], { env: { ...process.env, PSTACK_RUN_INSTALLED: "claude" }, encoding: "utf8" });
  assert.match(out, /^anthropic\/claude-opus-5-5\tvia claude\tefforts=low,medium,high,xhigh,max\tnative$/m);

  const dir = mkdtempSync(join(tmpdir(), "pstack-run-agy-list-"));
  const fakeAgy = join(dir, "fake-agy");
  writeFileSync(
    fakeAgy,
    `#!/bin/sh\nprintf '\\rFetching...\\rgemini-4-neon-xhigh   Gemini 4 Neon (XHigh)\\ngemini-4-neon-low     Gemini 4 Neon (Low)\\nclaude-opus-5-5-high  Claude Opus 5.5 (High)\\n'\n`,
  );
  chmodSync(fakeAgy, 0o755);
  const agyOut = execFileSync(bin, ["--list", "--harness", "agy"], {
    env: { ...process.env, PSTACK_RUN_INSTALLED: "agy", PSTACK_RUN_BIN_AGY: fakeAgy },
    encoding: "utf8",
  });
  assert.match(agyOut, /^google\/gemini-4-neon\tvia agy\tefforts=low,xhigh\tnative$/m);
  assert.match(agyOut, /^anthropic\/claude-opus-5-5\tvia agy\tefforts=high$/m);
});

test("full access is opt-in through flag, env, or models.md", () => {
  const dir = mkdtempSync(join(tmpdir(), "pstack-run-perm-"));
  const base = { ...process.env, PSTACK_RUN_INSTALLED: "claude", PSTACK_CONFIG_DIR: dir, PSTACK_PERMISSIONS: "" };
  delete base.PSTACK_PERMISSIONS;
  const args = (env, extra = []) =>
    JSON.parse(execFileSync(bin, ["--model", "anthropic/claude-haiku-5-5", "--prompt", "x", "--dry-run", ...extra], { env, encoding: "utf8" })).args.join(" ");
  assert.match(args(base), /acceptEdits/);
  assert.match(args(base, ["--permissions", "full"]), /bypassPermissions/);
  assert.match(args({ ...base, PSTACK_PERMISSIONS: "full" }), /bypassPermissions/);
  writeFileSync(join(dir, "models.md"), "# x\nbridge permissions: full\n");
  assert.match(args(base), /bypassPermissions/);
  const bad = spawnSync(bin, ["--model", "anthropic/claude-haiku-5-5", "--prompt", "x", "--permissions", "yolo"], { env: base, encoding: "utf8" });
  assert.equal(bad.status, 2);
});

test("runs from a path with a space instead of silently doing nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "pstack run space-"));
  execFileSync("cp", ["-R", new URL("../src/skills/poteto-mode/scripts/pstack", import.meta.url).pathname, join(dir, "pstack")]);
  const fake = join(dir, "fake claude");
  writeFileSync(fake, `#!/bin/sh\ncat >/dev/null\necho '{"result":"spaced","session_id":"s","is_error":false}'\n`);
  chmodSync(fake, 0o755);
  const r = spawnSync(join(dir, "pstack", "pstack-run"), ["--model", "anthropic/claude-haiku-5-5", "--prompt", "x"], {
    env: { ...process.env, PSTACK_RUN_INSTALLED: "claude", PSTACK_RUN_BIN_CLAUDE: fake },
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "spaced\n");
});

test("SIGTERM stops the agent CLI too, not just pstack-run", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pstack-run-sig-"));
  const fake = join(dir, "fake-claude");
  writeFileSync(fake, `#!/bin/sh\necho $$ > "${dir}/pid"\ncat >/dev/null\nexec sleep 30\n`);
  chmodSync(fake, 0o755);
  const { spawn } = await import("node:child_process");
  const child = spawn(bin, ["--model", "anthropic/claude-haiku-5-5", "--prompt", "x"], { env: { ...process.env, PSTACK_RUN_INSTALLED: "claude", PSTACK_RUN_BIN_CLAUDE: fake } });
  const pidFile = join(dir, "pid");
  for (let i = 0; i < 50 && !existsSync(pidFile); i++) await new Promise((r) => setTimeout(r, 100));
  const agentPid = Number(readFileSync(pidFile, "utf8"));
  const exited = new Promise((r) => child.on("exit", r));
  child.kill("SIGTERM");
  await exited;
  await new Promise((r) => setTimeout(r, 300));
  assert.throws(() => process.kill(agentPid, 0), /ESRCH/, "agent CLI still running after SIGTERM");
});
