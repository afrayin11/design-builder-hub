import { describe,expect,it } from "vitest";
import { calcStock,statusOf } from "@/lib/stock-calc";
import type { StockRow } from "@/lib/stock";
const row:StockRow={code:"UJI",name:"Product",group:"PET",pack:"12 / 450 Ml",ctn:100,pcs:0,value:5000000,price:50000,nonSale:false,cat:"PET",macro:"RTD"};
describe("shared stock calculation",()=>{
 it("keeps effective stock = on hand + BDP, DOI = effective / daily demand, request to 45 days",()=>{const [x]=calcStock([row],{UJI:{a3:10,a6:5}},{},"a3",{UJI:50},{});expect(x).toMatchObject({eff:150,avg:10,doi:15,req:300,value:5000000});});
 it("manual price values effective stock, empty uses file value",()=>{expect(calcStock([row],{},{},"a3",{UJI:50},{UJI:100000})[0]!.value).toBe(15000000);expect(calcStock([row],{},{},"a3",{UJI:50},{})[0]!.value).toBe(5000000);});
 it("selling products are never classified non-sale",()=>{expect(calcStock([{...row,nonSale:true}],{UJI:{a3:10,a6:5}},{},"a3",{},{})[0]).toMatchObject({nonSale:false,avg:10});});
 it("preserves existing DOI boundaries",()=>{expect([14.9,15,30,31,59,59.1].map(statusOf)).toEqual(["kritis","waspada","waspada","aman","aman","over"]);});
});
