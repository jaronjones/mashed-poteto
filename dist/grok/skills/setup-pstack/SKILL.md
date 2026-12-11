---
name: "setup-pstack"
description: "Configure which models pstack uses per role and at what reasoning budget. Detects your available models and writes a per-role config file that overrides the skill defaults. Use for /setup-pstack, \"configure pstack models\", \"pstack budget\", or changing pstack's model choices."
---

# Setup pstack

Write `~/.config/pstack/models.md`, a config file every pstack skill reads to set its model per role. Every harness pstack supports shares this one file.

## Steps

### 1. Detect available models

Run `<scripts>/pstack-run --list --harness grok`, per the `poteto-mode` skill's `references/harness.md` → Detecting models (`<scripts>` is defined there). It prints one model per line, tab-separated: `provider/model`, then `via <cli>`, then `efforts=<list>` when the CLI reports which efforts that model accepts, then `native` when Grok Build can spawn it natively. For example `xai/grok-4.7<TAB>via grok<TAB>efforts=low,medium,high,xhigh`. Add any model the `spawn_subagent` tool (collect results with `get_command_or_subagent_output`) accepts natively that the list misses. Together these are the detected set. If you cannot detect any, ask the user to paste the `provider/model` values they have access to. Never write a real value you have not confirmed is available. The aliases `inherit-parent` and `auto` are always valid even though they are not detected values.

### 2. Load current state

The default role-to-model mapping is the file shape shown in step 5 below. If `~/.config/pstack/models.md` already exists, read it and treat its `# budget` line, its `bridge permissions` line, and its role values as the current choices. Otherwise start from those defaults. A line whose role is not in step 5, such as `hardest tasks`, `architect runners`, `how explorer`, `how explainer`, `why investigators`, `why synthesizer`, `reflect tooling`, or `reflect judgment, divergent, synthesizer`, is from a retired role. Drop it.

Older defaults put another Gemini model, then `google/gemini-4-neon#high`, in the panel seat. So in any file, a `google/gemini-4-neon#high` entry, or a `gemini-4-*` / `google/gemini-4-*` entry other than `gemini-4-neon-*`, in a panel role (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`) is an old default. Each one becomes `google/gemini-4-neon#xhigh`. A Gemini 4 Neon entry at any other level is the user's choice and stays. Tell the user which entries you replaced.

A file without the `# defaults: 3` line comes from an older setup. That setup wrote a line for every role, so some of its values are old defaults, not choices. Before step 3, replace these values:

- An `arena cross-judge pool` list of exactly one `claude-fable-*` / `anthropic/claude-fable-*` entry, one `claude-opus-*` / `anthropic/claude-opus-*` entry, and one `gemini-*` / `google/gemini-*` entry, in any order, takes the role's step 5 list. Fable and Opus are one vendor, so the Fable entry could judge only where the Opus entry also could.
- A `# budget: unlimited` line becomes `large`, because no role runs above `xhigh`.
- If the file has no `# defaults: 2` line either, an old value is one that matches `grok-*` or `xai/grok-*`. An old value in `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, or `swarm workers` takes the role's step 5 default. In a panel role (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`), a list of exactly one `claude-opus-*` / `anthropic/claude-opus-*` entry and one old value, in either order, takes the role's step 5 list. In any other list, each old value becomes `anthropic/claude-opus-5-5#high`.

Every other value is the user's choice and stays, including an old value in any other role and every `inherit-parent` or `auto` value. Tell the user which values you replaced.

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Prefer `ask_user_question` over free text. Offer these three options with these exact labels, and name the current budget when the file records one. With no file, say that `large` matches the skill defaults.

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) Apply it.** Build the working table from the skill defaults, and on a re-run keep any role you changed by family, list, or alias (`inherit-parent`, `auto`). Families are the ones Phase A of the **arena** skill defines, so Fable is its own family. Each role has a target effort, which is its default's effort moved by the budget. `large` keeps it, `medium` lowers it one step, and `small` lowers it two steps, on the ladder `xhigh` > `high` > `medium` > `low`. No role runs above `xhigh`, and a target at the bottom of the ladder stays there. Most defaults are at `xhigh`, and each budget label names where those land. Set the `#effort` suffix of every real value in the role, panel entries included, to the role's target. If the result is not a detected model, use the same family's detected model with the highest effort at or below the target, else mark the role as needing a choice. If its `efforts=` list omits the target, use the highest listed effort at or below the target. `inherit-parent` and `auto` do not change. So `medium` turns `anthropic/claude-opus-5-5#xhigh` into `anthropic/claude-opus-5-5#high` and `anthropic/claude-opus-5-5#high` into `anthropic/claude-opus-5-5#medium`, and `small` turns them into `anthropic/claude-opus-5-5#medium` and `anthropic/claude-opus-5-5#low`. Gemini 4 Neon runs from `low` to `xhigh` with no `max` effort, so its seat runs at `google/gemini-4-neon#xhigh`, its top value. A Gemini 4 Neon entry in a panel role takes its own target, `xhigh` moved by the budget, so `large` keeps `google/gemini-4-neon#xhigh`, `medium` writes `google/gemini-4-neon#high`, and `small` writes `google/gemini-4-neon#medium`.

**(c) Show the roles and confirm.** Show every role with its model, marking any real value not in the detected set as needing a choice. Also list each line step 2 dropped. Ask whether to accept as-is or change specific roles, offering the detected models at `xhigh` or below plus `inherit-parent` and `auto` (both mean: this role runs on the parent chat model, which is how Auto users stay on Auto) as the options. Prefer `ask_user_question` over free text. For panel roles (arena runners, interrogate reviewers) the value is a list, and one subagent runs per entry, alias entries included, so the list length sets the count. `arena cross-judge pool` is also a list, but Arena runs one judge. It tries only values from a vendor other than the parent's, in list order, so order it by preference. Fable and the other Claude models are one vendor (`anthropic/`). An `inherit-parent` or `auto` value never judges. `swarm workers` is the default model for every worker unless a race or comparison assigns another model per arm.

**(d) Ask about unattended permissions.** Prefer `ask_user_question`. Name the current choice when the file records one, otherwise say the default is `default`. Explain in one sentence each, per the `poteto-mode` skill's `references/harness.md` → Permissions:

- `default`: bridged write runs, loop ticks, and webhook runs keep each harness's sandbox. Safer, but a run that needs the network, a push, or a command outside your allowlist stops with a denial.
- `full`: those runs get `bypassPermissions` or `danger-full-access`, the closest match to upstream's auto-run delegates. Only for machines and repos where you accept that.

Never pick `full` for the user. On `full` in Codex, also tell them to run `./install.sh codex --full-access`, because Codex sets a subagent's sandbox in its agent file.

### 4. Validate

Every real value written must be in the detected set, as `provider/model#effort`, and at `xhigh` or below. `inherit-parent` and `auto` always pass. If a chosen real value is not available, stop and ask again.

### 5. Write the file

Write `~/.config/pstack/models.md` as plain markdown, creating `~/.config/pstack/` if needed. It holds a `# defaults: 3` line, a `# budget` line with the chosen label and the effort that label names, a `bridge permissions` line with the step 3(d) choice, and one line per role, using the same labels poteto-mode uses. Overwrite the whole file so re-runs stay idempotent. Shape:

```
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model (the Parent spawn route). Alias entries in a panel list still count toward its fan-out.
# Every harness reads this file. A value is valid while some installed CLI serves it. Each harness decides native or bridge per spawn.
# defaults: 3
# budget: large (xhigh)
bridge permissions: default
feature, refactoring: anthropic/claude-opus-5-5#xhigh
bug-fix: anthropic/claude-opus-5-5#xhigh
perf-issue: anthropic/claude-opus-5-5#xhigh
hillclimb: anthropic/claude-opus-5-5#xhigh
judgment and prose: anthropic/claude-opus-5-5#xhigh
arena runners: anthropic/claude-fable-5-2#high, anthropic/claude-opus-5-5#high, google/gemini-4-neon#xhigh
arena cross-judge pool: anthropic/claude-opus-5-5#high, google/gemini-4-neon#xhigh
swarm workers: anthropic/claude-opus-5-5#high
interrogate reviewers: anthropic/claude-fable-5-2#high, anthropic/claude-opus-5-5#high, google/gemini-4-neon#xhigh
```

### 6. Confirm

Tell the user the file was written. It applies right away, in every harness, because skills read it each time they spawn. Re-running this skill updates it.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /create-verification-skill." On yes, invoke `/create-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /create-formal-verification-skill." On yes, invoke `/create-formal-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.
