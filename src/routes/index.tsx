import { createFileRoute } from "@tanstack/react-router";
import { AuthScreen } from "@/components/dcc/AuthScreen";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SOSRO Distribution Command Center" },
      { name: "description", content: "Dasbor eksekutif Sosro: target vs realisasi, kinerja salesman, outlet, kemasan, stok dan DOI, serta mode presentasi." },
      { property: "og:title", content: "SOSRO Distribution Command Center" },
      { property: "og:description", content: "Target vs realisasi, kinerja salesman, outlet, kemasan, stok dan DOI dalam satu dasbor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthScreen,
});

