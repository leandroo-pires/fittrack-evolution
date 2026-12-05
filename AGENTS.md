# FitTrack — regras do projeto

- Stack: TanStack Start (React 19) + Tailwind v4 + shadcn/ui, Supabase (Auth/RLS/RPC/Storage), deploy no Cloudflare Workers.
- Gerenciador de pacotes: **Bun** (`bun install`, `bun run dev`, `bun run build`, `bun run test`).
- Nunca commitar segredos: só `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (públicas) vão ao front; `.env*` fica fora do Git.
- Mudanças de banco devem virar migration em `supabase/migrations/` e respeitar RLS em todas as tabelas.
- `src/routeTree.gen.ts` é gerado automaticamente; não editar.
- Não adicionar compressão de resposta no servidor: o Cloudflare já comprime na borda.
