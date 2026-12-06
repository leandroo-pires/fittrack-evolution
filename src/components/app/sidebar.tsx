import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/lib/auth";
import { profileQuery } from "@/lib/queries";
import { navItems } from "./nav-items";

/** Navegação lateral para telas largas (computador). No celular fica a BottomNav. */
export function Sidebar() {
  const { user } = useAuth();
  const { data: profile } = useQuery({
    ...profileQuery(user?.id ?? ""),
    enabled: !!user,
  });
  const name = profile?.full_name?.trim() || profile?.username || user?.email || "";
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "FT";

  return (
    <aside className="sticky top-0 hidden h-svh flex-col border-r border-white/[0.08] bg-card/40 px-4 pb-4 pt-7 lg:flex">
      <Link
        to="/treinos"
        aria-label="FitTrack — ir para Treinos"
        className="mb-9 rounded-xl px-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-400"
      >
        <BrandLogo iconClassName="h-9 w-9" textClassName="text-[24px]" />
      </Link>

      <nav aria-label="Navegação principal">
        <ul className="space-y-1">
          {navItems.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="group relative flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-foreground focus-visible:outline-2 focus-visible:outline-emerald-400"
                activeProps={{
                  className: "!bg-emerald-500/12 !text-emerald-400",
                  "aria-current": "page",
                }}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <Link
        to="/perfil"
        className="mt-auto flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#121215] p-2.5 transition-colors hover:border-emerald-500/30 focus-visible:outline-2 focus-visible:outline-emerald-400"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[13px] bg-gradient-to-br from-emerald-300 to-emerald-500 text-xs font-extrabold text-[#042f22]">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
          ) : (
            initials
          )}
        </span>
        <span className="min-w-0">
          <strong className="block truncate text-[13px] font-bold">{name || "Minha conta"}</strong>
          <span className="block truncate text-[11px] text-zinc-500">{user?.email}</span>
        </span>
      </Link>
    </aside>
  );
}
