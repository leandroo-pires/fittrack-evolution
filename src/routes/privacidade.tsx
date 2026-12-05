import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { CONTACT_EMAIL } from "@/lib/config";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/privacidade")({
  head: () =>
    pageHead(
      "Política de privacidade",
      "Quais dados o FitTrack guarda, onde ficam e como apagá-los.",
    ),
  component: PrivacyPage,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function PrivacyPage() {
  return (
    <main className="mx-auto min-h-screen max-w-lg space-y-6 px-5 py-8">
      <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-primary">
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>
      <header>
        <h1 className="font-display text-3xl font-bold">Política de privacidade</h1>
        <p className="mt-1 text-sm text-muted-foreground">Atualizada em 5 de dezembro de 2026</p>
      </header>

      <Section title="O que guardamos">
        <p>
          Seu e-mail e sua senha (a senha é guardada de forma criptografada pelo serviço de login;
          nem o app consegue lê-la), nome e nome de usuário, os exercícios que você cadastra (nome,
          grupo muscular, observações e a mídia que você enviar), suas fichas, o histórico de
          treinos (séries, cargas, repetições e duração) e, se você registrar, medidas corporais e
          fotos de evolução.
        </p>
      </Section>

      <Section title="Onde os dados ficam">
        <p>
          O banco de dados, o login e os arquivos ficam no Supabase. O aplicativo é hospedado no
          Cloudflare. Esses serviços podem usar servidores fora do Brasil. As fontes de texto são
          carregadas do Google Fonts, que recebe o endereço IP de quem abre o app.
        </p>
      </Section>

      <Section title="Quem pode ver">
        <p>
          <strong className="text-foreground">Só você</strong> vê seu histórico, suas medidas e suas
          fotos de evolução. As fotos ficam em armazenamento privado e são exibidas por links
          temporários.
        </p>
        <p>
          <strong className="text-foreground">Fichas compartilhadas:</strong> se você passar o
          código de uma ficha a alguém, essa pessoa recebe uma cópia da ficha e dos exercícios dela
          (nome, grupo muscular, observações e o link da mídia). Seu histórico e suas medidas nunca
          são compartilhados.
        </p>
        <p>
          <strong className="text-foreground">Mídias de exercícios</strong> (imagens e GIFs) ficam
          em armazenamento acessível por link: quem tiver o endereço do arquivo consegue abri-lo.
          Não use nessas mídias fotos suas que você não queira que outras pessoas vejam.
        </p>
      </Section>

      <Section title="O que não fazemos">
        <p>
          Não vendemos seus dados, não mostramos anúncios e não usamos rastreadores de publicidade.
          O app guarda sua sessão de login no próprio navegador. O Cloudflare pode usar cookies
          técnicos de segurança.
        </p>
      </Section>

      <Section title="Seus direitos">
        <p>
          Em <strong className="text-foreground">Perfil → Privacidade e dados</strong> você pode:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>baixar uma cópia dos seus dados em arquivo JSON;</li>
          <li>corrigir seu nome e usuário, e editar ou apagar exercícios, fichas e medidas;</li>
          <li>
            excluir a conta: apaga seu perfil, exercícios, fichas, histórico, medidas e todas as
            fotos. A exclusão é imediata e não pode ser desfeita.
          </li>
        </ul>
        <p>
          Cópias de segurança mantidas pelo provedor, se existirem, são descartadas conforme o ciclo
          dele.
        </p>
      </Section>

      <Section title="Crianças">
        <p>O FitTrack não é voltado a crianças.</p>
      </Section>

      {CONTACT_EMAIL && (
        <Section title="Contato">
          <p>
            Dúvidas ou pedidos sobre seus dados:{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-primary underline underline-offset-4"
            >
              {CONTACT_EMAIL}
            </a>
          </p>
        </Section>
      )}
    </main>
  );
}
