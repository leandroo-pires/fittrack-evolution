import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { friendsQuery, incomingCount } from "@/lib/friends";

/** Pedidos de amizade pendentes (para o selo da aba Amigos); recarrega ao voltar ao app. */
export function useFriendBadge(): number {
  const { user } = useAuth();
  const { data } = useQuery({
    ...friendsQuery(user?.id ?? ""),
    enabled: !!user,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
  return incomingCount(data);
}

/** O item "Amigos" também fica ativo nas telas de perfil de amigo (/amigo/...). */
export function useIsNavActive(to: string): boolean {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (to === "/amigos") return pathname.startsWith("/amigo");
  return pathname === to || pathname.startsWith(`${to}/`);
}
