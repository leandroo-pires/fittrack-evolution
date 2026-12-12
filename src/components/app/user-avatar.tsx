import { cn } from "@/lib/utils";

/** Avatar redondo-quadrado com foto ou iniciais. */
export function UserAvatar({
  name,
  url,
  className,
}: {
  name: string;
  url?: string | null;
  className?: string;
}) {
  const initials =
    name
      .split(/[\s_]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "FT";
  return (
    <span
      className={cn(
        "grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-gradient-to-br from-emerald-300 to-emerald-500 text-xs font-extrabold text-[#042f22]",
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}
