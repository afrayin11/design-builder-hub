import { queryOptions } from "@tanstack/react-query";
import { getTeamState, getTeamUsers } from "@/lib/team.functions";
export const teamStateOptions = () => queryOptions({ queryKey: ["dcc-team-state"], queryFn: () => getTeamState(), staleTime: 30_000, refetchInterval: 30_000 });
export const teamUsersOptions = () => queryOptions({ queryKey: ["dcc-team-users"], queryFn: () => getTeamUsers(), staleTime: 10_000 });
export type TeamState = Awaited<ReturnType<typeof getTeamState>>;
