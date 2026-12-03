import { cn } from "@/lib/utils"

/** Matches the logo on the app's welcome screen. `size="lg"` is the landing page version. */
export function BrandLogo({
  className,
  showText = true,
  size = "md",
}: {
  className?: string
  showText?: boolean
  size?: "md" | "lg"
}) {
  const large = size === "lg"
  return (
    <span className={cn("inline-flex flex-col items-center leading-none", className)}>
      <span className={cn("font-extrabold tracking-[0.05em] text-primary", large ? "text-[2.5rem]" : "text-[1.7rem]")}>
        CDP
      </span>
      {showText && (
        <span className={cn("mt-1 font-medium text-foreground", large ? "text-[0.8rem]" : "text-[0.65rem]")}>
          College Dance Prep
        </span>
      )}
    </span>
  )
}
