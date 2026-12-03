"use client"

import { useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Ticket, Package } from "lucide-react"
import { planDisplayStatus } from "@/lib/plan-utils"
import type { MemberPlan } from "@/lib/airtable"

// Same colors as the app's tiles (apps/mobile/components/CreditTile.tsx).
const SINGLE_COLORS: Record<string, string> = { "30": "#0891b2", "45": "#8b5cf6", "60": "#ec4899", "90": "#ea580c" }
const PACK_COLOR = "#059669"

export function CreditsCard({ plans, credits }: { plans: MemberPlan[]; credits: number }) {
  const activePlans = plans.filter((p) => planDisplayStatus(p) === "Active")
  const historyPlans = plans.filter((p) => planDisplayStatus(p) !== "Active")
  const isEmpty = credits === 0 && plans.length === 0

  const [view, setView] = useState<"active" | "history">(
    activePlans.length === 0 && historyPlans.length > 0 ? "history" : "active",
  )
  const shownPlans = view === "active" ? activePlans : historyPlans

  // Duplicates share one tile, e.g. "2× Single 30min".
  const groups = new Map<string, MemberPlan[]>()
  for (const plan of shownPlans) {
    const key = `${plan.planName}|${planDisplayStatus(plan)}`
    groups.set(key, [...(groups.get(key) ?? []), plan])
  }
  const unnamed = view === "active" && activePlans.length === 0 && credits > 0

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="font-heading text-lg font-semibold">My credits</span>
          <span className="flex gap-0.5 rounded-lg border bg-muted p-0.5">
            {(["active", "history"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                aria-pressed={view === v}
                className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition-colors ${view === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {v}
              </button>
            ))}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {isEmpty && view === "active" ? (
          <p className="text-sm text-muted-foreground">Purchase a package to start booking.</p>
        ) : groups.size === 0 && !unnamed ? (
          <p className="text-sm text-muted-foreground">
            {view === "active" ? "No active credits." : "No past credits yet."}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {unnamed && <CreditTile name="My credits" count={credits} single={false} href="/dashboard/coaches" />}
            {[...groups].map(([key, group]) => {
              const plan = group[0]
              const status = planDisplayStatus(plan)
              const isActive = status === "Active"
              const single = plan.sessions === 1
              return (
                <CreditTile
                  key={key}
                  name={group.length > 1 ? `${group.length}× ${plan.planName}` : plan.planName}
                  // Single sessions and pack credits are tracked separately.
                  count={!isActive ? null : single ? group.length : Math.max(0, credits)}
                  status={status}
                  expiry={plan.expiresAt ? new Date(plan.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null}
                  single={single}
                  href={isActive ? `/dashboard/coaches?planId=${encodeURIComponent(plan.id)}` : undefined}
                />
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function CreditTile({ name, count, status = "Active", expiry, single, href }: {
  name: string; count: number | null; status?: string; expiry?: string | null; single: boolean; href?: string
}) {
  const color = single ? SINGLE_COLORS[name.replace(/^\d+× /, "").match(/30|45|60|90/)?.[0] ?? "60"] : PACK_COLOR
  const Icon = single ? Ticket : Package
  const style = { borderColor: color, backgroundColor: `${color}1f` }
  const className = "flex w-40 flex-col gap-1 rounded-xl border p-3"
  const body = (
    <>
      <span className="flex h-5 items-center justify-between">
        <Icon className="size-5" style={{ color }} />
        {status !== "Active" && <span className="text-[11px] font-bold text-muted-foreground">{status}</span>}
      </span>
      <span className="truncate font-heading text-base font-bold leading-6" style={{ color }} title={name}>{name}</span>
      {count !== null && <span className="text-sm font-semibold">{count} {count === 1 ? "credit" : "credits"} left</span>}
      {expiry && <span className="text-[11px] text-muted-foreground">Expires {expiry}</span>}
    </>
  )
  return href ? (
    <Link href={href} className={`${className} transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`} style={style} aria-label={`Book a session with ${name}`}>
      {body}
    </Link>
  ) : (
    <div className={className} style={style}>{body}</div>
  )
}
