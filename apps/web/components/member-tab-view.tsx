"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import type { Booking } from "@/app/actions/booking"
import type { DayAvailability } from "@/lib/availability"
import type { MemberPlan } from "@/lib/airtable"
import { BookingRow } from "@/components/booking-row"
import { CreditsCard } from "@/components/credits-card"
import { CollapsibleSection } from "@/components/collapsible-section"
import { Card, CardContent } from "@/components/ui/card"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ChevronLeft, ChevronRight, CalendarDays, List } from "lucide-react"
import { cn } from "@/lib/utils"
import { timezoneAbbrOn } from "@/lib/time"
import { LocalTime } from "@/components/local-time"

type CalEvent = {
  id: string; title: string; start: string | null; end: string | null; allDay: boolean
}
type ViewMode = "month" | "week" | "day"

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"]
const DAY_ABBR = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]
const DAY_LETTER = ["S","M","T","W","T","F","S"]
const START_HOUR = 7
const END_HOUR = 22
const HOUR_HEIGHT = 60
const TIME_COL_W = 48

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`
}

function buildMonthCells(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month+1, 0).getDate()
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7
  return Array.from({ length: totalCells }, (_, i) => new Date(year, month, i - firstDay + 1))
}

function buildWeekDates(isoDate: string): Date[] {
  const d = new Date(`${isoDate}T00:00:00`)
  const sun = new Date(d); sun.setDate(d.getDate() - d.getDay())
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(sun); x.setDate(sun.getDate() + i); return x })
}

function parseBookingHM(time: string): { hour: number; minute: number } | null {
  const m = time.match(/(\d+):(\d+)\s*(AM|PM)/i)
  if (!m) return null
  let h = parseInt(m[1], 10); const min = parseInt(m[2], 10); const mer = m[3].toUpperCase()
  if (mer === "PM" && h !== 12) h += 12
  if (mer === "AM" && h === 12) h = 0
  return { hour: h, minute: min }
}

function parseEventHM(iso: string) {
  const d = new Date(iso); return { hour: d.getHours(), minute: d.getMinutes() }
}

function fmtHour(h: number): string {
  if (h === 12) return "12 PM"; if (h === 0) return "12 AM"
  return h > 12 ? `${h-12} PM` : `${h} AM`
}

function fmtEventTime(iso: string | null): string {
  if (!iso) return ""
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
}

function bookingStatusStyle(status: string) {
  const s = status.toLowerCase()
  if (s === "pending") return { border: "border-amber-400", bg: "bg-amber-400/15", text: "text-amber-600 dark:text-amber-300" }
  if (s === "confirmed") return { border: "border-primary", bg: "bg-primary/10", text: "text-primary" }
  return { border: "border-muted-foreground/40", bg: "bg-muted/30", text: "text-muted-foreground" }
}

function isActiveBooking(b: Booking) {
  const s = b.status.toLowerCase()
  return !s.startsWith("cancelled") && s !== "declined"
}

// ─── Day Timeline ─────────────────────────────────────────────────────────────

function DayTimeline({
  dateIso, bookings, calEvents, todayIso, onBookingClick,
}: {
  dateIso: string; bookings: Booking[]; calEvents: CalEvent[]
  todayIso: string; onBookingClick: (b: Booking) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const now = new Date()
  const isToday = dateIso === todayIso

  useEffect(() => {
    const target = isToday ? Math.max(0, (now.getHours() - 1 - START_HOUR) * HOUR_HEIGHT) : (8 - START_HOUR) * HOUR_HEIGHT
    scrollRef.current?.scrollTo({ top: target, behavior: "instant" })
  }, [dateIso])

  const totalH = (END_HOUR - START_HOUR) * HOUR_HEIGHT
  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i)

  const blocks = useMemo(() => {
    type Block = { key: string; top: number; height: number; label: string; sub: string | null; isCDP: boolean; booking?: Booking; status?: string }
    const res: Block[] = []
    for (const b of bookings) {
      if (b.date !== dateIso || !isActiveBooking(b)) continue
      const hm = parseBookingHM(b.time)
      if (!hm) continue
      const top = (hm.hour - START_HOUR + hm.minute / 60) * HOUR_HEIGHT
      res.push({ key: `b-${b.id}`, top, height: HOUR_HEIGHT, label: b.prepMasterName || "Session", sub: `${b.time} ${timezoneAbbrOn(new Date(`${b.date}T12:00:00`))}`, isCDP: true, booking: b, status: b.status })
    }
    for (const e of calEvents) {
      if (!e.start || e.allDay) continue
      const startDate = toIso(new Date(e.start))
      if (startDate !== dateIso) continue
      const hm = parseEventHM(e.start)
      const top = (hm.hour - START_HOUR + hm.minute / 60) * HOUR_HEIGHT
      let height = HOUR_HEIGHT
      if (e.end) {
        const ehm = parseEventHM(e.end)
        height = Math.max(24, (ehm.hour - hm.hour + (ehm.minute - hm.minute) / 60) * HOUR_HEIGHT)
      }
      res.push({ key: `e-${e.id}`, top, height, label: e.title, sub: fmtEventTime(e.start), isCDP: false })
    }
    return res
  }, [bookings, calEvents, dateIso])

  const currentTop = isToday ? (now.getHours() - START_HOUR + now.getMinutes() / 60) * HOUR_HEIGHT : null

  return (
    <div ref={scrollRef} className="overflow-y-auto rounded-lg border border-border" style={{ height: 480 }}>
      <div style={{ display: "flex", paddingBottom: 24 }}>
        <div style={{ width: TIME_COL_W, flexShrink: 0, paddingLeft: 4 }}>
          {hours.map((h) => (
            <div key={h} style={{ height: HOUR_HEIGHT, paddingTop: 4 }}>
              <span className="text-[10px] text-muted-foreground">{fmtHour(h)}</span>
            </div>
          ))}
        </div>
        <div className="relative flex-1 border-l border-border" style={{ height: totalH }}>
          {hours.map((h, i) => (
            <div key={h} className="absolute left-0 right-0 border-t border-border/40" style={{ top: i * HOUR_HEIGHT }} />
          ))}
          {currentTop !== null && currentTop >= 0 && currentTop <= totalH && (
            <div className="absolute left-0 right-0 z-10 flex items-center" style={{ top: currentTop }}>
              <div className="size-2 rounded-full bg-primary -ml-1 shrink-0" />
              <div className="flex-1 border-t-2 border-primary" />
            </div>
          )}
          {blocks.map((block) => {
            const style = block.isCDP && block.status ? bookingStatusStyle(block.status) : null
            return (
              <div key={block.key}
                onClick={() => block.booking && onBookingClick(block.booking)}
                className={cn(
                  "absolute left-1 right-1 rounded overflow-hidden border-l-[3px] px-1.5 py-1",
                  block.isCDP && style
                    ? `${style.border} ${style.bg} cursor-pointer hover:brightness-95`
                    : "bg-muted/40 border-muted-foreground/30"
                )}
                style={{ top: block.top + 1, height: Math.max(22, block.height - 2) }}
              >
                <p className={cn("text-[11px] font-semibold leading-tight truncate", block.isCDP && style ? style.text : "text-muted-foreground")}>
                  {block.label}
                </p>
                {block.height > 32 && block.sub && (
                  <p className="text-[10px] text-muted-foreground/80 mt-0.5 truncate">{block.sub}</p>
                )}
                {block.isCDP && block.status && block.height > 46 && (
                  <p className={cn("text-[10px] font-medium mt-0.5 capitalize truncate", style?.text)}>{block.status}</p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─── Week View (7-column grid) ────────────────────────────────────────────────

function WeekView({
  weekDates, bookings, calEvents, todayIso, onBookingClick,
}: {
  weekDates: Date[]; bookings: Booking[]; calEvents: CalEvent[]
  todayIso: string; onBookingClick: (b: Booking) => void
}) {
  return (
    <div className="grid grid-cols-7 gap-px border border-border rounded-lg overflow-hidden">
      {weekDates.map((d) => {
        const iso = toIso(d)
        const isToday = iso === todayIso
        const dayBookings = bookings.filter((b) => b.date === iso && isActiveBooking(b))
        const dayEvents = calEvents.filter((e) => {
          if (!e.start) return false
          return (e.start.length === 10 ? e.start : toIso(new Date(e.start))) === iso
        })
        return (
          <div key={iso} className={cn("flex flex-col bg-card min-h-[160px]", isToday && "bg-primary/5")}>
            <div className={cn("px-1.5 py-1 text-center border-b border-border", isToday ? "bg-primary text-primary-foreground" : "bg-muted/50")}>
              <p className="text-[10px] font-semibold uppercase">{DAY_ABBR[d.getDay()]}</p>
              <p className="text-sm font-bold">{d.getDate()}</p>
            </div>
            <div className="flex flex-col gap-1 p-1 overflow-hidden">
              {dayBookings.map((b) => {
                const style = bookingStatusStyle(b.status)
                return (
                  <button key={b.id} onClick={() => onBookingClick(b)}
                    className={cn("w-full text-left rounded border-l-2 px-1 py-0.5 text-[10px] truncate", style.border, style.bg, style.text)}>
                    {b.time ? <LocalTime slot={b.time} dateIso={b.date} utcDatetime={b.utcDatetime} className="shrink-0" /> : ""} {b.prepMasterName || "Session"}
                  </button>
                )
              })}
              {dayEvents.map((e) => (
                <div key={e.id} className="rounded border-l-2 border-muted-foreground/40 bg-muted/30 px-1 py-0.5 text-[10px] text-muted-foreground truncate">
                  {e.allDay ? "All day" : fmtEventTime(e.start)} {e.title}
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Week Strip (Day view navigation) ────────────────────────────────────────

function WeekStrip({
  weekDates, selectedDate, todayIso, bookingsByDate, eventsByDate, onSelect,
}: {
  weekDates: Date[]; selectedDate: string; todayIso: string
  bookingsByDate: Record<string, Booking[]>; eventsByDate: Record<string, CalEvent[]>
  onSelect: (iso: string) => void
}) {
  return (
    <div className="grid grid-cols-7 gap-px rounded-lg border border-border overflow-hidden mb-4">
      {weekDates.map((d) => {
        const iso = toIso(d)
        const isSelected = iso === selectedDate
        const isToday = iso === todayIso
        const hasBooking = (bookingsByDate[iso]?.filter(isActiveBooking).length ?? 0) > 0
        const hasEvent = (eventsByDate[iso]?.length ?? 0) > 0
        return (
          <button key={iso} onClick={() => onSelect(iso)}
            className={cn("flex flex-col items-center gap-1 py-2 transition-colors",
              isSelected ? "bg-primary text-primary-foreground" : isToday ? "bg-primary/10" : "bg-card hover:bg-muted"
            )}>
            <span className={cn("text-[10px] font-semibold uppercase", isSelected ? "text-primary-foreground/70" : isToday ? "text-primary" : "text-muted-foreground")}>
              {DAY_ABBR[d.getDay()]}
            </span>
            <span className={cn("text-base font-bold", isSelected ? "text-primary-foreground" : isToday ? "text-primary" : "")}>{d.getDate()}</span>
            <div className="flex gap-0.5">
              {hasBooking && <div className={cn("size-1.5 rounded-full", isSelected ? "bg-primary-foreground" : "bg-primary")} />}
              {hasEvent && <div className={cn("size-1.5 rounded-full", isSelected ? "bg-primary-foreground/60" : "bg-muted-foreground")} />}
            </div>
          </button>
        )
      })}
    </div>
  )
}

// ─── Month Grid ───────────────────────────────────────────────────────────────

function MonthGrid({
  viewMonth, selectedDate, todayIso, bookingsByDate, eventsByDate, onSelectDay,
}: {
  viewMonth: Date; selectedDate: string; todayIso: string
  bookingsByDate: Record<string, Booking[]>; eventsByDate: Record<string, CalEvent[]>
  onSelectDay: (iso: string) => void
}) {
  const cells = buildMonthCells(viewMonth.getFullYear(), viewMonth.getMonth())
  const curMonth = viewMonth.getMonth()
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <div className="grid grid-cols-7 border-b border-border bg-muted/50">
        {DAY_LETTER.map((l, i) => (
          <div key={i} className={cn("text-center text-[11px] font-semibold text-muted-foreground py-2", i < 6 && "border-r border-border")}><span className="sm:hidden">{l}</span><span className="hidden sm:inline">{DAY_ABBR[i]}</span></div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((d, i) => {
          const iso = toIso(d)
          const isCurrentMonth = d.getMonth() === curMonth
          const isSelected = iso === selectedDate
          const isToday = iso === todayIso
          const activeBookings = (bookingsByDate[iso] ?? []).filter(isActiveBooking)
          // Sessions first, then calendar events; at most three lines so squares stay readable.
          const items = [
            ...activeBookings.map((b) => ({ id: b.id, time: b.time, label: b.prepMasterName || "Session", style: bookingStatusStyle(b.status) })),
            ...(eventsByDate[iso] ?? []).map((e) => ({ id: e.id, time: e.allDay ? "" : fmtEventTime(e.start), label: e.title, style: null })),
          ]
          const col = i % 7
          const totalRows = cells.length / 7
          const row = Math.floor(i / 7)
          return (
            <button key={i} onClick={() => onSelectDay(iso)}
              className={cn(
                "flex min-w-0 flex-col items-start p-1.5 min-h-[64px] sm:min-h-[112px] transition-colors text-left",
                col < 6 && "border-r border-border",
                row < totalRows - 1 && "border-b border-border",
                isSelected ? "bg-primary/10 ring-inset ring-1 ring-primary" : isToday ? "bg-primary/5" : "hover:bg-muted/50",
                !isCurrentMonth && "opacity-40"
              )}>
              <span className={cn(
                "inline-flex size-6 items-center justify-center rounded-full text-xs font-medium mb-1",
                isSelected ? "bg-primary text-primary-foreground" :
                isToday ? "bg-primary/20 text-primary font-bold" : ""
              )}>{d.getDate()}</span>
              {/* Phones are too narrow for text, so they get a dot per item. */}
              <div className="flex flex-wrap gap-1 sm:hidden">
                {items.slice(0, 4).map((it) => (
                  <span key={it.id} className={cn("size-1.5 rounded-full", !it.style ? "bg-muted-foreground/60" : it.style.border.includes("amber") ? "bg-amber-400" : "bg-primary")} />
                ))}
              </div>
              <div className="hidden w-full flex-col gap-1 overflow-hidden sm:flex">
                {items.slice(0, 3).map((it) => (
                  <div key={it.id} title={`${it.time} ${it.label}`.trim()}
                    className={cn("truncate rounded border-l-2 px-1.5 py-0.5 text-[11px] leading-4", it.style ? [it.style.border, it.style.bg, it.style.text, "font-medium"] : "border-muted-foreground/30 bg-muted/60 text-muted-foreground")}>
                    {it.time && <span className="mr-1 font-semibold">{it.time.replace(":00", "").replace(/\s?([AP])M$/, (_, m) => m.toLowerCase())}</span>}
                    {it.label}
                  </div>
                ))}
                {items.length > 3 && <p className="px-1 text-[11px] text-muted-foreground">+{items.length - 3} more</p>}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

const SESSION_MINUTES: Record<string, string> = { "private-30": "30 min", "private-45": "45 min", "private-60": "60 min", "private-90": "90 min", "pack-hour": "60 min" }

// Mirrors the app's Upcoming card (apps/mobile/app/member/(tabs)/index.tsx).
function UpcomingList({ bookings, onOpen }: { bookings: Booking[]; onOpen: (b: Booking) => void }) {
  // Days are the viewer's local days, which the server can't know, so switch over after mount.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const startMs = (b: Booking) => {
    if (b.utcDatetime) return new Date(b.utcDatetime).getTime()
    const t = b.time ? parseBookingHM(b.time) : null
    return new Date(`${b.date}T00:00:00`).getTime() + (t ? (t.hour * 60 + t.minute) * 60_000 : 0)
  }
  const groups = new Map<string, Booking[]>()
  for (const b of [...bookings].sort((x, y) => startMs(x) - startMs(y))) {
    const day = mounted && b.utcDatetime ? new Date(b.utcDatetime) : new Date(`${b.date}T00:00:00`)
    const key = day.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
    groups.set(key, [...(groups.get(key) ?? []), b])
  }

  return (
    <>
      {bookings.length === 0 && (
        <p className="text-sm text-muted-foreground">No sessions coming up. Book a PrepMaster to get started.</p>
      )}
      {[...groups].map(([day, items]) => (
        <div key={day}>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">{day}</h3>
          <ul className="divide-y">
            {items.map((b) => {
              const mins = b.sessionType ? SESSION_MINUTES[b.sessionType] ?? b.sessionType : ""
              const status = b.status.toLowerCase()
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => onOpen(b)} className="flex w-full items-center gap-3 rounded-md px-1 py-3 text-left text-sm transition-colors hover:bg-muted/50">
                    <span className="w-28 shrink-0 whitespace-nowrap font-semibold">
                      {b.time ? <LocalTime slot={b.time} dateIso={b.date} utcDatetime={b.utcDatetime} /> : ""}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{b.prepMasterName || "PrepMaster"}</span>
                    {mins && <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{mins}</span>}
                    <span title={b.status} aria-label={b.status} className={cn("size-2 shrink-0 rounded-full", status === "confirmed" ? "bg-primary" : status === "pending" ? "bg-amber-400" : "bg-muted-foreground")} />
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" /> Confirmed</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber-400" /> Pending</span>
      </div>
    </>
  )
}

export function MemberTabView({
  upcoming, past, cancelled,
  credits, plans, calendarConnected,
  availabilityMap, timezoneMap,
}: {
  upcoming: Booking[]
  past: Booking[]
  cancelled: Booking[]
  credits: number
  plans: MemberPlan[]
  calendarConnected: boolean
  availabilityMap: Record<string, DayAvailability[]>
  timezoneMap: Record<string, string | null>
}) {
  const todayIso = toIso(new Date())
  const [tab, setTab] = useState<"list" | "calendar">("list")
  const [view, setView] = useState<ViewMode>("month")
  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [calEvents, setCalEvents] = useState<CalEvent[]>([])
  const [calLoading, setCalLoading] = useState(false)
  const [sheetBooking, setSheetBooking] = useState<Booking | null>(null)

  // Only active (pending/confirmed) bookings shown on calendar
  const activeBookings = useMemo(() => [...upcoming, ...past].filter(isActiveBooking), [upcoming, past])

  useEffect(() => {
    if (tab !== "calendar" || !calendarConnected) return
    setCalLoading(true)
    const rangeStart = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1)
    const rangeEnd = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 2, 1)
    fetch(`/api/portal/calendar-events?timeMin=${rangeStart.toISOString()}&timeMax=${rangeEnd.toISOString()}`)
      .then((r) => r.json())
      .then((d) => { if (d.events) setCalEvents(d.events) })
      .catch(() => {})
      .finally(() => setCalLoading(false))
  }, [tab, calendarConnected, viewMonth])

  // The calendar places sessions by day and hour, so move them into the viewer's time zone.
  // (Only rendered after a click, so this never runs during server rendering.)
  const calendarBookings = useMemo(() => activeBookings.map((b) => {
    if (!b.utcDatetime) return b
    const d = new Date(b.utcDatetime)
    return { ...b, date: toIso(d), time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) }
  }), [activeBookings])
  // Open the stored booking, not the shifted copy, so rescheduling and cancelling see real values.
  const openFromCalendar = (b: Booking) => setSheetBooking(activeBookings.find((x) => x.id === b.id) ?? b)

  const bookingsByDate = useMemo(() => {
    const map: Record<string, Booking[]> = {}
    for (const b of calendarBookings) {
      if (!b.date) continue
      if (!map[b.date]) map[b.date] = []
      map[b.date].push(b)
    }
    return map
  }, [calendarBookings])

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalEvent[]> = {}
    for (const e of calEvents) {
      if (!e.start) continue
      const iso = e.start.length === 10 ? e.start : toIso(new Date(e.start))
      if (!map[iso]) map[iso] = []
      map[iso].push(e)
    }
    return map
  }, [calEvents])

  const weekDates = useMemo(() => buildWeekDates(selectedDate), [selectedDate])

  function prevPeriod() {
    if (view === "month") {
      setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
    } else if (view === "week") {
      const d = new Date(`${selectedDate}T00:00:00`); d.setDate(d.getDate() - 7); setSelectedDate(toIso(d))
    } else {
      const d = new Date(`${selectedDate}T00:00:00`); d.setDate(d.getDate() - 1); setSelectedDate(toIso(d))
    }
  }

  function nextPeriod() {
    if (view === "month") {
      setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
    } else if (view === "week") {
      const d = new Date(`${selectedDate}T00:00:00`); d.setDate(d.getDate() + 7); setSelectedDate(toIso(d))
    } else {
      const d = new Date(`${selectedDate}T00:00:00`); d.setDate(d.getDate() + 1); setSelectedDate(toIso(d))
    }
  }

  const navLabel = useMemo(() => {
    if (view === "month") return `${MONTH_NAMES[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`
    if (view === "week") {
      const start = weekDates[0]; const end = weekDates[6]
      if (start.getMonth() === end.getMonth())
        return `${MONTH_NAMES[start.getMonth()]} ${start.getDate()}–${end.getDate()}, ${start.getFullYear()}`
      return `${MONTH_NAMES[start.getMonth()]} ${start.getDate()} – ${MONTH_NAMES[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`
    }
    return new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
  }, [view, viewMonth, selectedDate, weekDates])

  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-semibold">Upcoming</h2>
            <div className="flex gap-0.5 rounded-lg border bg-muted p-0.5">
              {([["list", "List", List], ["calendar", "Calendar", CalendarDays]] as const).map(([value, label, Icon]) => (
                <button key={value} type="button" onClick={() => setTab(value)} aria-pressed={tab === value}
                  className={cn("flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors",
                    tab === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                  <Icon className="size-3.5" /> {label}
                </button>
              ))}
            </div>
          </div>

          {tab === "list" ? <UpcomingList bookings={upcoming} onOpen={setSheetBooking} /> : (
            <div>
            {/* Controls */}
            <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
              <div className="flex rounded-md border border-border overflow-hidden text-sm">
                {(["month","week","day"] as ViewMode[]).map((v) => (
                  <button key={v} onClick={() => setView(v)}
                    className={cn("px-3 py-1.5 font-medium capitalize transition-colors",
                      view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                    )}>{v}</button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={prevPeriod} className="rounded-md p-1.5 hover:bg-muted transition-colors">
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-sm font-semibold min-w-[180px] text-center">{navLabel}</span>
                <button onClick={nextPeriod} className="rounded-md p-1.5 hover:bg-muted transition-colors">
                  <ChevronRight className="size-4" />
                </button>
                <button
                  onClick={() => { setSelectedDate(todayIso); setViewMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)) }}
                  className="ml-1 text-xs font-medium px-2 py-1 rounded border border-border hover:bg-muted transition-colors">
                  Today
                </button>
              </div>
            </div>

            <p className="mb-2 text-xs text-muted-foreground">Times shown in {timezoneAbbrOn(new Date(`${selectedDate}T12:00:00`))}</p>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-primary/60 border-l-2 border-primary" /> Confirmed</span>
              <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-amber-100 dark:bg-amber-900/30 border-l-2 border-amber-400" /> Pending</span>
              {calendarConnected
                ? <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-muted/60 border-l-2 border-muted-foreground/40" /> Google Calendar</span>
                : <span className="italic">Connect Google Calendar on your Profile page to see your other events</span>
              }
            </div>

            {view === "month" && (
              <MonthGrid
                viewMonth={viewMonth} selectedDate={selectedDate} todayIso={todayIso}
                bookingsByDate={bookingsByDate} eventsByDate={eventsByDate}
                onSelectDay={(iso) => { setSelectedDate(iso); setView("day") }}
              />
            )}

            {view === "week" && (
              <WeekView
                weekDates={weekDates} bookings={calendarBookings} calEvents={calEvents}
                todayIso={todayIso} onBookingClick={openFromCalendar}
              />
            )}

            {view === "day" && (
              <div>
                <WeekStrip
                  weekDates={weekDates} selectedDate={selectedDate} todayIso={todayIso}
                  bookingsByDate={bookingsByDate} eventsByDate={eventsByDate}
                  onSelect={setSelectedDate}
                />
                <DayTimeline
                  dateIso={selectedDate} bookings={calendarBookings} calEvents={calEvents}
                  todayIso={todayIso} onBookingClick={openFromCalendar}
                />
              </div>
            )}

            {calLoading && <p className="text-xs text-muted-foreground mt-3 text-center">Loading calendar events…</p>}
            </div>
          )}
        </CardContent>
      </Card>

      {tab === "list" && (
        <>
          {past.length > 0 && (
            <section className="flex flex-col gap-4">
              <h2 className="font-heading text-xl font-bold tracking-tight text-muted-foreground">Past sessions</h2>
              <ul className="flex flex-col gap-3 opacity-75">
                {past.map((b) => (
                  <li key={b.id}><BookingRow booking={b} availability={[]} /></li>
                ))}
              </ul>
            </section>
          )}

          {cancelled.length > 0 && (
            <CollapsibleSection title="Cancelled & declined" count={cancelled.length}>
              <ul className="flex flex-col gap-3 opacity-60">
                {cancelled.map((b) => (
                  <li key={b.id}><BookingRow booking={b} availability={[]} /></li>
                ))}
              </ul>
            </CollapsibleSection>
          )}
        </>
      )}

      {/* Booking detail sheet */}
      <Sheet open={!!sheetBooking} onOpenChange={(open) => { if (!open) setSheetBooking(null) }}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader><SheetTitle>Session details</SheetTitle></SheetHeader>
          {sheetBooking && (
            <div className="px-4 pb-6">
              <BookingRow
                booking={sheetBooking}
                availability={availabilityMap[sheetBooking.prepMasterName] ?? []}
                prepMasterTimezone={timezoneMap[sheetBooking.prepMasterName] ?? null}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
