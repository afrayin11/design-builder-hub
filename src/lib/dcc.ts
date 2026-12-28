export type ModId = "overview" | "sales" | "outlet" | "brand" | "stock" | "alerts" | "report" | "data" | "target" | "settings";
export type Role = "spv" | "asm" | "sm";
/** Management perspectives assigned to authenticated accounts by System Admin; never a self-service role switch. */
export const ROLES: Record<Role, { label: string; tag: string; focus: string }> = {
  spv: { label: "SPV", tag: "Act & Control", focus: "Tindakan harian: salesman, outlet, dan stok yang perlu ditangani sekarang." },
  asm: { label: "ASM", tag: "Analyze & Optimize", focus: "Perbandingan salesman, channel, dan kemasan untuk menutup gap." },
  sm: { label: "Sales Manager", tag: "Monitor & Decide", focus: "Gambaran bisnis, pertumbuhan, risiko, dan keputusan." },
};
