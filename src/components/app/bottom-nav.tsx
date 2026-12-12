import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { navItems } from "./nav-items";
import { useFriendBadge, useIsNavActive } from "./use-friend-badge";

function NavLink({ to, label, icon: Icon, badge }: (typeof navItems)[number] & { badge: number }) {
  const active = useIsNavActive(to);
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex flex-col items-center justify-center gap-1 py-0.5 text-[10px] font-semibold transition-colors",
        active ? "text-emerald-400" : "text-zinc-500",
      )}
    >
      <span
        className={cn(
          "relative grid h-[35px] w-[38px] place-items-center rounded-[12px] transition-colors",
          active && "bg-emerald-500/15",
        )}
      >
        <Icon className="h-[20px] w-[20px]" strokeWidth={1.9} />
        {badge > 0 && (
          <span
            aria-label={`${badge} pedidos de amizade`}
            className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-emerald-400 px-1 text-[9px] font-extrabold tabular-nums text-[#052e22]"
          >
            {badge}
          </span>
        )}
      </span>
      <span>{label}</span>
    </Link>
  );
}

export function BottomNav() {
  const incoming = useFriendBadge();
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-3.5 lg:hidden left-1/2 z-50 w-[min(calc(100%-28px),402px)] -translate-x-1/2 rounded-[24px] border border-white/10 bg-[#18181b]/85 px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_12px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl"
    >
      <ul className="grid grid-cols-5 items-center">
        {navItems.map((item) => (
          <li key={item.to}>
            <NavLink {...item} badge={item.to === "/amigos" ? incoming : 0} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
