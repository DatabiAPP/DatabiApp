---
name: start-workday
description: Run the DATABI start-of-workday checks, verify local Playwright CLI and Graphify availability, and refresh the local code graph.
user-invocable: true
---

# Start the DATABI Workday

Run these checks from the Git repository root before starting feature work.

1. Run `git status --short --branch`. Report the current branch, whether there are local changes, and any ahead/behind counts against the locally known upstream. Do not fetch, switch branches, stash, or reset anything.
2. Run `node --version` and `pnpm --version`; report the versions and any mismatch with the [local setup guide](../../../README.md#cómo-correrlo-en-vs-code). In PowerShell, use `pnpm.cmd` if the `.ps1` shim is blocked.
3. Check whether `apps/databi-client/.env` and `apps/databi-server/.env` exist without opening them. Report only missing files; presence does not verify their configuration.
4. Run `playwright-cli --version` to verify the CLI runs. In PowerShell, use `playwright-cli.cmd` if the `.ps1` shim is blocked. Do not launch the browser; this check does not verify Chromium or the app.
5. If `graphify` is on `PATH`, run `graphify update .` for the local code-only refresh. Confirm the command succeeded and `graphify-out/graph.json` exists. Distinguish a rebuild from an up-to-date result or a skipped overwrite, based on the command output. Do not retry with `--force` or invoke semantic extraction. If Graphify is missing, skip the update and keep going.

Report failures without stopping independent checks. For missing tools, point to the [local tools guide](../../../docs/herramientas-locales.md). Do not install tools, start services, run test suites, or change tracked files. Keep Graphify output local.

End with a short summary of the branch, local changes, tool and graph status, and blockers. Do not call the app ready to use unless it was checked separately.
