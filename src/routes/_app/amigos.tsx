import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, ChevronRight, Copy, Loader2, Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { UserAvatar } from "@/components/app/user-avatar";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import {
  friendsQuery,
  searchProfiles,
  type FriendRelation,
  type FriendRow,
  type ProfileHit,
} from "@/lib/friends";
import { pageHead } from "@/lib/head";
import { profileQuery } from "@/lib/queries";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/_app/amigos")({
  head: () => pageHead("Amigos", "Encontre amigos, veja o progresso e importe fichas no FitTrack."),
  component: FriendsPage,
});

function FriendsPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const qc = useQueryClient();
  const { data: friends = [], isLoading } = useQuery({
    ...friendsQuery(userId),
    enabled: !!userId,
  });
  const { data: me } = useQuery({ ...profileQuery(userId), enabled: !!userId });

  const refresh = () => qc.invalidateQueries({ queryKey: ["friends"] });

  const respond = useMutation({
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
      const { error } = accept
        ? await supabase
            .from("friendships")
            .update({ status: "accepted", responded_at: new Date().toISOString() })
            .eq("id", id)
        : await supabase.from("friendships").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async (_d, v) => {
      await refresh();
      toast.success(v.accept ? "Amizade aceita!" : "Removido");
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível concluir")),
  });

  const incoming = friends.filter((f) => f.direction === "incoming");
  const outgoing = friends.filter((f) => f.direction === "outgoing");
  const accepted = friends.filter((f) => f.direction === "friend");

  return (
    <div className="ft-screen">
      <PageHeader eyebrow="COMUNIDADE" title="Amigos" />

      <div className="space-y-5 px-[18px] pb-4 pt-1 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-6 lg:space-y-0 lg:px-0">
        <div className="space-y-5">
          <SearchBox userId={userId} onChanged={refresh} />

          {me && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(me.username);
                toast.success("Seu usuário foi copiado");
              }}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-[14px] border border-white/[0.08] bg-[#121215] px-3.5 py-2.5 text-left"
            >
              <span className="min-w-0">
                <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
                  SEU USUÁRIO — PASSE PARA SEUS AMIGOS
                </span>
                <strong className="block truncate text-sm">@{me.username}</strong>
              </span>
              <Copy className="h-4 w-4 shrink-0 text-zinc-500" />
            </button>
          )}

          {incoming.length > 0 && (
            <section>
              <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.09em] text-emerald-400">
                PEDIDOS RECEBIDOS ({incoming.length})
              </h2>
              <ul className="space-y-2">
                {incoming.map((f) => (
                  <li
                    key={f.friendship_id}
                    className="flex items-center gap-3 rounded-[16px] border border-emerald-400/25 bg-emerald-500/[0.06] p-3"
                  >
                    <UserAvatar name={f.username} url={f.avatar_url} />
                    <strong className="min-w-0 flex-1 truncate text-[13px]">@{f.username}</strong>
                    <button
                      type="button"
                      aria-label={`Aceitar ${f.username}`}
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: f.friendship_id, accept: true })}
                      className="grid h-11 w-11 place-items-center rounded-[13px] bg-emerald-400 text-[#052e22] active:scale-95"
                    >
                      <Check className="h-5 w-5" strokeWidth={2.6} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Recusar ${f.username}`}
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: f.friendship_id, accept: false })}
                      className="grid h-11 w-11 place-items-center rounded-[13px] bg-zinc-800 text-zinc-300 active:scale-95"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-5">
          <section>
            <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.09em] text-zinc-500">
              MEUS AMIGOS {accepted.length > 0 && `(${accepted.length})`}
            </h2>
            {isLoading && <Loader2 className="mx-auto mt-6 animate-spin text-emerald-400" />}
            {!isLoading && accepted.length === 0 && (
              <div className="ft-card border-dashed p-6 text-center">
                <strong className="block text-sm">Nenhum amigo ainda</strong>
                <p className="mt-1 text-xs text-zinc-500">
                  Busque pelo nome de usuário para adicionar e acompanhar o progresso de quem treina
                  com você.
                </p>
              </div>
            )}
            <ul className="space-y-2">
              {accepted.map((f) => (
                <li key={f.friendship_id}>
                  <FriendLink f={f} />
                </li>
              ))}
            </ul>
          </section>

          {outgoing.length > 0 && (
            <section>
              <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.09em] text-zinc-500">
                PEDIDOS ENVIADOS
              </h2>
              <ul className="space-y-2">
                {outgoing.map((f) => (
                  <li
                    key={f.friendship_id}
                    className="flex items-center gap-3 rounded-[16px] border border-white/[0.08] bg-[#121215] p-3"
                  >
                    <UserAvatar name={f.username} url={f.avatar_url} />
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-[13px]">@{f.username}</strong>
                      <span className="text-[11px] text-zinc-500">Aguardando resposta</span>
                    </span>
                    <button
                      type="button"
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: f.friendship_id, accept: false })}
                      className="h-11 rounded-[13px] px-3 text-xs font-semibold text-zinc-400 hover:text-foreground"
                    >
                      Cancelar
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function FriendLink({ f }: { f: FriendRow }) {
  return (
    <Link
      to="/amigo/$friendId"
      params={{ friendId: f.friend_id }}
      className="flex items-center gap-3 rounded-[16px] border border-white/[0.08] bg-[#121215] p-3 transition-colors hover:border-emerald-500/30"
    >
      <UserAvatar name={f.full_name || f.username} url={f.avatar_url} />
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-[13px]">{f.full_name || `@${f.username}`}</strong>
        {f.full_name && (
          <span className="block truncate text-[11px] text-zinc-500">@{f.username}</span>
        )}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" />
    </Link>
  );
}

function SearchBox({ userId, onChanged }: { userId: string; onChanged: () => void }) {
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim().toLowerCase()), 350);
    return () => clearTimeout(t);
  }, [term]);

  const enabled = debounced.length >= 3;
  const { data: hits = [], isFetching } = useQuery({
    queryKey: ["profile-search", debounced, userId],
    queryFn: () => searchProfiles(debounced),
    enabled,
  });

  const add = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("request_friend", { p_friend_id: id });
      if (error) throw error;
      return data as string;
    },
    onSuccess: async (status) => {
      onChanged();
      await Promise.resolve();
      toast.success(status === "accepted" ? "Vocês agora são amigos!" : "Pedido enviado");
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível enviar o pedido")),
  });

  return (
    <section>
      <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-white/[0.08] bg-[#1b1b1f] px-3.5 focus-within:border-emerald-500/60">
        <Search className="h-4 w-4 shrink-0 text-zinc-500" />
        <input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Buscar por nome de usuário"
          aria-label="Buscar por nome de usuário"
          autoCapitalize="none"
          autoCorrect="off"
          className="w-full border-0 bg-transparent text-[13px] text-foreground outline-hidden placeholder:text-zinc-500"
        />
        {isFetching && <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />}
      </label>

      {term.trim().length > 0 && !enabled && (
        <p className="mt-2 px-1 text-[11px] text-zinc-500">Digite pelo menos 3 letras.</p>
      )}
      {enabled && !isFetching && hits.length === 0 && (
        <p className="mt-2 px-1 text-[11px] text-zinc-500">Nenhum usuário encontrado.</p>
      )}
      {hits.length > 0 && (
        <ul className="mt-2 space-y-2">
          {hits.map((h) => (
            <HitRow key={h.id} hit={h} busy={add.isPending} onAdd={() => add.mutate(h.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}

const relationLabel: Record<FriendRelation, string> = {
  none: "",
  outgoing: "Pedido enviado",
  incoming: "Quer ser seu amigo",
  accepted: "Já são amigos",
};

function HitRow({ hit, busy, onAdd }: { hit: ProfileHit; busy: boolean; onAdd: () => void }) {
  const canAdd = hit.relation === "none" || hit.relation === "incoming";
  return (
    <li className="flex items-center gap-3 rounded-[16px] border border-white/[0.08] bg-[#121215] p-3">
      <UserAvatar name={hit.username} url={hit.avatar_url} />
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-[13px]">@{hit.username}</strong>
        {hit.relation !== "none" && (
          <span className="text-[11px] text-zinc-500">{relationLabel[hit.relation]}</span>
        )}
      </span>
      {canAdd && (
        <button
          type="button"
          disabled={busy}
          onClick={onAdd}
          className="inline-flex h-11 items-center gap-1.5 rounded-[13px] bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-400 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" />
          {hit.relation === "incoming" ? "Aceitar" : "Adicionar"}
        </button>
      )}
    </li>
  );
}
