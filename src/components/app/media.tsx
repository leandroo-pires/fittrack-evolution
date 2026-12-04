import { Dumbbell } from "lucide-react";
import { cn } from "@/lib/utils";

export function ExerciseMedia({ url, type, className }: { url: string | null; type: string | null; className?: string }) {
  if (!url) {
    return (
      <div className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)}>
        <Dumbbell className="h-8 w-8" />
      </div>
    );
  }
  if (type?.startsWith("video")) {
    return <video src={url} className={cn("object-cover", className)} autoPlay loop muted playsInline />;
  }
  return <img src={url} alt="" loading="lazy" className={cn("object-cover", className)} />;
}
