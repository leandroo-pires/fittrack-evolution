export function BrandLogo({
  iconOnly = false,
  className = "",
}: {
  iconOnly?: boolean;
  className?: string;
}) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className="h-8 w-8 shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="18"
          fill="#121215"
          stroke="#29292D"
          strokeWidth="2"
        />
        <path
          d="M17 45.5V25.2C17 18.4 21.4 14 28.2 14H48V22.5H29.3C26.8 22.5 25.5 23.8 25.5 26.3V28H42.5V36H25.5V45.5H17Z"
          fill="#10B981"
        />
        <path d="M30 41.5H39V50H30V41.5ZM42.5 33H51.5V50H42.5V33Z" fill="#34D399" />
      </svg>
      {!iconOnly && (
        <span className="text-xl tracking-tight text-zinc-50 font-medium">
          Fit<strong className="font-extrabold">Track</strong>
        </span>
      )}
    </div>
  );
}
