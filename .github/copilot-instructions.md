# Copilot instructions

## Project overview

- **Stack:** TanStack Start with React 19 and Vite, Tailwind CSS v4, Supabase Auth/Postgres through Lovable Cloud, Cloudflare R2 for media, and the Lovable AI Gateway for safety scans.
- **Routes:** `src/routes/` contains the file-based pages, including the landing page, auth page, and authenticated vault/studio/account pages.
- **UI:** `src/components/` contains shared and vault components; `src/hooks/` contains React hooks.
- **Integrations and server logic:** `src/integrations/supabase/` contains Supabase clients and auth helpers. `src/lib/` contains shared utilities, upload limits, vault functions, and server-only R2 and safety helpers.
- **Tests and assets:** `src/test/` contains Vitest tests; `public/` contains static assets.
- **Managed database files:** `supabase/` and `drizzle/` contain database configuration/schema artifacts. Lovable manages database schema changes; do not edit migrations or schema files directly.

## Commands

- Install dependencies: `bun install`
- Run the development server: `bun run dev`
- Build: `bun run build`
- Run tests: `bun run test`
- Lint: `bun run lint`

Use the scripts in `package.json` as the source of truth for available commands. Run `bun run test` when changing `src/lib/limits.ts`.

## Secrets and generated files

- Never commit `.env` files, credentials, API keys, tokens, private keys, or other secrets. Keep local secrets out of source control; use Lovable-managed secrets for deployed configuration.
- `.env.example` may contain environment variable names with blank values only. Never copy real values into it.
- Keep secrets such as the Supabase service-role key and R2 credentials server-side. Never expose them in browser code or import `*.server.ts` modules into client code.
- Do not edit files marked as automatically generated.
- Keep all three themes (Dark, Light, Warm) working when changing colors.
