import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/treinos" });
  },
  head: () => ({
    meta: [
      { title: "FitTrack — Treinos e evolução" },
      {
        name: "description",
        content: "Gerencie seus treinos de musculação e acompanhe sua evolução corporal.",
      },
      { property: "og:title", content: "FitTrack — Treinos e evolução" },
      {
        property: "og:description",
        content: "Gerencie seus treinos de musculação e acompanhe sua evolução corporal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
