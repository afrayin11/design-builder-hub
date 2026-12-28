import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Panel } from "./ui";
export function useProfile(id: string) {
  return useQuery({ queryKey: ["dcc-profile", id], queryFn: async () => { const r=await supabase.from("profiles").select("display_name,presentation_motion").eq("user_id",id).single(); if(r.error) throw new Error(r.error.message);return r.data; } });
}
export function ProfileSettings({ id }: { id: string }) {
  const q=useProfile(id),cache=useQueryClient();
  const [name,setName]=useState(""),[motion,setMotion]=useState(true);
  useEffect(()=>{if(q.data){setName(q.data.display_name);setMotion(q.data.presentation_motion);}},[q.data]);
  const m=useMutation({mutationFn:async()=>{const r=await supabase.from("profiles").update({display_name:name.trim(),presentation_motion:motion}).eq("user_id",id);if(r.error)throw new Error(r.error.message);},onSuccess:()=>void cache.invalidateQueries({queryKey:["dcc-profile",id]})});
  return <Panel title="Profil dan preferensi" note="Nama dan preferensi tersimpan untuk akun Anda, di semua perangkat.">
    <div className="space-y-4"><div className="space-y-1.5"><Label htmlFor="profile-name">Nama tampilan</Label><Input id="profile-name" value={name} maxLength={100} onChange={e=>setName(e.target.value)} /></div>
      <label className="flex items-center justify-between gap-3 text-sm"><span>Animasi presentasi secara default</span><Switch aria-label="Animasi presentasi secara default" checked={motion} onCheckedChange={setMotion}/></label>
      <button type="button" disabled={m.isPending || !q.data} onClick={()=>m.mutate()} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">Simpan profil</button>
      {(q.error||m.error)&&<p role="alert" className="text-sm text-danger">Profil belum bisa disimpan. Coba lagi.</p>}{m.isSuccess&&!m.isPending&&<p role="status" className="text-xs text-success">Profil tersimpan.</p>}
    </div>
  </Panel>;
}
