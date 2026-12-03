"use client"

// PrepMaster summary, upcoming list and history. Mirrors apps/mobile/components/PortalOverview.tsx.
// Everything comes from the PrepMaster's own bookings.
import { useState, type ReactNode } from "react"
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, X } from "lucide-react"
import type { PrepMasterBooking as Booking } from "@/lib/airtable"
import { AppointmentCard } from "@/components/appointment-card"
import { LocalTime } from "@/components/local-time"
import { Card } from "@/components/ui/card"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { localTimezoneAbbr, slotToInstant } from "@/lib/time"
import { cn } from "@/lib/utils"

export type CalEvent = { id: string; title: string; start: string | null; end: string | null; allDay: boolean; location: string | null }
type Bucket = "pending" | "confirmed" | "completed" | "cancelled"

const LABELS: Record<Bucket, string> = { pending: "Pending", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" }
const TEXT: Record<Bucket, string> = { pending: "text-amber-500", confirmed: "text-primary", completed: "text-green-500", cancelled: "text-destructive" }
const LENGTHS = ["30 min", "45 min", "60 min", "90 min"]
const LENGTH_COLORS: Record<string, string> = { "30 min": "#22c1dc", "45 min": "#a78bfa", "60 min": "#f43f9e", "90 min": "#fb923c" }

function startMs(b: Booking): number {
  if (b.utcDatetime) return new Date(b.utcDatetime).getTime()
  if (b.date && b.time) return slotToInstant(b.time, b.date).getTime()
  return b.date ? new Date(`${b.date}T00:00:00`).getTime() : 0
}

function bucketOf(b: Booking): Bucket {
  const s = b.status.toLowerCase()
  if (s.startsWith("cancelled") || s === "declined") return "cancelled"
  if (s === "pending") return "pending"
  const t = startMs(b)
  return t > 0 && t <= Date.now() ? "completed" : "confirmed"
}

function monthKey(offset: number) {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function monthName(key: string, month: "long" | "short", withYear = false) {
  const [y, m] = key.split("-").map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", withYear ? { month, year: "numeric" } : { month })
}

function lengthOf(b: Booking) {
  const mins = b.sessionType?.match(/(\d+)$/)?.[1]
  return mins ? `${mins} min` : null
}

function Time({ booking: b }: { booking: Booking }) {
  return b.time ? <LocalTime slot={b.time} dateIso={b.date} utcDatetime={b.utcDatetime} /> : <>Time TBD</>
}

function Avatar({ name }: { name: string }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "M"
  return <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">{initials}</span>
}

function SessionLine({ booking: b }: { booking: Booking }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-bold">{b.dancerName || "Member"}</span>
      <span className="block text-xs text-muted-foreground">
        <Time booking={b} />{lengthOf(b) && ` · ${lengthOf(b)}`}
      </span>
    </span>
  )
}

export function SessionSheet({ title, bookings, onClose }: { title: string | null; bookings: Booking[]; onClose: () => void }) {
  return (
    <Sheet open={title !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="p-0 pb-4"><SheetTitle>{title}</SheetTitle></SheetHeader>
        <div className="flex flex-col gap-3">
          {bookings.length === 0 && <p className="text-sm text-muted-foreground">No sessions here.</p>}
          {bookings.map((b) => <div key={b.id} className="shrink-0"><AppointmentCard booking={b} /></div>)}
        </div>
      </SheetContent>
    </Sheet>
  )
}

export function PortalSummary({
  bookings, events, calendarConnected, showEvents, onToggleEvents, onOpen,
}: {
  bookings: Booking[]; events: CalEvent[]; calendarConnected: boolean
  showEvents: boolean; onToggleEvents: (on: boolean) => void; onOpen: (b: Booking) => void
}) {
  const [offset, setOffset] = useState(0)
  const [openBucket, setOpenBucket] = useState<Bucket | "requests" | null>(null)

  const key = monthKey(offset)
  const inMonth = bookings.filter((b) => b.date?.startsWith(key))
  const byBucket = (k: Bucket) => inMonth.filter((b) => bucketOf(b) === k).sort((a, b) => startMs(a) - startMs(b))
  // Requests stay listed even if their time has passed, so none can be missed.
  const waiting = bookings.filter((b) => bucketOf(b) === "pending").sort((a, b) => startMs(a) - startMs(b))

  const todayLabel = new Date().toDateString()
  const today = bookings.filter((b) => bucketOf(b) !== "cancelled" && startMs(b) > 0 && new Date(startMs(b)).toDateString() === todayLabel)

  const dayStart = new Date().setHours(0, 0, 0, 0)
  const dayEnd = new Date().setHours(24, 0, 0, 0)
  const eventMs = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).getTime()
  const todayEvents = events.filter((e) => {
    if (!e.start) return false
    const from = eventMs(e.start)
    const to = e.end ? eventMs(e.end) : from + 1
    if (from >= dayEnd || to <= dayStart) return false
    // Skip a calendar copy of a session already listed
    return !today.some((b) => b.dancerName && e.title.includes(b.dancerName) && Math.abs(startMs(b) - from) < 60_000)
  })
  const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
  const schedule = [
    ...today.map((b) => ({ at: startMs(b), booking: b as Booking | null, event: null as CalEvent | null })),
    ...(showEvents ? todayEvents : []).map((e) => ({ at: e.allDay ? dayStart : eventMs(e.start!), booking: null as Booking | null, event: e as CalEvent | null })),
  ].sort((a, b) => a.at - b.at)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => setOffset((o) => o - 1)} aria-label="Previous month" className="rounded p-1 text-chart-2 hover:bg-muted"><ChevronLeft className="size-5" /></button>
        <h2 className="font-heading text-lg font-semibold">{monthName(key, "long", true)}</h2>
        <button type="button" onClick={() => setOffset((o) => o + 1)} aria-label="Next month" className="rounded p-1 text-chart-2 hover:bg-muted"><ChevronRight className="size-5" /></button>
      </div>

      <Card className="gap-2 p-3">
        <div className="flex items-center justify-between text-sm font-bold">
          <span>Bookings this month</span><span className="text-base">{inMonth.length}</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(LABELS) as Bucket[]).map((k) => (
            <button key={k} type="button" onClick={() => setOpenBucket(k)} className="flex flex-col items-center rounded-lg border bg-background py-2 hover:border-muted-foreground/50">
              <span className={cn("text-lg font-bold", TEXT[k])}>{byBucket(k).length}</span>
              <span className="text-[10px] font-bold uppercase text-muted-foreground">{LABELS[k]}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="gap-1 border-t p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-lg font-semibold text-primary">Today&apos;s schedule</h3>
            <p className="text-xs text-muted-foreground">{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</p>
          </div>
          {calendarConnected && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Show calendar events
              <Switch checked={showEvents} onCheckedChange={onToggleEvents} aria-label="Show calendar events" />
            </label>
          )}
        </div>
        {schedule.length === 0 && <p className="pt-2 text-sm text-muted-foreground">Nothing scheduled today.</p>}
        <div className="flex flex-col divide-y">
          {schedule.map(({ booking: b, event: e }) => {
            if (!b) {
              const when = e!.allDay ? "All day" : `${clock(e!.start!)}${e!.end ? ` – ${clock(e!.end)}` : ""} ${localTimezoneAbbr()}`
              return (
                <div key={`e-${e!.id}`} className="flex items-center gap-3 py-2.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-chart-2/10 text-chart-2"><CalendarDays className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{e!.title}</span>
                    <span className="block text-xs text-muted-foreground">{[when, e!.location].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="text-[11px] font-bold text-chart-2">Calendar</span>
                </div>
              )
            }
            const state = bucketOf(b)
            return (
              <button key={b.id} type="button" onClick={() => onOpen(b)} className="flex items-center gap-3 py-2.5 text-left hover:bg-muted/40">
                <Avatar name={b.dancerName} />
                <SessionLine booking={b} />
                <span className={cn("text-[11px] font-bold", TEXT[state])}>{state === "completed" ? "Done" : LABELS[state]}</span>
                <ChevronRight className="size-4 text-chart-2" />
              </button>
            )
          })}
        </div>
        {waiting.length > 0 && (
          <button type="button" onClick={() => setOpenBucket("requests")} className="mt-2 flex items-center gap-3 rounded-lg border border-amber-500 p-3 text-left hover:bg-amber-500/10">
            <Clock className="size-5 text-amber-500" />
            <span className="flex-1 text-sm font-bold">{waiting.length === 1 ? "1 open request needs your reply" : `${waiting.length} open requests need your reply`}</span>
            <ChevronRight className="size-4 text-amber-500" />
          </button>
        )}
      </Card>

      <SessionSheet
        title={openBucket === null ? null : openBucket === "requests" ? "Needs your reply" : `${LABELS[openBucket]} · ${monthName(key, "long", true)}`}
        bookings={openBucket === "requests" ? waiting : openBucket ? byBucket(openBucket) : []}
        onClose={() => setOpenBucket(null)}
      />
    </div>
  )
}

export function PortalAgenda({ bookings, onOpen }: { bookings: Booking[]; onOpen: (b: Booking) => void }) {
  // Today is left out — it's in Today's schedule.
  const tomorrow = new Date().setHours(24, 0, 0, 0)
  const later = bookings.filter((b) => bucketOf(b) !== "cancelled" && startMs(b) >= tomorrow).sort((a, b) => startMs(a) - startMs(b))
  const groups = new Map<string, Booking[]>()
  for (const b of later) {
    const k = new Date(startMs(b)).toDateString()
    groups.set(k, [...(groups.get(k) ?? []), b])
  }

  return (
    <Card className="gap-2 p-4">
      <h3 className="font-heading text-lg font-semibold">Upcoming</h3>
      {later.length === 0 && <p className="text-sm text-muted-foreground">No sessions coming up.</p>}
      {Array.from(groups).map(([day, items]) => (
        <div key={day}>
          <p className="pt-1 text-xs font-bold text-muted-foreground">{new Date(day).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</p>
          {items.map((b) => (
            <button key={b.id} type="button" onClick={() => onOpen(b)} className="flex w-full items-center gap-3 border-b py-3 text-left hover:bg-muted/40">
              <span className="w-24 shrink-0 text-xs text-muted-foreground"><Time booking={b} /></span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{b.dancerName || "Member"}</span>
              {lengthOf(b) && <span className="rounded-full border bg-background px-2 py-0.5 text-[11px] font-bold text-muted-foreground">{lengthOf(b)}</span>}
              <span className={cn("size-2 shrink-0 rounded-full", bucketOf(b) === "pending" ? "bg-amber-500" : "bg-primary")} title={LABELS[bucketOf(b)]} />
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      ))}
      <div className="flex items-center gap-2 pt-1 text-[11px] text-muted-foreground">
        <span className="size-2 rounded-full bg-primary" />Confirmed
        <span className="ml-2 size-2 rounded-full bg-amber-500" />Pending
      </div>
    </Card>
  )
}

export function PortalHistory({ bookings, onOpen }: { bookings: Booking[]; onOpen: (b: Booking) => void }) {
  const [page, setPage] = useState(0) // 0 = latest six months
  const [selected, setSelected] = useState<string | null>(monthKey(0))
  const [kind, setKind] = useState<string | null>(null)

  const everything = bookings.filter((b) => { const k = bucketOf(b); return k === "completed" || (k === "cancelled" && b.date?.slice(0, 7) <= monthKey(0)) })
  const allDone = everything.filter((b) => bucketOf(b) === "completed")
  const past = kind ? everything.filter((b) => lengthOf(b) === kind) : everything
  const months = Array.from({ length: 6 }, (_, i) => monthKey(i - 5 - page * 6))
  const doneIn = (k: string) => past.filter((b) => b.date?.startsWith(k) && bucketOf(b) === "completed")
  const max = Math.max(1, ...months.map((k) => doneIn(k).length))
  const rows = past.filter((b) => !selected || b.date?.startsWith(selected)).sort((a, b) => startMs(a) - startMs(b))
  const doneCount = rows.filter((b) => bucketOf(b) === "completed").length
  const cancelledCount = rows.length - doneCount
  const hasOlder = past.some((b) => b.date && b.date.slice(0, 7) < months[0])

  const statusOf = (b: Booking) => bucketOf(b) === "completed" ? "Completed" : b.status.toLowerCase() === "declined" ? "Declined" : "Cancelled"
  const sections = (selected
    ? [["Completed", "bg-green-500"], ["Cancelled", "bg-destructive"], ["Declined", "bg-amber-500"]].map(([title, dot]) => ({ title, dot, items: rows.filter((b) => statusOf(b) === title) }))
    : Array.from(new Set(rows.map((b) => b.date.slice(0, 7)))).sort().reverse().map((m) => ({ title: monthName(m, "long", true), dot: "", items: rows.filter((b) => b.date.startsWith(m)) }))
  ).filter((s) => s.items.length > 0)

  function pickKind(next: string) {
    const value = kind === next ? null : next
    setKind(value)
    // A chosen length starts with its whole history; clearing returns to this month
    setSelected(value ? null : monthKey(0))
    setPage(0)
  }
  function turn(step: number) {
    const next = page + step
    setPage(next)
    setSelected(kind ? null : monthKey(-next * 6))
  }

  const row = (b: Booking): ReactNode => {
    const d = new Date(`${b.date}T00:00:00`)
    const done = bucketOf(b) === "completed"
    return (
      <button key={b.id} type="button" onClick={() => onOpen(b)} className="flex items-center gap-3 rounded-xl border bg-card p-3 text-left hover:border-muted-foreground/50">
        <span className="w-10 text-center">
          <span className="block text-[11px] uppercase text-muted-foreground">{d.toLocaleDateString("en-US", { weekday: "short" })}</span>
          <span className="block font-heading text-xl font-bold">{d.getDate()}</span>
        </span>
        <Avatar name={b.dancerName} />
        <SessionLine booking={b} />
        <span className={cn("flex flex-col items-center text-[10px]", done ? "text-green-500" : "text-destructive")}>
          {done ? <Check className="size-4" /> : <X className="size-4" />}
          {done ? "Done" : statusOf(b)}
        </span>
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-bold">By session type</p>
          <p className="text-xs text-muted-foreground">{allDone.length} completed all-time</p>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {LENGTHS.map((name) => (
            <button key={name} type="button" aria-pressed={kind === name} onClick={() => pickKind(name)}
              className={cn("flex flex-col items-center gap-0.5 rounded-xl border-2 bg-card py-2.5", kind && kind !== name && "opacity-50")}
              style={kind === name ? { borderColor: LENGTH_COLORS[name] } : undefined}>
              <span className="h-1.5 w-6 rounded-full" style={{ backgroundColor: LENGTH_COLORS[name] }} />
              <span className="font-heading text-2xl font-bold" style={{ color: LENGTH_COLORS[name] }}>{allDone.filter((b) => lengthOf(b) === name).length}</span>
              <span className="text-[11px] font-bold text-muted-foreground">{name}</span>
            </button>
          ))}
        </div>
        {kind && <button type="button" onClick={() => pickKind(kind)} className="self-start text-xs font-bold text-chart-2">Showing {kind} sessions only · Clear</button>}
      </div>

      <Card className="gap-3 p-4">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => turn(1)} disabled={!hasOlder} aria-label="Earlier months" className="text-chart-2 disabled:opacity-25"><ChevronLeft className="size-5" /></button>
          <span className="text-sm font-bold text-muted-foreground">{monthName(months[0], "short", true)} – {monthName(months[5], "short", true)}</span>
          <button type="button" onClick={() => turn(-1)} disabled={page === 0} aria-label="Later months" className="text-chart-2 disabled:opacity-25"><ChevronRight className="size-5" /></button>
        </div>
        <div className="grid grid-cols-6 items-end gap-2">
          {months.map((k) => {
            const done = doneIn(k)
            const on = k === selected
            return (
              <button key={k} type="button" aria-pressed={on} aria-label={`${monthName(k, "long", true)}, ${done.length} completed`}
                onClick={() => setSelected(on && kind ? null : k)} className="flex flex-col items-center gap-1">
                <span className={cn("text-xs font-bold", !on && "text-muted-foreground")}>{done.length}</span>
                <span className={cn("flex w-full flex-col-reverse overflow-hidden rounded-md bg-border", selected && !on && "opacity-75")} style={{ height: Math.max(4, Math.round((done.length / max) * 90)) }}>
                  {LENGTHS.map((name) => {
                    const part = done.filter((b) => lengthOf(b) === name).length
                    return part ? <span key={name} style={{ flex: part, backgroundColor: LENGTH_COLORS[name] }} /> : null
                  })}
                </span>
                <span className={cn("text-xs", on ? "font-bold" : "text-muted-foreground")}>{monthName(k, "short")}</span>
              </button>
            )
          })}
        </div>
      </Card>

      <div className="flex items-baseline justify-between">
        <h3 className="font-heading text-lg font-semibold">{selected ? monthName(selected, "long") : "All months"}</h3>
        <p className="text-xs text-muted-foreground">{doneCount} completed{cancelledCount ? ` · ${cancelledCount} cancelled` : ""}</p>
      </div>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">No past sessions {selected ? "in this month" : "of this length yet"}.</p>}
      {sections.map((section) => (
        <div key={section.title} className="flex flex-col gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
            {section.dot && <span className={cn("size-2 rounded-full", section.dot)} />}
            {section.title} ({section.items.length})
          </p>
          {section.items.map(row)}
        </div>
      ))}
    </div>
  )
}
