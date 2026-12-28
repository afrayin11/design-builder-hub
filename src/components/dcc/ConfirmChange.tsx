import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export interface ChangeRequest { title: string; description: string; needsReason: boolean; run: (reason: string) => Promise<void> }
export function ConfirmChange({ request, close }: { request: ChangeRequest | null; close: () => void }) {
  const [reason, setReason] = useState(""), [busy, setBusy] = useState(false);
  return <Dialog open={!!request} onOpenChange={(o) => { if (!o && !busy) close(); }}><DialogContent><DialogHeader><DialogTitle>Konfirmasi {request?.title}</DialogTitle><DialogDescription>{request?.description}</DialogDescription></DialogHeader>
    {request?.needsReason && <div className="space-y-2"><Label htmlFor="change-reason">Alasan perubahan</Label><Input id="change-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Misalnya: revisi budget yang disetujui tim" maxLength={1000} /><p className="text-xs text-muted-foreground">Minimal 5 karakter. Disimpan bersama nilai lama dan baru dalam riwayat target.</p></div>}
    <p className="text-xs text-muted-foreground">Data tim terakhir yang berhasil disimpan tetap dipakai jika validasi gagal, data duplikat, atau pengguna lain sudah mengubahnya.</p>
    <div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={close} className="rounded-md border border-border px-4 py-2 text-sm">Batal</button><button type="button" disabled={busy || (!!request?.needsReason && reason.trim().length < 5)} onClick={async () => { if (!request) return; setBusy(true); try { await request.run(reason.trim()); close(); } finally { setBusy(false); } }} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{busy ? "Memproses…" : "Konfirmasi dan lanjutkan"}</button></div>
  </DialogContent></Dialog>;
}
