# Set up pstack

In this page you install the plugin, pick which models pstack uses, and run your first task. Setup is one command plus a short conversation.

## Install the plugin

{{#if claude}}In Claude Code, add this repo's marketplace and install the plugin:

```text
/plugin marketplace add <path-or-git-url-of-mashed-poteto>
/plugin install pstack@mashed-poteto
```

`/plugin` lists pstack as installed. Start a new session so the skills load.
{{/if}}{{#if codex}}Add this repo's marketplace to Codex, then install pstack from the plugin browser:

```text
codex plugin marketplace add <path-or-git-url-of-mashed-poteto>
```

Then run `codex plugin add pstack`, or open `/plugins` in a Codex session and install it there. Codex plugins can't carry subagents, so also run `./install.sh codex --plugin` from a clone to install pstack's four agents. Start a new session so the skills load.
{{/if}}{{#if grok}}From a clone of mashed-poteto, run:

```text
grok plugin install ./dist/grok
```

Start a new session so the skills load.
{{/if}}{{#if opencode}}From a clone of mashed-poteto, run:

```text
./install.sh opencode
```

It copies the skills and agents into your user-level OpenCode config. Start a new session so they load.
{{/if}}{{#if agy}}From a clone of mashed-poteto, run:

```text
agy plugin install ./dist/agy
```

Start a new session so the skills and agents load.
{{/if}}
`./install.sh <claude|codex|opencode|grok|agy|all>` also works for any harness. It installs at user level and refuses to overwrite a skill with the same name unless you pass `--force`.


## Pick your models

Run:

```text
/setup-pstack
```

[`/setup-pstack`](../../skills/setup-pstack/SKILL.md) detects the models you have access to, asks for a reasoning budget, shows you each role (code delegates, judgment, the review panels), and asks what you want. Answer the questions. It writes {{models_file}}, a small file every pstack skill reads.

The defaults are the same as the `large` budget. Code, prose, and judgment run on Opus 5.5 at `xhigh` reasoning, and the review panels and swarm workers run at `high`. No role runs above `xhigh`. Outside a review panel, Fable 5.2 runs only when you name it for a task or after two Opus 5.5 runs of the same brief fail their check. `medium` lowers each role one level and `small` lowers it two, and both spend fewer tokens.

You only override what you care about. A role with no line in the file keeps the skill's default. To restore a default, delete that role's line. A rerun of `/setup-pstack` keeps any role whose model differs from the default. When a default changes, a file written before the change still pins the old default until you run `/setup-pstack` again. That run replaces the old defaults it recognizes, tells you which, and keeps your other choices. To drop a pin it does not recognize, delete that role's line or the file first.

You might be wondering what happens if you'd rather a role ran on your chat's own model. Set a role to `inherit-parent` or `auto` and pstack omits the subagent `model` field, so the subagent inherits your parent chat model. Both values mean the same thing, and neither is a model slug. For a panel role the value is a list, and one subagent runs per entry, so the list length sets the panel size. Setup also configures `swarm workers`, the default model for every `/swarm` worker unless a race names a model for each arm.

pstack's defaults mix model families. A role on a model {{harness}} can't run in a subagent goes through `pstack-run`, which hands the prompt to the CLI that serves that model (`claude`, `codex`, `grok`, `agy`, or `opencode`). That CLI has to be installed and logged in. `pstack-run --list` shows every model this machine can reach, and [`harness.md`](../../skills/poteto-mode/references/harness.md#spawning) has the details.

## Accept the verification offers, or don't

At the end of setup, `/setup-pstack` looks for a way to prove app behavior in your project, either a `verify-*` skill or an existing harness. If it finds neither, it offers once to generate one with [`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md).

Say yes and it writes `verify-<app>/` under {{project_skills_dir}}, a project-local skill that teaches agents to drive your app the way a user does. It proves the skill works once before handing it over. Say no and setup moves on. You can run `/create-verification-skill` yourself any time. [Verify and ship](./06-verify-and-ship.md#create-a-project-verification-skill) covers it in depth.

If you're new to pstack, say yes. An agent that can check its own work keeps going until the check passes. An agent that can't hands every result back to you to check by hand. Of everything in this guide, the verification skill pays off the most.

Then setup offers once to generate a formal verification skill with [`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md), unless the project already has one. Tests check the cases someone thought to write. A formal verification skill checks one key property of your code, such as "a job never runs twice at once", in every case within a stated scope. Say yes when your code has concurrency, retries, a state machine, or a parser, where a bug is costly and tests rarely reach the case that breaks. Otherwise say no, and run it later if that changes. [Verify and ship](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill) covers it.

After setup, start a new chat. The model file applies to new sessions.

## Keep the cost in check

pstack spends extra tokens on subagents and review panels. That's the price of the rigor. To spend fewer:

- Rerun `/setup-pstack` and pick a smaller reasoning budget or cheaper models. A strong model in the main chat with cheaper, faster models in the code roles is a good split.
- Set a role to `auto` or `inherit-parent` so it runs on the chat's own model.
- Shorten a panel list. Each entry runs one subagent.
- Save `/poteto-mode` for work that needs rigor. A small, obvious edit doesn't.

## Run your first task

Pick something real but small, and describe it the way you'd describe it to a colleague:

```text
/poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.
```

Watch the todo list. Its first items are the matched playbook's steps copied in, the Feature playbook for this prompt.

From here you can type normal follow-ups. Typing `/poteto-mode` attaches the skill to one message, and it fades as the chat moves on. To keep it on, turn on sticky mode once from a terminal:

```text
pstack-mode on --harness {{id}}
```

If the installer didn't put the pstack tools on your `PATH`, run it from the `scripts/pstack/` directory of the installed `poteto-mode` skill. It adds a marked block to your user-level {{instructions_file}}, so every new session applies `/poteto-mode` when a playbook matches or the task needs rigor, and stays out of the way otherwise. `pstack-mode off --harness {{id}}` removes it. [Sticky mode](../../skills/poteto-mode/references/harness.md#sticky-mode) has the details.

Next: [Route work through `/poteto-mode`](./02-poteto-mode.md).
