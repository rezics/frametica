# Frametica development

- Use BrowserOS Neo first for interactive browser debugging and live YouTube smoke tests. Use a task-owned tab and leave the user's installed scripts and existing tabs in place.
- Prefer the Neo MCP tools when they are registered. Otherwise, use `scripts/neo.mjs` with the MCP URL shown in Neo. Local ports can vary by installation.
- Keep automated regression tests in Playwright. Test builds with `pnpm check` and `pnpm test`, and use Neo to inspect the actual page when debugging player layouts or userscript behavior.
- After verifying a change, create its local Git commit as part of completing the task. Keep unrelated changes in separate commits and stage only the files or hunks that belong to each change.
