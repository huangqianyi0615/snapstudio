---
project: snapstudio
language: typescript
verify_cmd: "pnpm test && pnpm build"
extra_path:
  - /opt/homebrew/bin
  - /opt/homebrew/sbin
forbidden_paths:
  - package.json
  - pnpm-lock.yaml
  - pnpm-workspace.yaml
  - WORKFLOW.md
  - src-tauri
  - .github
  - LICENSE
---
# SnapStudio Agent Workflow

- Always read `DESIGN.md` and `docs/ROADMAP.md` before proposing or coding changes.
- Keep every order atomic (1–3 files) and verify with `pnpm test && pnpm build` before committing.
- Never install new npm dependencies or modify `package.json` / `pnpm-lock.yaml` inside sandbox orders.
- Preserve zero-CDN offline usability, 0px horizontal overflow at 1280px & 390px, and crisp Apple/OpenDesign visual polish.
