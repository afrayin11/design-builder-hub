import type { ModId } from "@/lib/dcc";

export type Priority = "tinggi" | "sedang" | "rendah";
export interface Alert {
  id: string; priority: Priority; module: ModId;
  /** what happened */ title: string; /** why it matters */ why: string; /** business impact */ impact: string;
  period: string; /** action to consider */ action: string;
}
export interface AlertIn {
  /** sales figures are example data, not the depot's own */ sample: boolean; stockSample: boolean;
  period: string; prevYear: number; fmt: (v: number) => string;
  real: number; target: number; ly: number;
  reps: { name: string; real: number; target: number }[];
  missingTarget: string[];
  critical: { code: string; name: string; doi: number }[]; criticalN: number;
  overN: number; overValue: number;
  packs: { cat: string; gwt: number; ly: number }[];
  outlets: { name: string; value: number; ly?: number | undefined }[];
}
const p1 = (v: number) => `${(v * 100).toFixed(1)}%`;
const RANK: Record<Priority, number> = { tinggi: 0, sedang: 1, rendah: 2 };

/**
 * Alerts for the active filters, only from figures that exist.
 * Priority: achievement below 90% of target, any SKU below 15 days of stock, or a
 * salesman below 80% = tinggi; other shortfalls = sedang; confirmations = rendah.
 */
export function buildAlerts(x: AlertIn): Alert[] {
  const out: Alert[] = [], { fmt, period } = x;
  if (x.sample) {
    out.push({ id: "no-sales", priority: "tinggi", module: "data", title: "Data penjualan belum terhubung", why: "Angka penjualan di layar adalah data contoh, bukan transaksi depo.", impact: "Pencapaian, ranking salesman, dan outlet belum bisa dipakai untuk keputusan.", period: "Semua periode", action: "Hubungkan sheet penjualan atau unggah CSV DMS di Data Center." });
  } else {
    if (x.target > 0) {
      const ach = x.real / x.target, gap = x.real - x.target;
      if (ach < 1) {
        const worst = x.reps.filter((r) => r.target > 0 && r.real < r.target).sort((a, b) => (a.real - a.target) - (b.real - b.target)).slice(0, 2).map((r) => r.name);
        out.push({ id: "ach", priority: ach < 0.9 ? "tinggi" : "sedang", module: "sales", title: `Pencapaian ${p1(ach)} — di bawah target`, why: "Realisasi belum menutup target periode ini.", impact: `Defisit ${fmt(Math.abs(gap))} terhadap target ${fmt(x.target)}.`, period, action: worst.length ? `Tinjau rencana kunjungan dan order ${worst.join(" dan ")}, penyumbang gap terbesar.` : "Tinjau rencana penjualan untuk menutup defisit." });
      } else out.push({ id: "ach", priority: "rendah", module: "sales", title: `Pencapaian ${p1(ach)} — target tercapai`, why: "Realisasi sudah melampaui target periode ini.", impact: `Surplus ${fmt(gap)} di atas target ${fmt(x.target)}.`, period, action: "Pertahankan ritme dan amankan ketersediaan stok." });
    }
    if (x.ly > 0 && x.real < x.ly) {
      const g = x.real / x.ly - 1;
      out.push({ id: "yoy", priority: g < -0.1 ? "tinggi" : "sedang", module: "overview", title: `Realisasi turun ${p1(Math.abs(g))} dibanding ${x.prevYear}`, why: "Penjualan lebih rendah dari periode yang sama tahun lalu.", impact: `Selisih ${fmt(x.ly - x.real)} dari ${fmt(x.ly)} tahun lalu.`, period, action: "Periksa channel dan kemasan yang turun di Brand & Product." });
    }
    const below = x.reps.filter((r) => r.target > 0 && r.real < r.target).sort((a, b) => a.real / a.target - b.real / b.target);
    if (below.length) {
      const low = below[0]!;
      out.push({ id: "reps", priority: low.real / low.target < 0.8 ? "tinggi" : "sedang", module: "sales", title: `${below.length} dari ${x.reps.length} salesman di bawah target`, why: "Gap per salesman menentukan pencapaian depo.", impact: below.slice(0, 3).map((r) => `${r.name} ${p1(r.real / r.target)}`).join(" · "), period, action: `Mulai dari ${low.name}: tinjau outlet aktif dan jadwal kunjungannya.` });
    }
    if (x.missingTarget.length) out.push({ id: "target", priority: "sedang", module: "target", title: `Target belum diisi untuk ${x.missingTarget.length} salesman`, why: "Tanpa target sendiri, pencapaian dihitung dari proporsi baseline.", impact: x.missingTarget.join(", "), period: "Target 2026", action: "Isi target per salesman atau Sync sheet target di Target Management." });
    const pk = x.packs.filter((p) => p.ly > 0 && p.gwt < 0).sort((a, b) => a.gwt - b.gwt);
    if (pk.length) out.push({ id: "pack", priority: "sedang", module: "brand", title: `${pk.length} kategori kemasan turun dibanding ${x.prevYear}`, why: "Penurunan per kemasan menunjukkan di mana volume hilang.", impact: pk.slice(0, 3).map((p) => `${p.cat} ${p1(p.gwt)}`).join(" · "), period, action: `Tinjau distribusi dan program ${pk[0]!.cat}.` });
    const down = x.outlets.filter((o) => (o.ly ?? 0) > 0 && o.value < o.ly!).sort((a, b) => (a.value - a.ly!) - (b.value - b.ly!));
    if (down.length) out.push({ id: "outlet", priority: "sedang", module: "outlet", title: `${down.length} outlet teratas turun dibanding ${x.prevYear}`, why: "Outlet teratas menyumbang porsi terbesar realisasi.", impact: down.slice(0, 2).map((o) => `${o.name} −${fmt(o.ly! - o.value)}`).join(" · "), period: "Kumulatif tahun berjalan", action: "Jadwalkan kunjungan untuk memastikan penyebab penurunannya." });
  }
  if (x.stockSample) {
    out.push({ id: "no-stock", priority: "sedang", module: "data", title: "Data stok belum terhubung", why: "Stok dan DOI di layar adalah data contoh.", impact: "SKU kritis dan overstock belum mencerminkan gudang depo.", period: "Posisi stok", action: "Hubungkan sheet stok atau unggah file stok DMS di Data Center." });
  } else {
    if (x.criticalN) out.push({ id: "critical", priority: "tinggi", module: "stock", title: `${x.criticalN} SKU kritis (DOI di bawah 15 hari)`, why: "Stok bisa habis sebelum kiriman berikutnya tiba.", impact: x.critical.slice(0, 3).map((s) => `${s.name} ${s.doi.toFixed(1)} hari`).join(" · "), period: "Posisi stok saat ini", action: "Ajukan permintaan atau percepat BDP untuk SKU tersebut." });
    if (x.overN) out.push({ id: "over", priority: "sedang", module: "stock", title: `${x.overN} SKU overstock (DOI di atas 59 hari)`, why: "Stok berlebih menahan modal dan berisiko kedaluwarsa.", impact: `Nilai stok tertahan ${fmt(x.overValue)}.`, period: "Posisi stok saat ini", action: "Tahan order SKU ini dan dorong sell-out lewat salesman." });
  }
  return out.sort((a, b) => RANK[a.priority] - RANK[b.priority]);
}
