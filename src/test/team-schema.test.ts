import { describe, expect, it } from "vitest";
import { targetChange, targetPayload } from "@/lib/team-schema";
const base = { targets: Array.from({length:12},()=>({rtd:371041002,rts:13536})), scoped:{}, adjustment:100, source_url:"", mode:"manual" };
describe("official targets", () => {
  it("keeps Rupiah exactly as supplied",()=>{expect(targetPayload.parse(base).targets[0]!.rtd).toBe(371041002);expect(targetPayload.parse(base).targets[0]!.rts).toBe(13536);});
  it("requires 12 months and non-negative finite amounts",()=>{expect(targetPayload.safeParse({...base,targets:[]}).success).toBe(false);expect(targetPayload.safeParse({...base,targets:Array.from({length:12},()=>({rtd:-1,rts:0}))}).success).toBe(false);});
  it("rejects unknown salesman IDs",()=>{expect(targetPayload.safeParse({...base,scoped:{UNKNOWN:base.targets}}).success).toBe(false);});
  it("requires a reason and version for every modification",()=>{expect(targetChange.safeParse(base).success).toBe(false);expect(targetChange.safeParse({...base,expected:0,reason:"Budget revised"}).success).toBe(true);expect(targetChange.safeParse({...base,expected:0,reason:""}).success).toBe(false);});
});
