import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page-header";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_app/evolucao")({
  head: () => pageHead("Evolução", "Evolução no FitTrack."),
  component: Page,
});

function Page() {
  return (
    <>
      <PageHeader title="Evolução" />
      <p className="p-4 text-sm text-muted-foreground">Em breve.</p>
    </>
  );
}
