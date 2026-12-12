import { Dumbbell, Home, TrendingUp, User, Users } from "lucide-react";

export const navItems = [
  { to: "/treinos", label: "Treinos", icon: Home },
  { to: "/exercicios", label: "Exercícios", icon: Dumbbell },
  { to: "/evolucao", label: "Evolução", icon: TrendingUp },
  { to: "/amigos", label: "Amigos", icon: Users },
  { to: "/perfil", label: "Perfil", icon: User },
] as const;
