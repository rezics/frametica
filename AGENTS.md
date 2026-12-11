# Frametica development

- Use BrowserOS Neo first for interactive browser debugging and live YouTube smoke tests. Use a task-owned tab and leave the user's installed scripts and existing tabs in place.
- Prefer the Neo MCP tools when they are registered. Otherwise, use `scripts/neo.mjs` with the MCP URL shown in Neo. Local ports can vary by installation.
- Default to the smallest useful verification for each change. Use `git diff --check` for documentation, `pnpm check` when static checks are relevant, and targeted Playwright tests for behavior changes.
- Run the full `pnpm test` suite or a live YouTube smoke test only when focused checks cannot confirm the reported behavior or the user requests it. Leave broader acceptance testing to the user.
- After verifying a change, create its local Git commit as part of completing the task. Keep unrelated changes in separate commits and stage only the files or hunks that belong to each change.
