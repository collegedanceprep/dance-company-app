"use client"

import React, { useState } from "react"
import { useRouter } from "next/navigation"
import type { AdminMember, AdminBooking, AdminWorker, MemberPlan } from "@/lib/airtable"
import { sessionRevenue as realSessionRevenue, SESSION_DURATION_FRACTION } from "@/lib/packages"

function sessionRevenue(booking: AdminBooking) {
  return realSessionRevenue(booking.sessionType)
}

function fmtMoney(n: number): string {
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function MomChange({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) {
    if (current === 0) return <span className="text-xs text-muted-foreground">—</span>
    return <span className="text-xs font-medium text-green-700">New</span>
  }
  const pct = ((current - previous) / previous) * 100
  const rounded = Math.round(pct)
  if (rounded === 0) return <span className="text-xs text-muted-foreground">Flat</span>
  const up = rounded > 0
  return (
    <span className={`text-xs font-medium ${up ? "text-green-700" : "text-red-600"}`}>
      {up ? "+" : ""}{rounded}% {up ? "↑" : "↓"}
    </span>
  )
}
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { BookingFilterBar, applyFilters, type SortDir } from "@/components/booking-filter-bar"
import { TrendingUp, DollarSign, CalendarDays, Users, Award, Activity, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Search, Clock, CheckCircle, XCircle, AlertCircle } from "lucide-react"
import { LocalTime } from "@/components/local-time"
import { RankMedal } from "@/components/rank-medal"

type Props = {
  members: AdminMember[]
  bookings: AdminBooking[]
  workers: AdminWorker[]
  plans: MemberPlan[]
}

const COMPANY_TZ = process.env.NEXT_PUBLIC_COMPANY_TIMEZONE ?? "America/New_York"

// A bare Date with no stored UTC Datetime must NOT be parsed as-is —
// `new Date("2026-10-01")` means midnight UTC, which is already hours in
// the past by US evening time even though the real session (e.g. 5:30 AM
// local) hasn't happened yet. Combine Date + Time in the company timezone
// instead of treating the date alone as a UTC instant.
function fallbackUtcMs(date: string, timeStr: string): number {
  const match = timeStr.match(/(\d+)(?::(\d+))?\s*(AM|PM)/i)
  if (!match) return 0
  let h = parseInt(match[1])
  const m = match[2] ? parseInt(match[2]) : 0
  if (match[3].toUpperCase() === "PM" && h !== 12) h += 12
  if (match[3].toUpperCase() === "AM" && h === 12) h = 0
  const [year, mo, day] = date.split("-").map(Number)
  const seed = new Date(Date.UTC(year, mo - 1, day, h + 5, m))
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: COMPANY_TZ, hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(seed)
  const etH = parseInt(parts.find((p) => p.type === "hour")!.value)
  const etM = parseInt(parts.find((p) => p.type === "minute")!.value)
  const diffMs = ((etH * 60 + etM) - (h * 60 + m)) * 60_000
  return seed.getTime() - diffMs
}

function isSessionPast(b: { utcDatetime?: string | null; date?: string | null; time?: string | null }): boolean {
  const t = b.utcDatetime
    ? new Date(b.utcDatetime).getTime()
    : b.date && b.time ? fallbackUtcMs(b.date, b.time) : b.date ? new Date(b.date).getTime() : 0
  return t > 0 && t <= Date.now()
}

function monthKeyFromOffset(offset: number) {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function monthLabel(key: string) {
  const [year, month] = key.split("-")
  return new Date(Number(year), Number(month) - 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  })
}

export function AdminOverviewPanel({ members, bookings, workers }: Props) {
  const router = useRouter()
  const workerIdByName = new Map(workers.map((w) => [w.name, w.id]))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetStatusFilter, setSheetStatusFilter] = useState<string | null>(null)
  const [revenueSheetOpen, setRevenueSheetOpen] = useState(false)
  const [sheetSort, setSheetSort] = useState<SortDir>("asc")
  const [sheetSearch, setSheetSearch] = useState("")
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [monthOffset, setMonthOffset] = useState(0)
  const [marginSheetOpen, setMarginSheetOpen] = useState(false)
  const [compareMonthKey, setCompareMonthKey] = useState<string | null>(null)

  const monthKey = monthKeyFromOffset(monthOffset)
  const [sheetMonth, setSheetMonth] = useState(monthKey)
  const thisMonth = bookings.filter((b) => b.date?.startsWith(monthKey))
  const confirmed = thisMonth.filter((b) => b.status.toLowerCase() === "confirmed" && !isSessionPast(b))
  // Includes late cancels on purpose — they still bill, so revenue/payOwed below
  // need them in "completed." The KPI breakdown below uses its own mutually
  // exclusive counts instead, so a late cancel isn't shown in both buckets.
  const completed = thisMonth.filter((b) => b.status.toLowerCase() !== "cancelled" && isSessionPast(b))
  const cancelled = thisMonth.filter((b) => b.status.toLowerCase().startsWith("cancelled"))

  const defaultCompareKey = monthKeyFromOffset(monthOffset - 1)
  const compareKey = compareMonthKey ?? defaultCompareKey
  const compareMonth = bookings.filter((b) => b.date?.startsWith(compareKey))
  const compareMonthCompleted = compareMonth.filter((b) => b.status.toLowerCase() !== "cancelled" && isSessionPast(b))
  const compareMonthRevenue = compareMonthCompleted.reduce((sum, b) => sum + sessionRevenue(b), 0)

  // Every distinct month that has at least one real booking, excluding the
  // currently-viewed month, for the "compare to" dropdown — newest first.
  const availableCompareMonths = Array.from(
    new Set(bookings.map((b) => b.date?.slice(0, 7)).filter((k): k is string => !!k && k !== monthKey))
  ).sort((a, b) => (a > b ? -1 : 1))

  // Mutually exclusive status counts for the "Bookings this month" breakdown —
  // each booking lands in exactly one bucket so the sub-counts always sum to
  // thisMonth.length. (The financial `completed` above deliberately overlaps
  // with late cancels; this doesn't.)
  const pendingCount = thisMonth.filter((b) => b.status.toLowerCase() === "pending").length
  const confirmedCount = confirmed.length
  const completedCount = thisMonth.filter((b) => b.status.toLowerCase() === "confirmed" && isSessionPast(b)).length
  const cancelledCount = cancelled.length
  const declinedCount = thisMonth.filter((b) => b.status.toLowerCase() === "declined").length

  // Revenue = sum of per-session price based on session type
  const revenue = completed.reduce((sum, b) => sum + sessionRevenue(b), 0)

  // Pay owed = PrepMaster's hourly rate × session duration fraction
  const workerRateMap = new Map(workers.map((w) => [w.name, w.hourlyRate]))
  const payOwed = completed.reduce((sum, b) => {
    const rate = workerRateMap.get(b.prepMasterName) ?? 0
    const fraction = SESSION_DURATION_FRACTION[b.sessionType ?? ""] ?? 1
    return sum + rate * fraction
  }, 0)
  const margin = revenue - payOwed

  // All-time totals
  const allCompleted = bookings.filter((b) => b.status.toLowerCase() !== "cancelled" && isSessionPast(b))
  const allRevenue = allCompleted.reduce((sum, b) => sum + sessionRevenue(b), 0)
  const firstBookingDate = bookings.reduce((min: string, b) => (b.date && (!min || b.date < min) ? b.date : min), "")
  const firstBookingLabel = firstBookingDate
    ? new Date(`${firstBookingDate}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : ""

  // Top PrepMasters this month by completed booking count
  const pmCounts = new Map<string, number>()
  for (const b of completed) {
    if (b.prepMasterName) pmCounts.set(b.prepMasterName, (pmCounts.get(b.prepMasterName) ?? 0) + 1)
  }
  const topPMs = Array.from(pmCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)

  // Active members (have at least 1 credit or have booked)
  const activeMembers = members.length
  const activePMs = workers.filter((w) => w.active).length

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => { setMonthOffset((o) => o - 1); setSheetMonth(monthKeyFromOffset(monthOffset - 1)) }}
              className="rounded p-1 hover:bg-muted transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft className="size-4 text-muted-foreground" />
            </button>
            <h2 className="font-heading text-xl font-bold tracking-tight">{monthLabel(monthKey)}</h2>
            <button
              onClick={() => { setMonthOffset((o) => o + 1); setSheetMonth(monthKeyFromOffset(monthOffset + 1)) }}
              className="rounded p-1 hover:bg-muted transition-colors"
              aria-label="Next month"
            >
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          </div>
          <p className="text-sm text-muted-foreground">Company performance snapshot</p>
        </div>
      </div>

      {/* This month KPIs */}
      <Card>
        <CardContent className="pt-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-foreground">
              <CalendarDays className="size-[17px] text-chart-2" />
              Bookings this month
            </div>
            <span className="text-5xl font-bold">{thisMonth.length}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { key: "pending", label: "Pending", value: pendingCount, color: "var(--tile-pending-text)" },
              { key: "confirmed", label: "Confirmed", value: confirmedCount, color: "var(--tile-confirmed-text)" },
              { key: "completed", label: "Completed", value: completedCount, color: "var(--tile-completed-text)" },
              { key: "cancelled", label: "Cancelled", value: cancelledCount, color: "var(--tile-cancelled-text)" },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => { setSheetStatusFilter(t.key); setSheetOpen(true) }}
                className="rounded-lg border bg-background px-2 py-2.5 text-center transition-colors hover:border-primary/40"
              >
                <div className="text-lg font-bold" style={{ color: t.color }}>{t.value}</div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t.label}</div>
              </button>
            ))}
          </div>
          {declinedCount > 0 && (
            <p className="mt-2 text-center text-xs text-muted-foreground">{declinedCount} declined</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          icon={<DollarSign className="size-4 text-green-600 dark:text-green-400" />}
          label="Gross revenue this month"
          value={`$${fmtMoney(revenue)}`}
          sub={`${completed.length} sessions · incl. late cancels`}
          highlight="green"
          onClick={() => setRevenueSheetOpen(true)}
        />
        <KpiCard
          icon={<TrendingUp className="size-4 text-chart-2" />}
          label="Margin this month"
          value={`$${fmtMoney(margin)}`}
          sub={`Owed $${fmtMoney(payOwed)}`}
          highlight={margin < 0 ? "red" : undefined}
          onClick={() => setMarginSheetOpen(true)}
        />
        <KpiCard
          icon={<Activity className="size-4 text-muted-foreground" />}
          label="All-time gross revenue*"
          value={`$${fmtMoney(allRevenue)}`}
          sub={`${allCompleted.length} completed sessions`}
        />
      </div>
      {firstBookingLabel && (
        <p className="-mt-2 text-[11px] text-muted-foreground">*As of {firstBookingLabel}, the earliest booking on record.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Top PrepMasters this month */}
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="size-4 text-chart-2" />
              Top PrepMasters this month*
            </CardTitle>
          </CardHeader>
          <CardContent>
            {topPMs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No completed sessions yet this month.</p>
            ) : (
              <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
                {topPMs.map(([name, count], i) => {
                  const worker = workers.find((w) => w.name === name)
                  const initials = name.split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={!worker}
                      onClick={() => worker && router.push(`/admin?tab=prep-masters&worker=${worker.id}`)}
                      className="flex w-[calc((100%-1.5rem)/3)] min-w-[7.5rem] shrink-0 snap-start flex-col items-center gap-1.5 rounded-xl border bg-background px-2 pb-3 pt-4 text-center transition-colors enabled:hover:border-primary/40"
                    >
                      <div className="relative">
                        {worker?.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={worker.photoUrl} alt="" className="size-16 rounded-full object-cover" />
                        ) : (
                          <div className="flex size-16 items-center justify-center rounded-full bg-primary/15 text-lg font-bold text-primary">{initials}</div>
                        )}
                        {i < 3 ? (
                          <span className="absolute -bottom-1 -right-2"><RankMedal rank={(i + 1) as 1 | 2 | 3} size={22} /></span>
                        ) : (
                          <span className="absolute -bottom-0.5 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-background bg-[#6b2a7a] text-[11px] font-bold text-white dark:bg-[#d4a5f0] dark:text-[#14111c]">{i + 1}</span>
                        )}
                      </div>
                      <p className="line-clamp-2 text-sm font-semibold leading-tight">{name}</p>
                      <p className="text-xs text-muted-foreground">{count} session{count !== 1 ? "s" : ""}</p>
                    </button>
                  )
                })}
              </div>
            )}
            <p className="mt-3 text-[11px] text-muted-foreground">*All sessions shown are completed sessions.</p>
          </CardContent>
        </Card>

        {/* Roster snapshot */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-chart-2" />
              Roster snapshot
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {(() => {
              const inactivePMs = workers.length - activePMs
              const nCompleted = allCompleted.length
              const nCancelled = bookings.filter((b) => b.status.toLowerCase().startsWith("cancelled")).length
              const nPending = bookings.filter((b) => b.status.toLowerCase() === "pending").length
              const total = Math.max(1, nCompleted + nCancelled + nPending)
              const statuses = [
                { label: "Completed", n: nCompleted, color: "var(--tile-completed-text)" },
                { label: "Cancelled", n: nCancelled, color: "var(--tile-cancelled-text)" },
                { label: "Pending", n: nPending, color: "var(--tile-pending-text)" },
              ]
              const roster = [
                { label: "Members", n: activeMembers, color: "var(--chart-3)", tab: "members" },
                { label: "Active PMs", n: activePMs, color: "var(--chart-2)", tab: "prep-masters" },
                { label: "Inactive PMs", n: inactivePMs, color: "var(--muted-foreground)", tab: null },
              ]
              const compare = [
                { label: "Bookings", cur: thisMonth.length, prev: compareMonth.length, fmt: (n: number) => String(n) },
                { label: "Revenue", cur: revenue, prev: compareMonthRevenue, fmt: (n: number) => `$${fmtMoney(n)}` },
                { label: "Completed", cur: completed.length, prev: compareMonthCompleted.length, fmt: (n: number) => String(n) },
              ]
              return (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {roster.map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        disabled={!t.tab}
                        onClick={() => t.tab && router.push(`/admin?tab=${t.tab}`)}
                        style={{ borderTopColor: t.color }}
                        className="rounded-lg border border-t-[3px] bg-background px-3 py-2 text-left transition-colors enabled:hover:bg-muted/50"
                      >
                        <div className="font-heading text-2xl font-bold">{t.n}</div>
                        <div className="text-xs text-muted-foreground">{t.label}</div>
                      </button>
                    ))}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">All-time bookings by status</p>
                    <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-border">
                      {statuses.filter((x) => x.n > 0).map((x) => (
                        <div key={x.label} style={{ flex: x.n / total, backgroundColor: x.color }} />
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      {statuses.map((x) => (
                        <span key={x.label} className="flex items-center gap-1.5">
                          <span className="size-2 rounded-full" style={{ backgroundColor: x.color }} />
                          <span className="text-muted-foreground">{x.label}</span>
                          <span className="font-semibold tabular-nums">{x.n}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">This month vs</p>
                      <select
                        value={compareKey}
                        onChange={(e) => setCompareMonthKey(e.target.value)}
                        className="rounded-md border bg-background px-2 py-1 text-xs font-medium"
                      >
                        {!availableCompareMonths.includes(defaultCompareKey) && (
                          <option value={defaultCompareKey}>{monthLabel(defaultCompareKey)}</option>
                        )}
                        {availableCompareMonths.map((k) => (
                          <option key={k} value={k}>{monthLabel(k)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {compare.map((c) => (
                        <div key={c.label} className="flex min-w-0 flex-col items-start gap-0.5 rounded-lg border bg-background p-2.5">
                          <span className="text-xs text-muted-foreground">{c.label}</span>
                          <span className="w-full truncate font-heading text-xl font-bold tabular-nums">{c.fmt(c.cur)}</span>
                          <span className="text-[11px] text-muted-foreground">vs {c.fmt(c.prev)}</span>
                          <MomChange current={c.cur} previous={c.prev} />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )
            })()}
          </CardContent>
        </Card>
      </div>

      {/* Revenue sheet */}
      <Sheet open={revenueSheetOpen} onOpenChange={setRevenueSheetOpen}>
        <SheetContent className="w-full sm:max-w-lg flex flex-col overflow-hidden">
          <SheetHeader className="mb-3 shrink-0">
            <SheetTitle className="flex items-center gap-2">
              <DollarSign className="size-4 text-green-600" />
              Revenue — {monthLabel(monthKey)}
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3">
            {completed.length === 0 ? (
              <p className="text-sm text-muted-foreground">No billable sessions this month.</p>
            ) : (
              <>
                <ul className="flex flex-col gap-1.5">
                  {completed.sort((a, b) => (b.date > a.date ? 1 : -1)).map((b) => {
                    const amt = sessionRevenue(b)
                    const isLateCancelled = b.status.toLowerCase() === "cancelled (late)"
                    const sessionLabel = b.sessionType === "private-30" ? "30 min" : b.sessionType === "private-45" ? "45 min" : b.sessionType === "private-90" ? "90 min" : b.sessionType === "pack-hour" ? "Pack (60 min)" : "60 min"
                    const workerId = workerIdByName.get(b.prepMasterName)
                    return (
                      <li
                        key={b.id}
                        className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm ${workerId ? "cursor-pointer transition-colors hover:border-primary/40 hover:bg-muted/40" : ""}`}
                        onClick={workerId ? () => { setRevenueSheetOpen(false); router.push(`/admin?tab=prep-masters&worker=${workerId}`) } : undefined}
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{b.dancerName || b.clientEmail || "Client"}</p>
                          <p className="text-xs text-muted-foreground">
                            {b.prepMasterName}{b.date ? ` · ${b.date}` : ""}{b.time ? <> · <LocalTime slot={b.time} dateIso={b.date} utcDatetime={b.utcDatetime} /></> : ""} · {sessionLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isLateCancelled && (
                            <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-700 text-xs">Late cancel</Badge>
                          )}
                          <span className="font-semibold text-green-700">${fmtMoney(amt)}</span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <div className="border-t pt-3 flex items-center justify-between text-sm font-semibold">
                  <span>Total</span>
                  <span className="text-green-700">${fmtMoney(revenue)}</span>
                </div>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={marginSheetOpen} onOpenChange={setMarginSheetOpen}>
        <SheetContent className="w-full sm:max-w-lg flex flex-col overflow-hidden">
          <SheetHeader className="mb-3 shrink-0">
            <SheetTitle className="flex items-center gap-2">
              <TrendingUp className="size-4 text-primary" />
              Margin — {monthLabel(monthKey)}
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3">
            {completed.length === 0 ? (
              <p className="text-sm text-muted-foreground">No billable sessions this month.</p>
            ) : (
              <>
                <ul className="flex flex-col gap-1.5">
                  {completed.sort((a, b) => (b.date > a.date ? 1 : -1)).map((b) => {
                    const rate = workerRateMap.get(b.prepMasterName) ?? 0
                    const owed = rate * (SESSION_DURATION_FRACTION[b.sessionType ?? ""] ?? 1)
                    const isLateCancelled = b.status.toLowerCase() === "cancelled (late)"
                    const sessionLabel = b.sessionType === "private-30" ? "30 min" : b.sessionType === "private-45" ? "45 min" : b.sessionType === "private-90" ? "90 min" : b.sessionType === "pack-hour" ? "Pack (60 min)" : "60 min"
                    const workerId = workerIdByName.get(b.prepMasterName)
                    return (
                      <li
                        key={b.id}
                        className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm ${workerId ? "cursor-pointer transition-colors hover:border-primary/40 hover:bg-muted/40" : ""}`}
                        onClick={workerId ? () => { setMarginSheetOpen(false); router.push(`/admin?tab=prep-masters&worker=${workerId}`) } : undefined}
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{b.prepMasterName || "PrepMaster"}</p>
                          <p className="text-xs text-muted-foreground">
                            {b.dancerName || b.clientEmail || "Client"}{b.date ? ` · ${b.date}` : ""}{b.time ? <> · <LocalTime slot={b.time} dateIso={b.date} utcDatetime={b.utcDatetime} /></> : ""} · {sessionLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isLateCancelled && (
                            <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-700 text-xs">Late cancel</Badge>
                          )}
                          <span className="font-semibold text-green-700">${fmtMoney(owed)}</span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <div className="border-t pt-3 flex items-center justify-between text-sm font-semibold">
                  <span>Total owed</span>
                  <span className="text-green-700">${fmtMoney(payOwed)}</span>
                </div>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Bookings sheet */}
      <Sheet open={sheetOpen} onOpenChange={(v) => { setSheetOpen(v); if (!v) { setSheetSearch(""); setSheetStatusFilter(null) } }}>
        <SheetContent className="w-full sm:max-w-lg flex flex-col overflow-hidden">
          <SheetHeader className="mb-3 shrink-0">
            <SheetTitle className="flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" />
              Bookings
            </SheetTitle>
          </SheetHeader>
          <div className="shrink-0 mb-3 flex flex-col gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                placeholder="Search member or PrepMaster…"
                value={sheetSearch}
                onChange={(e) => setSheetSearch(e.target.value)}
                className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
            <BookingFilterBar
              bookings={bookings}
              monthKey={sheetMonth}
              sort={sheetSort}
              onMonthChange={setSheetMonth}
              onSortChange={setSheetSort}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            {(() => {
              const q = sheetSearch.trim().toLowerCase()
              const filtered = applyFilters(bookings, sheetMonth, sheetSort).filter((b) =>
                !q ||
                (b.dancerName || b.clientEmail || "").toLowerCase().includes(q) ||
                (b.prepMasterName || "").toLowerCase().includes(q)
              )
              if (filtered.length === 0) {
                return <p className="text-sm text-muted-foreground">No bookings for this period.</p>
              }

              function isPast(b: AdminBooking) {
                const t = b.utcDatetime ? new Date(b.utcDatetime).getTime() : b.date ? new Date(b.date).getTime() : 0
                return t > 0 && t <= Date.now()
              }
              function effectiveStatus(b: AdminBooking) {
                const s = b.status.toLowerCase()
                if (s === "confirmed" && isPast(b)) return "completed"
                return s
              }

              const STATUS_GROUPS = [
                { key: "confirmed",  label: "Confirmed",  icon: <Clock className="size-3.5 text-primary" />,                        labelClass: "text-primary" },
                { key: "pending",    label: "Pending",    icon: <AlertCircle className="size-3.5 text-amber-500" />,                 labelClass: "text-amber-500" },
                { key: "completed",  label: "Completed",  icon: <CheckCircle className="size-3.5 text-emerald-500" />,               labelClass: "text-emerald-500" },
                { key: "cancelled",  label: "Cancelled",  icon: <XCircle className="size-3.5 text-destructive" />,                   labelClass: "text-destructive" },
                { key: "declined",   label: "Declined",   icon: <XCircle className="size-3.5 text-destructive" />,                   labelClass: "text-destructive" },
                { key: "other",      label: "Other",      icon: null,                                                                labelClass: "text-muted-foreground" },
              ]

              const groups = STATUS_GROUPS
                .map((g) => ({
                  ...g,
                  items: filtered.filter((b) => {
                    const es = effectiveStatus(b)
                    if (g.key === "cancelled") return es.startsWith("cancelled")
                    if (g.key === "other") return !STATUS_GROUPS.slice(0, -1).some((sg) => sg.key === "cancelled" ? es.startsWith("cancelled") : es === sg.key)
                    return es === g.key
                  }),
                }))
                .filter((g) => g.items.length > 0)
                .filter((g) => !sheetStatusFilter || g.key === sheetStatusFilter)

              return (
                <div className="flex flex-col gap-3">
                  {sheetStatusFilter && (
                    <p className="text-xs text-muted-foreground">
                      Showing only {sheetStatusFilter}.{" "}
                      <button type="button" onClick={() => setSheetStatusFilter(null)} className="underline underline-offset-2 hover:text-foreground">
                        Clear filter
                      </button>
                    </p>
                  )}
                  {groups.length === 0 && (
                    <p className="text-sm text-muted-foreground">No {sheetStatusFilter ?? ""} bookings match the selected filter.</p>
                  )}
                  {groups.map((g) => {
                    const byDate = new Map<string, AdminBooking[]>()
                    for (const b of g.items) {
                      const key = b.date || "Unknown date"
                      if (!byDate.has(key)) byDate.set(key, [])
                      byDate.get(key)!.push(b)
                    }
                    const timeMs = (b: AdminBooking) => b.utcDatetime ? new Date(b.utcDatetime).getTime() : 0
                    const dateGroups = Array.from(byDate.entries())
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([date, items]) => [date, [...items].sort((a, b) => timeMs(a) - timeMs(b))] as [string, AdminBooking[]])

                    return (
                      <GroupSection key={g.key} label={g.label} count={g.items.length} icon={g.icon} labelClass={g.labelClass}>
                        {dateGroups.map(([date, items]) => (
                          <GroupSection
                            key={date}
                            label={date === "Unknown date" ? date : new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                            count={items.length}
                            icon={null}
                            labelClass=""
                            defaultOpen={false}
                            small
                          >
                            <ul className="flex flex-col gap-1.5">
                              {items.map((b) => {
                                const es = effectiveStatus(b)
                                const isCancelled = es.startsWith("cancelled")
                                const isExpanded = expandedId === b.id
                                const badgeVariant = es === "confirmed" ? "default" : isCancelled || es === "declined" ? "destructive" : "secondary"
                                return (
                                  <li key={b.id} className="rounded-md border text-sm overflow-hidden">
                                    <button
                                      onClick={() => setExpandedId(isExpanded ? null : b.id)}
                                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted/50 transition-colors"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-medium truncate">{b.dancerName || b.clientEmail || "Client"}</p>
                                        <p className="text-xs text-muted-foreground">{b.prepMasterName}{b.date ? ` · ${b.date}` : ""}{b.time ? <> · <LocalTime slot={b.time} dateIso={b.date} utcDatetime={b.utcDatetime} /></> : ""}</p>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <Badge variant={badgeVariant} className="capitalize">{es}</Badge>
                                        {isExpanded ? <ChevronUp className="size-3.5 text-muted-foreground" /> : <ChevronDown className="size-3.5 text-muted-foreground" />}
                                      </div>
                                    </button>
                                    {isExpanded && (
                                      <div className="border-t bg-muted/30 px-3 py-2.5 flex flex-col gap-2">
                                        {isCancelled ? (
                                          <>
                                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Cancellation Reason</p>
                                            <p className="text-sm">{b.cancellationReason?.trim() || <span className="italic text-muted-foreground">No reason provided.</span>}</p>
                                          </>
                                        ) : (
                                          <>
                                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Notes</p>
                                            <p className="text-sm">{b.notes?.trim() || <span className="italic text-muted-foreground">No notes for this booking.</span>}</p>
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </li>
                                )
                              })}
                            </ul>
                          </GroupSection>
                        ))}
                      </GroupSection>
                    )
                  })}
                </div>
              )
            })()}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function KpiCard({
  icon, label, value, sub, highlight, onClick, borderClass,
}: {
  icon: React.ReactNode
  label: string
  value: string
  sub?: string
  highlight?: "green" | "red"
  onClick?: () => void
  borderClass?: string
}) {
  const baseClass = borderClass ? `border-2 ${borderClass}` : ""
  const inner = (
    <>
      <CardHeader className="pb-1">
        <CardTitle className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {icon}
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className={`font-heading text-2xl font-bold ${highlight === "green" ? "text-green-700 dark:text-green-400" : highlight === "red" ? "text-red-600" : ""}`}>
          {value}
        </p>
        {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </>
  )

  if (onClick) {
    return (
      <button onClick={onClick} className={`text-left w-full rounded-xl transition-shadow hover:shadow-md hover:ring-2 hover:ring-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
        <Card className={`${baseClass} pointer-events-none`}>{inner}</Card>
      </button>
    )
  }

  return <Card className={baseClass}>{inner}</Card>
}

function GroupSection({ label, count, icon, labelClass, children, defaultOpen = true, small = false }: { label: string; count: number; icon: React.ReactNode; labelClass: string; children: React.ReactNode; defaultOpen?: boolean; small?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className={small ? "ml-2 mt-1.5 border-t pt-1.5" : ""}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between py-1.5 px-0.5 mb-1.5"
      >
        <div className="flex items-center gap-1.5">
          {icon}
          <span className={small ? "text-sm font-bold text-foreground" : `text-xs font-bold uppercase tracking-wide ${labelClass}`}>
            {label} <span className="font-normal text-muted-foreground">({count})</span>
          </span>
        </div>
        {open ? <ChevronUp className="size-3.5 text-muted-foreground" /> : <ChevronDown className="size-3.5 text-muted-foreground" />}
      </button>
      {open && children}
    </div>
  )
}

function RosterRow({ label, value, icon }: { label: string; value: number; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        {label}
      </span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}
