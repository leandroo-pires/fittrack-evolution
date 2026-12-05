import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { BottomNav } from "@/components/app/bottom-nav";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_app")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" />;
  return (
    <div className="relative mx-auto min-h-svh w-full max-w-[430px] overflow-x-hidden bg-background pb-32 min-[500px]:shadow-[0_0_80px_rgba(0,0,0,0.85)]">
      <Outlet />
      <BottomNav />
    </div>
  );
}
