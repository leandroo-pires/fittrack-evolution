# FitTrack Evolution

PWA mobile-first para acompanhar treinos, executar a ficha com timer de descanso, manter uma biblioteca de exercícios com mídia e registrar a evolução corporal.

## Stack

- **Frontend:** React 19, TypeScript, TanStack Start/Router/Query, Tailwind CSS v4, shadcn/ui
- **Backend:** Supabase (PostgreSQL, Auth, RLS, RPCs e Storage)
- **Hospedagem:** Cloudflare Workers (build via Nitro)
- **Runtime/pacotes:** Bun

## Pré-requisitos

- [Bun](https://bun.sh/) 1.x
- Projeto no [Supabase](https://supabase.com/)
- Conta no [Cloudflare](https://dash.cloudflare.com/) (deploy)

## Setup local

```bash
git clone https://github.com/leandroo-pires/fittrack-evolution.git
cd fittrack-evolution
bun install
cp .env.example .env.local   # preencha com a URL e a anon key do Supabase
bun run dev
```

## Supabase

O banco precisa ter tabelas, políticas RLS, triggers e as RPCs `save_workout`, `finish_workout`, `import_workout` e `delete_my_account`, além dos buckets:

| Bucket           | Acesso                                   |
| ---------------- | ---------------------------------------- |
| `exercise-media` | público                                  |
| `avatars`        | público                                  |
| `progress-photos`| privado, restrito à pasta do próprio UID |

O schema fica versionado em `supabase/` (veja `supabase/README.md`; comandos `bun run db:pull` e `db:push`).

Em Authentication > URL Configuration, cadastre a URL de produção e `http://localhost:8080` como redirects permitidos.

## Scripts

| Comando             | O que faz              |
| ------------------- | ---------------------- |
| `bun run dev`       | servidor de desenvolvimento |
| `bun run build`     | build de produção      |
| `bun run test`      | testes (Vitest)        |
| `bun run lint`      | ESLint + Prettier      |
| `bun run db:pull`   | exporta o schema do Supabase para `supabase/migrations/` |

## Deploy (Cloudflare)

Pushes na `main` disparam o build no Cloudflare. Mantenha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis de ambiente (Production e Preview), definidas **antes** do build, pois o Vite as embute no bundle.
