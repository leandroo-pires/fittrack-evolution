import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  const topLabel = eyebrow ?? subtitle;
  return (
    <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-3 bg-background/85 px-[18px] pb-3 pt-5 backdrop-blur-xl lg:min-h-0 lg:px-0 lg:pb-7 lg:pt-10">
      <div className="min-w-0">
        {topLabel && <p className="ft-eyebrow mb-1.5 truncate">{topLabel}</p>}
        <h1 className="truncate text-[27px] font-bold leading-[1.1] tracking-[-0.045em] lg:text-[36px] text-foreground">
          {title}
        </h1>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
