import { Link } from "@tanstack/react-router";
import { Dumbbell, Home, TrendingUp, User } from "lucide-react";

const items = [
  { to: "/treinos", label: "Treinos", icon: Home },
  { to: "/exercicios", label: "Exercícios", icon: Dumbbell },
  { to: "/evolucao", label: "Evolução", icon: TrendingUp },
  { to: "/perfil", label: "Perfil", icon: User },
] as const;

export function BottomNav() {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-3.5 left-1/2 z-50 w-[min(calc(100%-28px),402px)] -translate-x-1/2 rounded-[24px] border border-white/10 bg-[#18181b]/85 px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_12px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl"
    >
      <ul className="grid grid-cols-4 items-center">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="group flex flex-col items-center justify-center gap-1 py-0.5 text-[10px] font-semibold text-zinc-500 transition-colors"
              activeProps={{ className: "!text-emerald-400" }}
            >
              <span className="grid h-[35px] w-[38px] place-items-center rounded-[12px] transition-colors group-[.active]:bg-emerald-500/15 group-[aria-current=page]:bg-emerald-500/15">
                <Icon className="h-[20px] w-[20px]" strokeWidth={1.9} />
              </span>
              <span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
