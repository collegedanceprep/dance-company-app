// Feeds the "My bookings" and "Dashboard" home screen widgets. iOS only; see session-widget.ts for other platforms.
import MonthStats, { type MonthStatsProps } from "@/widgets/MonthStats"
import MySessions, { type MySessionsProps, type WidgetSession } from "@/widgets/MySessions"
import { formatTime, type Booking } from "@/components/BookingDetailModal"
import { fallbackUtcMs } from "@/lib/time-utils"
import { authClient } from "@/lib/auth-client"
import { API_BASE } from "@/lib/config"
import type { MonthSource, PrepMasterSource, WidgetView } from "@/lib/session-widget"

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

// Which part of the app is open. Only that part's data may reach the widgets, so a late
// response from the view just left can't put its numbers back.
let view: WidgetView = null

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
  if (view !== "member") return
  try {
    publish({ signedIn: true, role: "dancer", sessions: upcoming(bookings, (b) => b.prepMasterName).slice(0, 8) })
  } catch {
    // The widget is a bonus; never let it break a screen
  }
}

export function publishPrepMasterSessions(bookings: PrepMasterSource[]) {
  if (view !== "portal") return
  try {
    const all = upcoming(bookings, (b) => b.dancerName || "Member")
    publish({ signedIn: true, role: "prepMaster", sessions: all.slice(0, 8), pendingStarts: all.filter((s) => s.pending).map((s) => s.start) })
  } catch {}
}

let publishedStats = ""

// Counted the same way as the PrepMaster dashboard, so the numbers match
function countMonth(bookings: MonthSource[], at: Date): MonthStatsProps {
  const month = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}`
  const counts = { signedIn: true, role: "prepMaster" as const, month, total: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 }
  for (const b of bookings) {
    if (!b.date?.startsWith(month)) continue
    counts.total++
    const status = b.status?.toLowerCase() ?? ""
    const start = startOf(b)
    if (status.startsWith("cancelled") || status === "declined") counts.cancelled++
    else counts[status === "pending" ? "pending" : start > 0 && start <= at.getTime() ? "completed" : "confirmed"]++
  }
  return counts
}

// A booking without a time falls back to its date, exactly as the dashboard does it
function startOf(b: MonthSource): number {
  if (b.utcDatetime) return new Date(b.utcDatetime).getTime()
  if (b.date && b.time) return fallbackUtcMs(b.date, b.time)
  return b.date ? new Date(`${b.date}T00:00:00`).getTime() : 0
}

// PrepMasters only, and only their own bookings
export function publishMonthStats(bookings: MonthSource[]) {
  if (view !== "portal") return
  try {
    const now = new Date()
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    // Redrawn as sessions start (confirmed becomes completed) and when the month ends
    const changes = bookings.map(startOf).filter((t) => t > now.getTime() && t < nextMonth.getTime()).sort((a, b) => a - b)
    const entries = [now, ...changes.slice(0, 40).map((t) => new Date(t)), nextMonth].map((date) => ({
      date,
      // At the month rollover the old counts are kept, and the widget asks for a refresh
      props: countMonth(bookings, date === nextMonth ? now : date),
    }))
    const next = JSON.stringify(entries.map((e) => e.props))
    if (next === publishedStats) return
    MonthStats.updateTimeline(entries)
    publishedStats = next
  } catch {}
}

// The Dashboard widget with no numbers on it: signed out, or in a view that may not see them
function lockMonthStats(signedIn: boolean) {
  publishedStats = ""
  MonthStats.updateSnapshot({ signedIn, month: "", total: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 })
}

export function setWidgetView(next: WidgetView) {
  view = next
  try {
    if (next === "member" || next === "admin") lockMonthStats(true)
    // Replaces any member sessions and links left over from visiting the member view
    if (next === "admin") publish({ signedIn: true, role: "admin", sessions: [] })
  } catch {}
}

// Fetches fresh data for the open view, whichever screen of it is showing
export async function refreshWidgets() {
  const asked = view
  // The admin view has nothing to put on either widget
  if (!asked || asked === "admin") return
  try {
    const { data, error } = await authClient.$fetch(`${API_BASE}/api/${asked}/dashboard`)
    if (view !== asked) return
    // No PrepMaster record or no access: don't leave another view's numbers up
    const status = (error as { status?: number } | null)?.status
    if (asked === "portal" && (status === 403 || status === 404)) lockMonthStats(true)
    if (error || !data) return
    const d = data as any
    published = ""
    publishedStats = ""
    if (asked === "member") publishSessions(d.upcoming ?? [])
    else {
      publishPrepMasterSessions(d.upcoming ?? [])
      publishMonthStats([...(d.upcoming ?? []), ...(d.completed ?? []), ...(d.cancelled ?? [])])
    }
  } catch {}
}

export function clearSessionWidget() {
  view = null
  try {
    published = ""
    MySessions.updateSnapshot({ signedIn: false, sessions: [] })
    lockMonthStats(false)
  } catch {}
}
