# Portfolio agent guidelines

## Local commands

- After pulling changes, run `bun install --frozen-lockfile`. CI uses Bun with the committed lockfile, and the Vite+ installer does not handle this project's Bun package manager.
- Run `bun run dev` for the vinext development server on port 8787 and `bun run build` for a production build. These scripts select vinext as the entry point.
- Run `bun run check` and `bunx --no-install vp test` before handing off changes. CI runs formatting, linting, and type checking separately through `bun run fmt`, `bun run lint`, and `bun run typecheck`.
- Use the Vite+ wrappers for formatting, linting, tests, and one-off tool binaries (`vp dlx`). Import test APIs from `vite-plus/test` and avoid installing the bundled tools separately. Fix lint violations in the implementation and leave lint rules enabled.

## Project decisions

- Use [the PS2 startup video](docs/assets/PS2%20Startup%20Screen.mp4) as the source of truth for visual parity. Follow the [visual verification procedure](docs/VERIFICATION.md) when checking changes against it.
- Open secret-bearing local configuration such as `.env*`, `.dev.vars`, `.prod.vars`, or `.env.keys` only when the user explicitly asks for the specific file or value. Use committed documentation and source for the schema. Ask for a non-secret subset if more context is needed.
- Write project Markdown in GitHub Flavored Markdown.

## Working notes

- For non-trivial work, write a checklist in `.agents/memory/todo.md` before implementation. Share the plan, update it as you verify each step, and record the result there.
- Review `.agents/memory/lessons.md` at the start if it exists. Record reusable lessons there after user corrections.
- Consult the relevant project docs when they affect a decision. Use subagents for independent exploration or verification when the task permits delegation.
