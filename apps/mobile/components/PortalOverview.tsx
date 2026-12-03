// PrepMaster dashboard summary and history. Everything here is derived from the
// PrepMaster's own bookings — no revenue, pay, or other PrepMasters' data.
import React, { useEffect, useState } from "react"
import { View, Text, TouchableOpacity, Modal, ScrollView, Switch } from "react-native"
import * as SecureStore from "expo-secure-store"
import { SafeAreaView } from "react-native-safe-area-context"
import { ChevronLeft, ChevronRight, Check, X, Clock, CalendarDays } from "lucide-react-native"
import { SPACING, RADIUS, initials } from "@/constants/theme"
import { useColors } from "@/lib/theme-context"
import { formatTime } from "@/components/BookingDetailModal"
import { useTourTarget } from "@/lib/tour"
import { fallbackUtcMs, getTimezoneAbbr } from "@/lib/time-utils"

type Booking = {
  id: string; date: string; time: string; utcDatetime: string | null
  status: string; dancerName: string; sessionType?: string
}
type CalEvent = { id: string; title: string; start: string | null; end: string | null; allDay: boolean; location?: string | null }
const LENGTHS = ["30 min", "45 min", "60 min", "90 min"]
// One color per session length, shared by the tiles and the chart
const LENGTH_COLORS: Record<string, string> = { "30 min": "#22c1dc", "45 min": "#a78bfa", "60 min": "#f43f9e", "90 min": "#fb923c" }
const SHOW_EVENTS_KEY = "portal-schedule-calendar-events"
type Bucket = "pending" | "confirmed" | "completed" | "cancelled"

const BUCKET_LABELS: Record<Bucket, string> = { pending: "Pending", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" }

function startMs(b: Booking): number {
  if (b.utcDatetime) return new Date(b.utcDatetime).getTime()
  if (b.date && b.time) return fallbackUtcMs(b.date, b.time)
  return b.date ? new Date(`${b.date}T00:00:00`).getTime() : 0
}

function bucketOf(b: Booking): Bucket {
  const s = b.status.toLowerCase()
  if (s.startsWith("cancelled") || s === "declined") return "cancelled"
  if (s === "pending") return "pending"
  const t = startMs(b)
  return t > 0 && t <= Date.now() ? "completed" : "confirmed"
}

// Local-time "YYYY-MM"
function monthKey(offset: number) {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function monthName(key: string, month: "long" | "short", withYear = false) {
  const [y, m] = key.split("-").map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", withYear ? { month, year: "numeric" } : { month })
}

export function length(sessionType?: string) {
  const mins = sessionType?.match(/(\d+)$/)?.[1]
  return mins ? `${mins} min` : null
}

function Avatar({ name }: { name: string }) {
  const COLORS = useColors()
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.pinkLight, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: COLORS.primary, fontWeight: "700", fontSize: 14 }}>{initials(name || "Member")}</Text>
    </View>
  )
}

function SessionLine({ booking: b }: { booking: Booking }) {
  const COLORS = useColors()
  const detail = [b.time ? formatTime(b.time, b.utcDatetime) : null, length(b.sessionType)].filter(Boolean).join(" · ")
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 15, fontWeight: "700", color: COLORS.text }} numberOfLines={1}>{b.dancerName || "Member"}</Text>
      <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>{detail}</Text>
    </View>
  )
}

// ── Month tiles + next session + replies needed ─────────────────────────────

export function PortalSummary<T extends Booking>({
  bookings, events, onOpen, renderCard,
}: { bookings: T[]; events: CalEvent[]; onOpen: (b: T) => void; renderCard: (b: T) => React.ReactNode }) {
  const COLORS = useColors()
  const tMonth = useTourTarget("portal-month", "portal-dashboard")
  const tToday = useTourTarget("portal-today", "portal-dashboard")
  const [offset, setOffset] = useState(0)
  const [showEvents, setShowEvents] = useState(false)
  useEffect(() => {
    SecureStore.getItemAsync(SHOW_EVENTS_KEY).then((v) => { if (v === "on") setShowEvents(true) }).catch(() => {})
  }, [])
  function toggleEvents(on: boolean) {
    setShowEvents(on)
    SecureStore.setItemAsync(SHOW_EVENTS_KEY, on ? "on" : "off").catch(() => {})
  }
  const [openBucket, setOpenBucket] = useState<Bucket | "requests" | null>(null)

  const key = monthKey(offset)
  const inMonth = bookings.filter((b) => b.date?.startsWith(key))
  const byBucket = (k: Bucket) => inMonth.filter((b) => bucketOf(b) === k).sort((a, b) => startMs(a) - startMs(b))

  const upcoming = bookings.filter((b) => startMs(b) > Date.now()).sort((a, b) => startMs(a) - startMs(b))
  const waiting = upcoming.filter((b) => bucketOf(b) === "pending")
  // Everything on today's date in the viewer's own time zone, earliest first
  const todayLabel = new Date().toDateString()
  const today = bookings
    .filter((b) => bucketOf(b) !== "cancelled" && startMs(b) > 0 && new Date(startMs(b)).toDateString() === todayLabel)
    .sort((a, b) => startMs(a) - startMs(b))

  // Calendar events that overlap today. All-day dates are "YYYY-MM-DD" with an exclusive end.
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
    ...today.map((b) => ({ at: startMs(b), booking: b as T | null, event: null as CalEvent | null })),
    ...(showEvents ? todayEvents : []).map((e) => ({ at: e.allDay ? dayStart : eventMs(e.start!), booking: null as T | null, event: e as CalEvent | null })),
  ].sort((a, b) => a.at - b.at)

  const listed = openBucket === "requests" ? waiting : openBucket ? byBucket(openBucket) : []
  const tiles: { key: Bucket; color: string }[] = [
    { key: "pending", color: COLORS.amber },
    { key: "confirmed", color: COLORS.primary },
    { key: "completed", color: COLORS.green },
    { key: "cancelled", color: COLORS.red },
  ]
  const card = { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md }
  const label = { fontSize: 11, fontWeight: "700" as const, letterSpacing: 0.8, textTransform: "uppercase" as const }
  const divider = <View style={{ height: 1, backgroundColor: COLORS.border }} />

  return (
    <View style={{ gap: SPACING.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <TouchableOpacity onPress={() => setOffset((o) => o - 1)} hitSlop={8} style={{ padding: 4 }} accessibilityLabel="Previous month">
          <ChevronLeft size={20} color={COLORS.accent} />
        </TouchableOpacity>
        <Text style={{ fontSize: 19, color: COLORS.text, fontFamily: "Sora_600SemiBold" }}>{monthName(key, "long", true)}</Text>
        <TouchableOpacity onPress={() => setOffset((o) => o + 1)} hitSlop={8} style={{ padding: 4 }} accessibilityLabel="Next month">
          <ChevronRight size={20} color={COLORS.accent} />
        </TouchableOpacity>
      </View>

      <View ref={tMonth} collapsable={false} style={[card, { padding: SPACING.sm }]}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: COLORS.text }}>Bookings this month</Text>
          <Text style={{ fontSize: 16, fontWeight: "700", color: COLORS.text }}>{inMonth.length}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {tiles.map((t) => (
            <TouchableOpacity key={t.key} onPress={() => setOpenBucket(t.key)} activeOpacity={0.7}
              style={{ flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.background }}>
              <Text style={{ fontSize: 17, fontWeight: "700", color: t.color }}>{byBucket(t.key).length}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[label, { fontSize: 9, letterSpacing: 0.2, color: COLORS.textSecondary, marginTop: 1 }]}>{BUCKET_LABELS[t.key]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {divider}

      <View ref={tToday} collapsable={false} style={[card, { gap: 4 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, color: COLORS.primary, fontFamily: "Sora_600SemiBold" }}>Today's schedule</Text>
            <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>
              {new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
            </Text>
          </View>
          <Text style={{ fontSize: 11, color: COLORS.textSecondary }}>Show Calendar Events</Text>
          <Switch value={showEvents} onValueChange={toggleEvents} trackColor={{ true: COLORS.primary, false: COLORS.border }}
            accessibilityLabel="Show calendar events" style={{ transform: [{ scale: 0.8 }] }} />
        </View>
        {schedule.length === 0 ? <Text style={{ fontSize: 13, color: COLORS.textMuted, paddingTop: 6 }}>Nothing scheduled today.</Text> : null}
        {schedule.map(({ booking: b, event: e }, i) => {
          if (!b) {
            const when = e!.allDay ? "All day" : `${clock(e!.start!)}${e!.end ? ` – ${clock(e!.end)}` : ""} ${getTimezoneAbbr()}`.trim()
            return (
              <View key={`e-${e!.id}`} style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: COLORS.border }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.accentLight, alignItems: "center", justifyContent: "center" }}>
                  <CalendarDays size={18} color={COLORS.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: COLORS.text }} numberOfLines={2}>{e!.title}</Text>
                  <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>{[when, e!.location].filter(Boolean).join(" · ")}</Text>
                </View>
                <Text style={{ fontSize: 11, fontWeight: "700", color: COLORS.accent }}>Calendar</Text>
              </View>
            )
          }
          const state = bucketOf(b)
          const color = state === "completed" ? COLORS.green : state === "pending" ? COLORS.amber : COLORS.primary
          return (
            <TouchableOpacity key={b.id} onPress={() => onOpen(b)} activeOpacity={0.7}
              style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: COLORS.border }}>
              <Avatar name={b.dancerName} />
              <SessionLine booking={b} />
              <Text style={{ fontSize: 11, fontWeight: "700", color }}>{state === "completed" ? "Done" : BUCKET_LABELS[state]}</Text>
              <ChevronRight size={16} color={COLORS.accent} />
            </TouchableOpacity>
          )
        })}
        {waiting.length > 0 && (
          <TouchableOpacity onPress={() => setOpenBucket("requests")} activeOpacity={0.8}
            style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginTop: 6, padding: 12, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.amber }}>
            <Clock size={20} color={COLORS.amber} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: COLORS.text }}>
                {waiting.length === 1 ? "1 open request needs your reply" : `${waiting.length} open requests need your reply`}
              </Text>
            </View>
            <ChevronRight size={18} color={COLORS.amber} />
          </TouchableOpacity>
        )}
      </View>

      {/* the screen's gap below is wider than ours; pull it in so the line sits evenly */}
      <View style={{ height: 1, backgroundColor: COLORS.border, marginBottom: SPACING.md - SPACING.lg }} />

      <Modal visible={openBucket !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpenBucket(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.background }} edges={["top"]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
            <Text style={{ fontSize: 17, fontWeight: "700", color: COLORS.text }}>{openBucket === "requests" ? "Needs your reply" : openBucket ? `${BUCKET_LABELS[openBucket]} · ${monthName(key, "long", true)}` : ""}</Text>
            <TouchableOpacity onPress={() => setOpenBucket(null)} hitSlop={8} accessibilityLabel="Close"><X size={22} color={COLORS.text} /></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: SPACING.md, gap: SPACING.sm }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            {openBucket && listed.length === 0 ? <Text style={{ fontSize: 13, color: COLORS.textMuted }}>{openBucket === "requests" ? "You're all caught up." : "No sessions here this month."}</Text> : null}
            {listed.map((b) => <View key={b.id}>{renderCard(b)}</View>)}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  )
}

// ── History: tap a month's bar to see its sessions ──────────────────────────

export function PortalHistory<T extends Booking>({ bookings, onOpen }: { bookings: T[]; onOpen: (b: T) => void }) {
  const COLORS = useColors()
  const tHistory = useTourTarget("portal-history", "portal-dashboard")
  const [page, setPage] = useState(0) // 0 = latest six months
  const [selected, setSelected] = useState<string | null>(monthKey(0)) // null = every month
  const [kind, setKind] = useState<string | null>(null) // session length filter

  const everything = bookings.filter((b) => { const k = bucketOf(b); return k === "completed" || (k === "cancelled" && b.date?.slice(0, 7) <= monthKey(0)) })
  const allDone = everything.filter((b) => bucketOf(b) === "completed")
  const past = kind ? everything.filter((b) => length(b.sessionType) === kind) : everything
  const months = Array.from({ length: 6 }, (_, i) => monthKey(i - 5 - page * 6))
  const completedIn = (k: string) => past.filter((b) => b.date?.startsWith(k) && bucketOf(b) === "completed").length
  const max = Math.max(1, ...months.map(completedIn))
  const rows = past.filter((b) => !selected || b.date?.startsWith(selected)).sort((a, b) => startMs(a) - startMs(b))
  const doneCount = rows.filter((b) => bucketOf(b) === "completed").length
  const hasOlder = past.some((b) => b.date && b.date.slice(0, 7) < months[0])
  const cancelledCount = rows.length - doneCount

  const statusOf = (b: T) => bucketOf(b) === "completed" ? "Completed" : b.status.toLowerCase() === "declined" ? "Declined" : "Cancelled"
  const sections: { title: string; color: string | null; items: T[] }[] = (selected
    ? [
        { title: "Completed", color: COLORS.green, items: rows.filter((b) => statusOf(b) === "Completed") },
        { title: "Cancelled", color: COLORS.red, items: rows.filter((b) => statusOf(b) === "Cancelled") },
        { title: "Declined", color: COLORS.amber, items: rows.filter((b) => statusOf(b) === "Declined") },
      ]
    : Array.from(new Set(rows.map((b) => b.date.slice(0, 7)))).sort().reverse().map((m) => ({ title: monthName(m, "long", true), color: null, items: rows.filter((b) => b.date.startsWith(m)) }))
  ).filter((section) => section.items.length > 0)

  function historyRow(b: T) {
    const d = new Date(`${b.date}T00:00:00`)
    const done = bucketOf(b) === "completed"
    const color = done ? COLORS.green : COLORS.red
    return (
      <TouchableOpacity key={b.id} onPress={() => onOpen(b)} activeOpacity={0.8}
        style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md }}>
        <View style={{ width: 38, alignItems: "center" }}>
          <Text style={{ fontSize: 11, color: COLORS.textMuted, textTransform: "uppercase" }}>{d.toLocaleDateString("en-US", { weekday: "short" })}</Text>
          <Text style={{ fontSize: 22, color: COLORS.text, fontFamily: "Sora_700Bold" }}>{d.getDate()}</Text>
        </View>
        <Avatar name={b.dancerName} />
        <SessionLine booking={b} />
        <View style={{ alignItems: "center", gap: 2 }}>
          {done ? <Check size={18} color={color} /> : <X size={18} color={color} />}
          <Text style={{ fontSize: 10, color }}>{done ? "Done" : b.status.toLowerCase() === "declined" ? "Declined" : "Cancelled"}</Text>
        </View>
      </TouchableOpacity>
    )
  }

  function pickKind(next: string) {
    const value = kind === next ? null : next
    setKind(value)
    // A chosen length starts with its whole history; clearing returns to this month
    setSelected(value ? null : monthKey(0))
    setPage(0)
  }

  function turn(step: number) {
    const nextPage = page + step
    setPage(nextPage)
    setSelected(kind ? null : monthKey(-nextPage * 6))
  }

  return (
    <View style={{ gap: SPACING.md }}>
      <View ref={tHistory} collapsable={false} style={{ gap: SPACING.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: COLORS.text }}>By session type</Text>
          <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>{allDone.length} completed all-time</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {LENGTHS.map((name) => {
            const n = allDone.filter((b) => length(b.sessionType) === name).length
            const on = kind === name
            return (
              <TouchableOpacity key={name} onPress={() => pickKind(name)} activeOpacity={0.7} accessibilityState={{ selected: on }}
                accessibilityLabel={`${name}: ${n} completed`}
                style={{ flex: 1, alignItems: "center", paddingVertical: 10, paddingHorizontal: 6, gap: 2, borderRadius: RADIUS.md, borderWidth: on ? 2 : 1, borderColor: on ? LENGTH_COLORS[name] : COLORS.border, backgroundColor: COLORS.surface, opacity: kind && !on ? 0.5 : 1 }}>
                <View style={{ width: 22, height: 5, borderRadius: 3, backgroundColor: LENGTH_COLORS[name], marginBottom: 2 }} />
                <Text style={{ fontSize: 24, color: LENGTH_COLORS[name], fontFamily: "Sora_700Bold" }}>{n}</Text>
                <Text style={{ fontSize: 11, fontWeight: "700", color: COLORS.textSecondary }}>{name}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
        {kind ? (
          <TouchableOpacity onPress={() => pickKind(kind)} hitSlop={8}>
            <Text style={{ fontSize: 12, color: COLORS.accent, fontWeight: "700" }}>Showing {kind} sessions only · Clear</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={{ backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md, gap: SPACING.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <TouchableOpacity onPress={() => turn(1)} disabled={!hasOlder} hitSlop={10} style={{ opacity: hasOlder ? 1 : 0.25 }} accessibilityLabel="Earlier months">
            <ChevronLeft size={20} color={COLORS.accent} />
          </TouchableOpacity>
          <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.textSecondary }}>
            {monthName(months[0], "short", true)} – {monthName(months[5], "short", true)}
          </Text>
          <TouchableOpacity onPress={() => turn(-1)} disabled={page === 0} hitSlop={10} style={{ opacity: page > 0 ? 1 : 0.25 }} accessibilityLabel="Later months">
            <ChevronRight size={20} color={COLORS.accent} />
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-end" }}>
          {months.map((k) => {
            const n = completedIn(k)
            const on = k === selected
            return (
              <TouchableOpacity key={k} onPress={() => setSelected(on && kind ? null : k)} accessibilityState={{ selected: on }} activeOpacity={0.7} style={{ flex: 1, alignItems: "center", gap: 4 }}
                accessibilityLabel={`${monthName(k, "long", true)}, ${n} completed`}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: on ? COLORS.text : COLORS.textMuted }}>{n}</Text>
                <View style={{ alignSelf: "stretch", height: Math.max(4, Math.round((n / max) * 90)), borderRadius: 6, overflow: "hidden", flexDirection: "column-reverse", backgroundColor: COLORS.border, opacity: !selected || on ? 1 : 0.75 }}>
                  {LENGTHS.map((name) => {
                    const part = past.filter((b) => b.date?.startsWith(k) && bucketOf(b) === "completed" && length(b.sessionType) === name).length
                    return part ? <View key={name} style={{ flex: part, backgroundColor: LENGTH_COLORS[name] }} /> : null
                  })}
                </View>
                <Text style={{ fontSize: 12, fontWeight: on ? "700" : "500", color: on ? COLORS.text : COLORS.textMuted }}>{monthName(k, "short")}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Text style={{ fontSize: 17, color: COLORS.text, fontFamily: "Sora_600SemiBold" }}>{selected ? monthName(selected, "long") : "All months"}</Text>
        <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
          {doneCount} completed{cancelledCount ? ` · ${cancelledCount} cancelled` : ""}
        </Text>
      </View>

      {rows.length === 0 ? <Text style={{ fontSize: 13, color: COLORS.textMuted }}>No past sessions {selected ? "in this month" : "of this length yet"}.</Text> : null}
      {sections.map((section) => (
        <View key={section.title} style={{ gap: SPACING.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {section.color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: section.color }} /> : null}
            <Text style={{ fontSize: 12, fontWeight: "700", color: COLORS.textSecondary }}>{section.title} ({section.items.length})</Text>
          </View>
          {section.items.map(historyRow)}
        </View>
      ))}
    </View>
  )
}

// ── Upcoming: one-line rows by day; actions live behind the tap ──

export function PortalAgenda<T extends Booking>({ bookings, onOpen }: { bookings: T[]; onOpen: (b: T) => void }) {
  const COLORS = useColors()
  const tUpcoming = useTourTarget("portal-upcoming", "portal-dashboard")
  // Days are the viewer's local days. Today is left out — it's in Today's schedule.
  const dayOf = (ms: number) => new Date(ms).toDateString()
  const tomorrow = new Date()
  tomorrow.setHours(24, 0, 0, 0)
  const later = bookings
    .filter((b) => bucketOf(b) !== "cancelled" && startMs(b) >= tomorrow.getTime())
    .sort((a, b) => startMs(a) - startMs(b))

  const groups = new Map<string, T[]>()
  for (const b of later) {
    const k = dayOf(startMs(b))
    groups.set(k, [...(groups.get(k) ?? []), b])
  }
  const dotColor = (b: T) => (bucketOf(b) === "pending" ? COLORS.amber : COLORS.primary)

  return (
    <View style={{ backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md, gap: SPACING.sm }}>
      <View ref={tUpcoming} collapsable={false}>
        <Text style={{ fontSize: 17, color: COLORS.text, fontFamily: "Sora_600SemiBold" }}>Upcoming</Text>
      </View>

      {later.length === 0 ? <Text style={{ fontSize: 13, color: COLORS.textMuted, paddingVertical: 6 }}>No sessions coming up.</Text> : null}
      {Array.from(groups.entries()).map(([k, items]) => (
        <View key={k}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, paddingTop: 6 }}>
            {new Date(k).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
          </Text>
          {items.map((b) => (
            <TouchableOpacity key={b.id} onPress={() => onOpen(b)} activeOpacity={0.7}
              accessibilityLabel={`${b.dancerName || "Member"}, ${formatTime(b.time, b.utcDatetime)}, ${length(b.sessionType) ?? ""}, ${BUCKET_LABELS[bucketOf(b)]}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
              <Text style={{ width: 94, fontSize: 12, color: COLORS.textSecondary }}>{formatTime(b.time, b.utcDatetime)}</Text>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: COLORS.text }} numberOfLines={1}>{b.dancerName || "Member"}</Text>
              {length(b.sessionType) ? (
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: COLORS.textSecondary }}>{length(b.sessionType)}</Text>
                </View>
              ) : null}
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor(b) }} />
              <ChevronRight size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
      ))}

      <View style={{ paddingTop: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary }} />
          <Text style={{ fontSize: 11, color: COLORS.textMuted, marginRight: 6 }}>Confirmed</Text>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.amber }} />
          <Text style={{ fontSize: 11, color: COLORS.textMuted }}>Pending</Text>
        </View>
      </View>
    </View>
  )
}
