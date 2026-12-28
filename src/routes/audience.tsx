import { createFileRoute } from "@tanstack/react-router";
import { AudienceView } from "@/components/dcc/presentation";

export const Route = createFileRoute("/audience")({
  head: () => ({
    meta: [
      { title: "Layar Audiens · SOSRO DCC" },
      { name: "description", content: "Layar audiens Mode Presentasi SOSRO Distribution Command Center." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Layar Audiens · SOSRO DCC" },
      { property: "og:description", content: "Layar audiens Mode Presentasi SOSRO Distribution Command Center." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AudienceView,
});
