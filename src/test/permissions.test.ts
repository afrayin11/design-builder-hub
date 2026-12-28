import { describe,expect,it } from "vitest";
import { permissions } from "@/lib/permissions";
describe("DCC role permissions",()=>{
 it("System Admin has full data, user, configuration and approval rights",()=>{expect(permissions("sm",true)).toEqual({writeData:true,manageUsers:true,configureSystem:true,approveTargets:true});});
 it("Sales Manager can write official data/targets but has no admin powers",()=>{expect(permissions("sm",false)).toEqual({writeData:true,manageUsers:false,configureSystem:false,approveTargets:false});});
 it.each(["asm","spv",null] as const)("%s has read-only data and target access",(role)=>{expect(permissions(role,false)).toEqual({writeData:false,manageUsers:false,configureSystem:false,approveTargets:false});});
});
