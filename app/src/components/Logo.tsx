import { cn } from "@/lib/utils";
import { Link } from "react-router";

export function Logo({
  size = "md",
  withText = true,
  to = "/",
  className,
}: {
  size?: "sm" | "md" | "lg" | "xl";
  withText?: boolean;
  to?: string | null;
  className?: string;
}) {
  const dims = {
    sm: "h-9 w-9",
    md: "h-11 w-11",
    lg: "h-16 w-16",
    xl: "h-24 w-24",
  }[size];

  const content = (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <img
        src="/brand/logo-emblem.png"
        alt="شعار تبيان"
        className={cn(dims, "object-contain")}
        loading="eager"
      />
      {withText && (
        <span className="leading-none">
          <span className="block text-xl font-black text-brand-900 dark:text-brand-100">
            تِبيان
          </span>
          <span className="block text-[10px] font-bold tracking-widest text-brand-600 dark:text-brand-300">
            TIBYAN AI
          </span>
        </span>
      )}
    </span>
  );

  if (to) return <Link to={to}>{content}</Link>;
  return content;
}
