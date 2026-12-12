---
name: "architect"
description: "Use before writing code that crosses a function boundary (new module, interface, state shape, cross-cutting feature) or for '/architect', 'design this', 'what should the architecture be'. Explores structurally different shapes before implementing."
metadata:
  "opencode/slash": "true"
  "opencode/autoinvoke": "false"
---

# Architect

Before writing code, trace every system the change touches, then sketch two different shapes for it (types, signatures, module boundaries) and pick the one where each piece of state has one owner, each task has one way to do it, and callers need to know least. Redesign instead of patching if workarounds repeat.

For a large or contested design, run the **arena** skill instead of sketching alone.
