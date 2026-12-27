---
name: deploy-gh
description: >-
  Token-efficient build, commit, push to master, and GitHub Pages deploy check
  for badalona-gta. Use ONLY when the user explicitly asks to commit, push, or deploy.
---

# Deploy Badalona 3D to GitHub Pages

Run ONLY when the user explicitly requests a commit/push/deploy. Never commit unprompted.

## Single-Turn Token-Efficient Procedure

1. Inspect changed files & verify production build, commit, and push in **one chained command** with quiet flags (`-q`, `--short`) to minimize stdout tokens:

```bash
npm run build -- --logLevel warn && git add -A && git status --short && git commit -q -m "<type>: <concise summary>" && git push -q origin master && git log --oneline -1
```

- Derive `<type>: <concise summary>` directly from the `git status --short` / session changes (`feat:`, `fix:`, `refactor:`).
- Ensure no build artifacts (`dist/`), `.cache/`, or `__pycache__/` are staged (`.gitignore` already excludes them).

2. Only if the user asks to wait for/verify GitHub Pages completion, run:

```bash
gh run watch --exit-status $(gh run list --limit 1 --json databaseId --jq '.[0].databaseId')
```

Otherwise, reply in 2–3 lines with the commit hash and live URL: `https://rooom13.github.io/badalona-gta/`.
