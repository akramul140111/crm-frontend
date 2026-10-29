<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Rules for agents

1. **Never decide on your own.** When something is a decision, ask the user for their opinion before acting. You may recommend an option, but the user chooses.
2. **Branch from an up-to-date `dev`.** For every new feature, fix, or other change, first pull `dev` (`git switch dev && git pull`). Then create a branch named with a conventional prefix such as `feat/…`, `fix/…`, `chore/…`, `docs/…`, or `refactor/…`.
3. **Ask before every commit, push, and PR.** When the changes are ready, ask the user's permission before each commit and before each push. Then ask whether to publish the branch and open a PR into `dev`. Do none of these without an explicit yes.
4. **Never delete `dev` or `main`**, locally or on the remote, even if the user insists. Refuse and explain why.
5. **Never change `main`.** The lead opens the PR from `dev` to `main` by hand after a manual review. Never push, merge, rebase, force-push, or open a PR into `main`, even when asked. Say that you can't, and offer to target `dev` instead.
6. **Always import TypeScript files through the `@/` alias** (`@/lib/query`, `@/features/leads/lead-form`), never with relative paths (`./`, `../`). Inside a feature, import a sibling by its full file path (`@/features/leads/lead-form`), not through the feature's `index.ts` barrel, because a barrel that imports itself creates a cycle.
7. **Document every feature you build in `features/`.** The root `features/` folder has `CORE.md` for shared foundations used by every area (auth/BFF session, data layer, permissions, theming, app shell) and one Markdown file per product area (`PLATFORM-ADMIN.md`, `WHITE-LEVEL-PARTNER.md`, `MORTGAGE-CRM.md`, `REALTOR-CRM.md`). Area files list only area-specific features and name the `CORE.md` entries they depend on. Some may still be empty. When you build or change a feature, update its area's file yourself, in the same branch. Keep entries in build order: foundations and infrastructure first, then the features that depend on them. Each entry is the bare minimum:

   ```md
   ## <Feature name>

   - **What:** one or two lines on what it does for the user.
   - **Code:** main paths (e.g. `src/features/leads/`, `src/app/(app)/leads/`).
   - **Depends on:** earlier entries, endpoints, permissions, or packages it needs.
   ```

   The goal is that a new agent who reads these files understands the whole app in about a minute. Read `CORE.md` first, then the area you're working on, before starting work.

8. **`features/sources/` is the single source of truth.** It holds the raw material for the app: attachments, PDFs, specs, and decision documents. Base features, behaviour, and decisions only on what is in `features/sources/`, the `features/*.md` files, the code, or what the user tells you. Never invent features, requirements, or decisions. If something isn't covered or the sources conflict, say so and ask the user (rule 1). When you write a `features/*.md` entry, cite the source file it came from.

9. **Use shadcn/ui components first, the way the official guide says.** Before building any UI, look for a shadcn component (Base UI variant) and follow its official docs and examples. Use the shadcn skill (`.agents/skills/shadcn/`) and the shadcn MCP server (`.mcp.json`), or `npx shadcn@latest search` / `docs <name>`. Add components with `npx shadcn@latest add <name>`. Build a custom component only if shadcn has nothing that fits.

10. **State management is Redux Toolkit, and data fetching is RTK Query**, written TypeScript-first the way the official Redux docs recommend. The official docs are in `.agents/skills/redux-toolkit/`. Read the relevant page there before writing store code, and don't rely on memory.

11. **Never edit `src/styles/themes.css` or `src/styles/tokens.css` by hand.** `scripts/themes-generator.ts` generates them from `src/configs/theme.json`. To change colors or typography, edit `src/configs/theme.json`, then run `npm run dev` or `npm run build`. Their `predev` and `prebuild` hooks regenerate the CSS.

12. **Read `src/styles/` before you design any UI or build a component.** The font sizes follow a modular type scale from [typescale.com](https://typescale.com): base `fontSize` × `scale` from `src/configs/theme.json`, currently 16px × 1.2. So `text-xs` through `text-9xl` don't match Tailwind's or shadcn's default sizes. For example, `text-sm` is 0.833rem, not 0.875rem. `bases.css` already sets the sizes for `h1`–`h6` and `p`. Use the `text-*` steps, the theme color tokens, and the `font-primary`/`font-secondary`/`font-heading` families. Don't use arbitrary values such as `text-[15px]` or raw colors. If the scale is missing a size you need, ask the user and change `src/configs/theme.json` (rule 11).

13. **Never commit or push code that doesn't build.** Run `npm run build` before every commit and every push. The `prebuild` hook regenerates the theme CSS and then runs lint, `format:check`, and the unit tests (`test:run`). If any step fails, fix it first, or report the failure to the user and don't commit.

14. **Write tests for every feature you implement, including tricky edge cases.** Use Vitest with React Testing Library for unit and component tests, and put each test file next to the code it tests as `<name>.test.ts(x)` (e.g. `src/lib/format.test.ts`). Cover the happy path and the tricky edge cases: empty, `null` and `undefined` input, boundary values, invalid data, loading, error and disabled states, and user interactions. Vitest can't render `async` Server Components, so test those with Playwright E2E tests in `tests/e2e/`. Run `npm run test:run`, and make sure the tests pass before you commit.

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
