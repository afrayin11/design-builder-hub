import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getTeamUsers, setTeamRole } from "@/lib/team.functions";
import { ROLES, type Role } from "@/lib/dcc";
import { Panel, StatusTag } from "./ui";

export function TeamSettings() {
  const cache = useQueryClient();
  const load = useServerFn(getTeamUsers), save = useServerFn(setTeamRole);
  const q = useQuery({ queryKey: ["dcc-team-users"], queryFn: () => load() });
  const m = useMutation({ mutationFn: save, onSuccess: () => { void cache.invalidateQueries({ queryKey: ["dcc-team-users"] }); } });
  return (
    <Panel flush title="Akun dan peran tim" note="Akun yang baru masuk belum bisa membaca data depo sampai admin menetapkan peran.">
      {q.error ? <p role="alert" className="p-4 text-sm text-danger">Daftar akun belum bisa dimuat.</p> : !q.data ? <p className="p-4 text-sm text-muted-foreground">Memuat akun…</p> : (
        <ul className="divide-y divide-border">{q.data.map((u) => (
          <li key={u.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-5">
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{u.email}</span><span className="block text-xs text-muted-foreground">{u.role === "admin" ? "Admin · akses kelola data" : !u.role ? "Menunggu peran" : ROLES[u.role as Role].tag}</span></span>
            {u.role === "admin" ? <StatusTag tone="good">Admin</StatusTag> : <select disabled={m.isPending} value={u.role ?? ""} aria-label={`Peran ${u.email}`} onChange={(e) => m.mutate({ data: { user_id: u.user_id, role: e.target.value as Role } })} className="h-9 max-w-[10rem] rounded-md border border-border bg-card px-2 text-xs font-semibold"><option value="" disabled>Belum ditetapkan</option>{(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}</select>}
          </li>
        ))}</ul>
      )}
      {m.error && <p role="alert" className="px-4 pb-3 text-sm text-danger">Peran belum tersimpan. Coba lagi.</p>}
    </Panel>
  );
}
