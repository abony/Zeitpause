<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

# Project guide for AI agents

## Stack
TanStack Start (React 19, Vite, file-based routes in `src/routes/`), Tailwind v4, Lovable Cloud (Supabase Auth + Postgres), Cloudflare R2 for media, Lovable AI Gateway for safety scans. Not Next.js.

## Map
- `src/routes/` pages: `/` landing, `/auth`, `_authenticated/` (vault, studio, account) behind sign-in.
- `src/lib/limits.ts` upload rules (single source of truth, tested in `src/test/`).
- `src/lib/vault.functions.ts` server functions (upload start, seal, feed); helpers in `r2.server.ts`, `safety.server.ts`.
- `src/lib/theme.tsx` + `src/styles.css` themes.

## Rules
- Upload limits: photo 2 MB, video 20 MB, voice 10 MB, PDF warn above 5 MB (not blocked); 100 MB hard cap per session. Enforce on server, mirror in UI. Why: client checks can be bypassed.
- Upload-start UTC timestamp is generated on the server only. Why: proof integrity.
- Media goes to R2 via presigned URLs; never store files in the database. Why: size/cost.
- Keep all three themes working when changing colors. Why: user requirement.
- Secrets (R2 keys, LOVABLE_API_KEY) are server-only; never import `*.server.ts` from client code.
- Run `bun run test` after changing `limits.ts`.

## Local dev
`bun install && bun run dev`. Env vars come from Lovable; `.env` holds only public keys.
