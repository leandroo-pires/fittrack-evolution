import { Dumbbell, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

const DIRECT_VIDEO = /\.(mp4|webm|mov)(\?.*)?$/i;

export function ExerciseMedia({
  url,
  type,
  className,
}: {
  url: string | null;
  type: string | null;
  className?: string;
}) {
  if (!url) {
    return (
      <div
        className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)}
      >
        <Dumbbell className="h-8 w-8" />
      </div>
    );
  }
  if (type === "video_url") {
    if (DIRECT_VIDEO.test(url)) {
      return (
        <video
          src={url}
          className={cn("object-cover", className)}
          autoPlay
          loop
          muted
          playsInline
        />
      );
    }
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className={cn(
          "flex flex-col items-center justify-center gap-1 bg-muted text-xs text-primary",
          className,
        )}
      >
        <ExternalLink className="h-6 w-6" /> Ver vídeo
      </a>
    );
  }
  return <img src={url} alt="" loading="lazy" className={cn("object-cover", className)} />;
}
