import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { BrandIcon } from "@/components/BrandLogo";
import { ActiveWorkoutBar, useActiveWorkoutBackup } from "@/components/app/active-workout-bar";
import { BottomNav } from "@/components/app/bottom-nav";
import { Sidebar } from "@/components/app/sidebar";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const { user, loading } = useAuth();
  const activeWorkout = useActiveWorkoutBackup();

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <BrandIcon className="h-14 w-14 animate-pulse" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" />;
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:bg-background">
      <Sidebar />
      <div
        className={cn(
          "relative mx-auto min-h-svh w-full max-w-[430px] overflow-x-hidden bg-background min-[500px]:shadow-[0_0_80px_rgba(0,0,0,0.85)] lg:max-w-none lg:overflow-visible lg:shadow-none",
          activeWorkout ? "pb-48 lg:pb-24" : "pb-32 lg:pb-14",
        )}
      >
        <div className="lg:mx-auto lg:max-w-[1120px] lg:px-10">
          <Outlet />
        </div>
        <ActiveWorkoutBar />
        <BottomNav />
      </div>
    </div>
  );
}
