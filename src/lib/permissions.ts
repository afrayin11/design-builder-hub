import type { Role } from "@/lib/dcc";
/** UI permissions only. All writes and role assignment are separately enforced by database RPCs. */
export function permissions(role: Role | null, admin: boolean) {
  return { writeData: admin || role === "sm", manageUsers: admin, configureSystem: admin, approveTargets: admin };
}
