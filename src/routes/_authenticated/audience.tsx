import { createFileRoute } from "@tanstack/react-router";
import { teamStateOptions } from "@/lib/team.queries";
import { AudienceView } from "@/components/dcc/presentation";

export const Route = createFileRoute("/_authenticated/audience")({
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
  loader: ({ context }) => context.queryClient.ensureQueryData(teamStateOptions()),
  component: AudiencePage,
});
function AudiencePage() {
  const data = Route.useLoaderData();
  return data.role ? <AudienceView /> : <div className="grid min-h-screen place-items-center bg-background p-6 text-muted-foreground">Peran akun belum ditetapkan. Hubungi admin tim Anda.</div>;
}
