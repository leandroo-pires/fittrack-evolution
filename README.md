================================================================================
PROJETO: FITTRACK - PLATAFORMA MOBILE-FIRST DE TREINOS E EVOLUÇÃO CORPORAL
================================================================================

1. VISÃO GERAL E ESCOPO DO PRODUTO
--------------------------------------------------------------------------------
O FitTrack é uma plataforma web Mobile-First (PWA) voltada para o gerenciamento 
de treinos personalizados, cronometragem de sessões e monitoramento da evolução 
corporal, projetada para uso individual e compartilhamento entre amigos.

* Problema: Aplicativos comerciais engessam a criação de exercícios customizados, 
  exigem assinaturas para mídias próprias (GIFs/vídeos) e possuem interfaces 
  poluídas que dificultam o uso rápido entre séries na academia.
* Solução: Interface limpa, otimizada para uso com uma mão no celular, que 
  permite cadastrar exercícios com demonstrações visuais próprias, executar 
  treinos com cronômetro integrado e acompanhar métricas corporais.


2. STACK TECNOLÓGICA E ARQUITETURA (LOVABLE -> GITHUB -> CLOUDFLARE + SUPABASE)
--------------------------------------------------------------------------------
* Prototipação Inicial: Lovable (apenas geração de código inicial)
* Versionamento: GitHub
* Hospedagem Frontend: Cloudflare Pages (Plano Free - banda ilimitada)
* Frontend Framework: React 18 + TypeScript + Vite
* Estilização & UI: Tailwind CSS + Shadcn/UI + Lucide React
* Roteamento: React Router DOM
* Gerenciamento de Estado: TanStack Query (React Query)
* Gráficos: Recharts
* Backend as a Service (BaaS): Supabase (Plano Free independente)
  - Auth: E-mail/Senha
  - Database: PostgreSQL com Row Level Security (RLS)
  - Storage: Buckets para GIFs/imagens de exercícios e fotos de evolução


3. REQUISITOS FUNCIONAIS (RF)
--------------------------------------------------------------------------------
[RF01] Autenticação de Usuários: Cadastro, login e recuperação de senha para 
       que cada usuário tenha seu próprio ambiente isolado.
[RF02] Biblioteca de Exercícios Personalizados: Criar, editar e excluir 
       exercícios com nome, grupo muscular, observações técnicas e upload de 
       imagem, GIF ou link de vídeo curto.
[RF03] Montagem de Fichas de Treino: Criar rotinas (ex.: Treino A, B, C), 
       associar exercícios da biblioteca e definir séries, faixa de repetições 
       e tempo de descanso padrão.
[RF04] Modo Treino Ativo e Cronômetros: Exibir cronômetro total da sessão e 
       temporizador regressivo de descanso entre séries, permitindo marcar 
       séries concluídas e registrar carga (kg) e repetições reais.
[RF05] Histórico e Sobrecarga Progressiva: Exibir a carga e repetições 
       utilizadas no último treino daquele exercício como referência.
[RF06] Registro de Evolução Corporal: Registrar periodicamente peso corporal, 
       percentual de gordura (opcional), medidas circunferenciais (braço, 
       peito, cintura, coxa) e fotos comparativas (frente e lado).
[RF07] Dashboard Analítico: Exibir gráficos de evolução de peso corporal, 
       medidas e frequência de treinos.
[RF08] Compartilhamento de Fichas (Social): Gerar código único para que um 
       amigo importe uma ficha de treino (incluindo os exercícios customizados 
       vinculados) para a própria conta.


4. REQUISITOS NÃO FUNCIONAIS (RNF)
--------------------------------------------------------------------------------
[RNF01] Responsividade Mobile-First: Viewports de 360px a 430px de largura, 
        com botões de ação (iniciar descanso, concluir série) com área de toque 
        mínima de 44x44px na metade inferior da tela.
[RNF02] Suporte PWA: Configurado com manifest.json e ícones para instalação na 
        tela inicial do Android/iOS sem barra de navegador.
[RNF03] Desempenho de Mídia: Limite máximo de 10 MB por upload e carregamento 
        lazy loading para redes móveis (4G/5G).
[RNF04] Persistência em Tempo Real: Estado do treino ativo salvo em 
        localStorage durante a execução para evitar perda de dados caso a tela 
        bloqueie ou o navegador recarregue.
[RNF05] Segurança e Privacidade (RLS): Políticas RLS no PostgreSQL garantindo 
        que dados e fotos de evolução sejam acessíveis apenas ao próprio dono.


5. HISTÓRIAS DE USUÁRIO E CRITÉRIOS DE ACEITAÇÃO
--------------------------------------------------------------------------------
ÉPICO 1: GESTÃO DE EXERCÍCIOS E TREINOS

* US01 - Cadastro de Exercício com Mídia
  Como praticante de musculação, quero cadastrar meus próprios exercícios 
  anexando um GIF ou foto da execução correta, para consultar a postura e 
  amplitude durante o treino.
  Critérios de Aceitação:
  - Permitir upload de arquivos .gif, .jpg, .png ou .webp.
  - Exibir pré-visualização da mídia antes de salvar.
  - Filtrar exercícios por grupo muscular (Peito, Costas, Pernas, Ombros, 
    Braços, Core, Cardio).

* US02 - Criação de Divisão de Treinos
  Como usuário, quero agrupar meus exercícios em fichas nomeadas definindo 
  número de séries e tempo de descanso, para organizar minha semana.
  Critérios de Aceitação:
  - Permitir reordenar a sequência dos exercícios dentro da ficha.
  - Permitir duplicar uma ficha existente.

ÉPICO 2: EXECUÇÃO E CRONOMETRAGEM

* US03 - Registro de Séries e Descanso Automatizado
  Como usuário treinando na academia, quero marcar uma série como concluída e 
  que o cronômetro de descanso inicie automaticamente com alerta visual/sonoro, 
  para manter a intensidade do treino.
  Critérios de Aceitação:
  - Ao marcar o checkbox da série, disparar contagem regressiva baseada no 
    tempo configurado para o exercício (ex.: 90s).
  - Permitir adicionar +15s ou pular o descanso com um toque.
  - Emitir vibração (navigator.vibrate) ao zerar o cronômetro.

ÉPICO 3: EVOLUÇÃO FÍSICA E COMPARTILHAMENTO

* US04 - Acompanhamento Antropométrico
  Como usuário, quero registrar meu peso, medidas e fotos periodicamente, para 
  visualizar meu progresso físico em gráficos e comparações lado a lado.
  Critérios de Aceitação:
  - Gerar gráfico de linha para peso corporal e medidas selecionadas.
  - Permitir selecionar duas datas diferentes para comparar fotos lado a lado.

* US05 - Cópia de Treino entre Amigos
  Como usuário, quero compartilhar o código de uma ficha de treino com um amigo, 
  para que ele possa copiar a estrutura e os exercícios para a conta dele.
  Critérios de Aceitação:
  - Gerar token único de compartilhamento para a ficha.
  - Ao importar, criar uma cópia independente na conta do amigo.


6. MODELAGEM DE DADOS (POSTGRESQL / SUPABASE)
--------------------------------------------------------------------------------
-- Tabela de Perfis
CREATE TABLE profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Biblioteca de Exercícios Personalizados
CREATE TABLE exercises (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  notes TEXT,
  media_url TEXT,
  media_type TEXT CHECK (media_type IN ('image', 'gif', 'video_url')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Fichas de Treino
CREATE TABLE workouts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  share_code TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Exercícios dentro de uma Ficha
CREATE TABLE workout_exercises (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  workout_id UUID REFERENCES workouts(id) ON DELETE CASCADE NOT NULL,
  exercise_id UUID REFERENCES exercises(id) ON DELETE CASCADE NOT NULL,
  order_index INTEGER NOT NULL,
  target_sets INTEGER DEFAULT 3,
  target_reps TEXT DEFAULT '8-12',
  rest_seconds INTEGER DEFAULT 90
);

-- Histórico de Sessões Realizadas
CREATE TABLE workout_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  workout_id UUID REFERENCES workouts(id) ON DELETE SET NULL,
  workout_title TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  completed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Registro de Séries Executadas
CREATE TABLE set_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  workout_log_id UUID REFERENCES workout_logs(id) ON DELETE CASCADE NOT NULL,
  exercise_id UUID REFERENCES exercises(id) ON DELETE SET NULL,
  set_number INTEGER NOT NULL,
  weight_kg NUMERIC(5,2) NOT NULL,
  reps INTEGER NOT NULL
);

-- Evolução Corporal
CREATE TABLE body_metrics (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  recorded_at DATE DEFAULT CURRENT_DATE NOT NULL,
  weight_kg NUMERIC(5,2),
  body_fat_pct NUMERIC(4,1),
  chest_cm NUMERIC(5,1),
  waist_cm NUMERIC(5,1),
  arm_cm NUMERIC(5,1),
  thigh_cm NUMERIC(5,1),
  photo_front_url TEXT,
  photo_side_url TEXT,
  notes TEXT
);


7. CONFIGURAÇÃO DE DEPLOY (CLOUDFLARE PAGES + SUPABASE)
--------------------------------------------------------------------------------
1. Criar conta e projeto diretamente em supabase.com e conectar ao Lovable.
2. Após gerar a estrutura no Lovable, sincronizar o repositório com o GitHub.
3. No Cloudflare Pages: Conectar repositório GitHub -> Build command: 
   "npm run build" -> Output directory: "dist".
4. Adicionar variáveis de ambiente no Cloudflare Pages:
   - VITE_SUPABASE_URL
   - VITE_SUPABASE_ANON_KEY
5. Adicionar arquivo "public/_redirects" no repositório com o conteúdo:
   /* /index.html 200
6. No Supabase (Authentication -> URL Configuration), adicionar a URL gerada 
   pelo Cloudflare Pages (*.pages.dev) em Site URL e Redirect URLs.
================================================================================
