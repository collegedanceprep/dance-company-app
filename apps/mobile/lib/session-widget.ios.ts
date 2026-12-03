// Feeds the "My bookings" and "Dashboard" home screen widgets. iOS only; see session-widget.ts for other platforms.
import MonthStats, { type MonthStatsProps } from "@/widgets/MonthStats"
import MySessions, { type MySessionsProps, type WidgetSession } from "@/widgets/MySessions"
import { formatTime, type Booking } from "@/components/BookingDetailModal"
import { fallbackUtcMs } from "@/lib/time-utils"
import type { MonthSource, PrepMasterSource } from "@/lib/session-widget"

type Source = { id: string; date: string; time: string; utcDatetime?: string | null; status: string }

function upcoming<T extends Source>(bookings: T[], nameOf: (b: T) => string): WidgetSession[] {
  return bookings
    .filter((b) => /^(confirmed|pending)$/i.test(b.status))
    .map((b) => {
      const start = b.utcDatetime ? new Date(b.utcDatetime).getTime() : fallbackUtcMs(b.date, b.time)
      return {
        id: b.id,
        start,
        // Formatted on the phone, so each person sees their own time zone
        day: new Date(start).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
        time: formatTime(b.time, b.utcDatetime),
        name: nameOf(b),
        pending: /^pending$/i.test(b.status),
      }
    })
    .filter((s) => s.start > Date.now())
    .sort((a, b) => a.start - b.start)
}

// The PrepMaster dashboard reloads every few seconds; only redraw when something changed
let published = ""

function publish(props: MySessionsProps) {
  const next = JSON.stringify(props)
  if (next === published) return
  // One entry now and one as each session starts, so passed sessions drop off without opening the app
  MySessions.updateTimeline([new Date(), ...props.sessions.map((s) => new Date(s.start))].map((date) => ({ date, props })))
  published = next
}

export function publishSessions(bookings: Booking[]) {
  try {
    publish({ signedIn: true, role: "dancer", sessions: upcoming(bookings, (b) => b.prepMasterName).slice(0, 8) })
  } catch {
    // The widget is a bonus; never let it break a screen
  }
}

export function publishPrepMasterSessions(bookings: PrepMasterSource[]) {
  try {
    const all = upcoming(bookings, (b) => b.dancerName || "Member")
    publish({ signedIn: true, role: "prepMaster", sessions: all.slice(0, 8), pendingStarts: all.filter((s) => s.pending).map((s) => s.start) })
  } catch {}
}

let publishedStats = ""

// Counted the same way as the dashboard the person is looking at, so the numbers match
function countMonth(bookings: MonthSource[], role: "admin" | "prepMaster", at: Date): MonthStatsProps {
  const month = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}`
  const counts = { role, month, total: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 }
  for (const b of bookings) {
    if (!b.date?.startsWith(month)) continue
    counts.total++
    const status = b.status?.toLowerCase() ?? ""
    const start = startOf(b, role)
    const past = start > 0 && start <= at.getTime()
    if (role === "prepMaster") {
      if (status.startsWith("cancelled") || status === "declined") counts.cancelled++
      else counts[status === "pending" ? "pending" : past ? "completed" : "confirmed"]++
    } else {
      // As on the admin overview: late cancellations still bill, so they count as completed too
      if (status.startsWith("cancelled")) counts.cancelled++
      if (status === "pending") counts.pending++
      if (status === "confirmed" && !past) counts.confirmed++
      if (status !== "cancelled" && past) counts.completed++
    }
  }
  return counts
}

// A booking without a time falls back to its date, exactly as each dashboard does it
function startOf(b: MonthSource, role: "admin" | "prepMaster"): number {
  if (b.utcDatetime) return new Date(b.utcDatetime).getTime()
  if (b.date && b.time) return fallbackUtcMs(b.date, b.time)
  return b.date ? new Date(role === "admin" ? b.date : `${b.date}T00:00:00`).getTime() : 0
}

export function publishMonthStats(bookings: MonthSource[], role: "admin" | "prepMaster") {
  try {
    const now = new Date()
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    // Redrawn as sessions start (confirmed becomes completed) and when the month ends
    const changes = bookings.map((b) => startOf(b, role)).filter((t) => t > now.getTime() && t < nextMonth.getTime()).sort((a, b) => a - b)
    const entries = [now, ...changes.slice(0, 40).map((t) => new Date(t)), nextMonth].map((date) => ({
      date,
      // At the month rollover the old counts are kept, and the widget asks for a refresh
      props: countMonth(bookings, role, date === nextMonth ? now : date),
    }))
    const next = JSON.stringify(entries.map((e) => e.props))
    if (next === publishedStats) return
    MonthStats.updateTimeline(entries)
    publishedStats = next
  } catch {}
}

export function clearSessionWidget() {
  try {
    published = ""
    MySessions.updateSnapshot({ signedIn: false, sessions: [] })
    publishedStats = ""
    MonthStats.updateSnapshot({ role: null, month: "", total: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 })
  } catch {}
}
