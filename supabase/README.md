# Supabase — schema versionado

O banco (tabelas, RLS, triggers e RPCs `save_workout`, `finish_workout`, `import_workout`, `delete_my_account`) deve viver em `supabase/migrations/`.

## Exportar o que já existe no projeto

```bash
bun run db:login                 # abre o navegador para autenticar
bun run db:link                  # escolha o projeto (pede a senha do banco)
bun run db:pull                  # gera supabase/migrations/<timestamp>_remote_schema.sql
git add supabase && git commit -m "chore(db): versiona schema do Supabase"
```

Se você ainda tiver o `fittrack_schema.sql` do escopo, ele também pode ser copiado como `migrations/<timestamp>_init.sql`, mas prefira o `db:pull`: reflete o que está de fato em produção.

## Fluxo daqui para frente

1. `bunx supabase migration new nome_da_mudanca` e escreva o SQL.
2. Toda tabela nova precisa de `enable row level security` + políticas.
3. `bun run db:push` aplica no projeto linkado.

## Storage

Os buckets (`exercise-media`, `avatars` públicos; `progress-photos` privado) são linhas da tabela `storage.buckets`, que o `db:pull` pode não trazer. Se for recriar o projeto, crie-os no painel (Storage) e confira as políticas por `auth.uid()` no bucket privado.
