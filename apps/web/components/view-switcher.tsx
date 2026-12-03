"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Check, ChevronDown, ChevronUp, Crown, ShieldCheck, Users } from "lucide-react"
import { cn } from "@/lib/utils"

export type AppView = "admin" | "member" | "portal"

const VIEWS = {
  admin: { label: "Admin", href: "/admin", Icon: Crown },
  member: { label: "Member", href: "/dashboard", Icon: Users },
  portal: { label: "PrepMaster", href: "/portal", Icon: ShieldCheck },
} as const

// Same colours as the pill in the mobile app (apps/mobile/components/ViewSwitcher.tsx).
// light-dark() follows color-scheme, which covers both the theme class and the system setting.
const TEAL = "text-[light-dark(#0a7f96,#0dc4e0)]"
const PILL = "inline-flex items-center gap-[5px] rounded-full bg-[light-dark(#f6f1fc,#241a33)] py-[5px] text-xs leading-4 font-bold whitespace-nowrap"

/**
 * The role badge. For admins it also switches between the Admin, Member and
 * PrepMaster views, like the pill in the app.
 */
export function ViewSwitcher({
  current,
  label,
  canSwitch,
  iconOnly,
  floating,
}: {
  current: AppView
  label?: string
  canSwitch?: boolean
  /** For the narrow sidebar. */
  iconOnly?: boolean
  /** Lay the menu over the page instead of pushing content down. */
  floating?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { Icon, label: viewLabel } = VIEWS[current]
  const text = label ?? viewLabel

  useEffect(() => {
    function outside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", outside)
    return () => document.removeEventListener("mousedown", outside)
  }, [])

  const Chevron = open ? ChevronUp : ChevronDown
  const content = (
    <>
      <Icon className="size-3" />
      {!iconOnly && text}
    </>
  )

  return (
    <div ref={ref} className={cn("relative flex flex-col items-center", !floating && !iconOnly && "w-full")}>
      {canSwitch ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label={`Switch view (${text})`}
          aria-expanded={open}
          className={cn(PILL, TEAL, "cursor-pointer hover:opacity-80", iconOnly ? "px-2.5" : "pr-2 pl-2.5")}
        >
          {content}
          {!iconOnly && <Chevron className="size-3.5" />}
        </button>
      ) : (
        <span aria-label={text} className={cn(PILL, TEAL, "px-2.5")}>{content}</span>
      )}
      {open && !iconOnly && (
        <div className={cn("mt-2 overflow-hidden rounded-[10px] border bg-card py-1 text-left", floating ? "absolute top-full right-0 z-50 w-[220px] shadow-lg" : "w-full")}>
          <p className="px-4 pt-2 pb-1 text-[11px] font-bold tracking-[0.8px] text-muted-foreground uppercase">Switch view</p>
          {(Object.keys(VIEWS) as AppView[]).map((view) => {
            const { label: name, href, Icon: ViewIcon } = VIEWS[view]
            const active = view === current
            return (
              <Link
                key={view}
                href={href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 px-4 py-3 text-[15px] font-semibold hover:bg-muted"
              >
                <ViewIcon className={cn("size-4", TEAL)} />
                <span className={cn("flex-1", active && TEAL)}>{name} view</span>
                {active && <Check className={cn("size-4", TEAL)} />}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
