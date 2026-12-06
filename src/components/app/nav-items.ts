import { Dumbbell, Home, TrendingUp, User } from "lucide-react";

export const navItems = [
  { to: "/treinos", label: "Treinos", icon: Home },
  { to: "/exercicios", label: "Exercícios", icon: Dumbbell },
  { to: "/evolucao", label: "Evolução", icon: TrendingUp },
  { to: "/perfil", label: "Perfil", icon: User },
] as const;
