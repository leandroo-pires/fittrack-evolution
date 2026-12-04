# FitTrack Evolution

Crie o frontend do FitTrack, uma aplicação web Mobile-First para gerenciamento de treinos de musculação e evolução corporal, com tema Dark Mode moderno (fundo #09090B, cards #18181B e destaque em verde-esmeralda #10B981).

IMPORTANTE SOBRE BACKEND:

NÃO ative nem utilize o Lovable Cloud.

Utilize exclusivamente a conexão já configurada com a minha instância externa do Supabase via @supabase/supabase-js (lendo VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY).

As tabelas (profiles, exercises, workouts, workout_exercises, workout_logs, set_logs, body_metrics) e os buckets (exercise-media e progress-photos) já existem no meu banco Supabase — apenas integre o frontend a eles sem tentar criar ou migrar infraestrutura.

Estrutura e Funcionalidades:

Autenticação e Navegação: Login/Cadastro com Supabase Auth e barra inferior fixa (Bottom Navigation Bar) com 4 abas: Treinos, Exercícios, Evolução e Perfil.

Aba Exercícios: Filtro por grupo muscular, busca por nome e cadastro/edição de exercícios (campos: name, muscle_group, notes, media_url, media_type) com upload de GIF/imagem para o bucket exercise-media.

Aba Treinos: Criação de fichas (workouts e workout_exercises) com séries, repetições, descanso em segundos e botão "Iniciar Treino".

Tela de Treino Ativo: Cronômetro geral da sessão no topo, exibição da mídia do exercício, histórico da última carga/reps, inputs grandes de Carga (kg) e Reps, e cronômetro regressivo flutuante de descanso ao concluir cada série (com +15s, Pular, navigator.vibrate e backup em localStorage).

Aba Evolução: Formulário integrado à tabela body_metrics (peso, % gordura, medidas e fotos frente/lado no bucket privado progress-photos), gráfico de linha com Recharts e comparador de fotos lado a lado entre duas datas.

Aba Perfil: Dados do usuário, importação de treino por share_code e logout.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/fc230abd-9e46-4382-a4e5-7d76bba7bffe).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
