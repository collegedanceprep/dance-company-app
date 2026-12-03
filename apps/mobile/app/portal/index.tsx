import { PullRefreshBrand, pullTint } from "@/components/CdpLoader"
import { CdpLoader } from "@/components/CdpLoader"
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react"
import { API_BASE } from "@/lib/config"
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, Modal,
  TouchableOpacity, ActivityIndicator, TextInput, Alert, KeyboardAvoidingView, Platform,
  Dimensions, AppState,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import {
  CalendarDays, Clock, Phone, StickyNote,
  Check, X, Pencil, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
} from "lucide-react-native"
import { useTourTarget, useTourScroller, useTourTabs } from "@/lib/tour"
import { PortalSummary, PortalHistory, PortalAgenda, length as sessionLength } from "@/components/PortalOverview"
import { useLocalSearchParams } from "expo-router"
import { authClient, useSession } from "@/lib/auth-client"
import { formatTime } from "@/components/BookingDetailModal"
import { publishMonthStats, publishPrepMasterSessions } from "@/lib/session-widget"
import { getTimezoneAbbr } from "@/lib/time-utils"
import { SPACING, RADIUS } from "@/constants/theme"
import { useColors, useTheme } from "@/lib/theme-context"
import SegmentedControl from "@expo/ui/community/segmented-control"

const TABS = ["list", "calendar", "history"] as const

const SCREEN_WIDTH = Dimensions.get("window").width
const HOUR_HEIGHT = 56
const START_HOUR = 6
const END_HOUR = 23
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => i + START_HOUR)
const TIME_LABEL_WIDTH = 52
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"]

type PrepMasterBooking = {
  id: string; date: string; time: string; utcDatetime: string | null; status: string; notes: string; prepMasterNotes: string; declineReason: string; cancellationReason: string
  dancerName: string; dancerEmail: string; dancerPhone: string; userId: string; sessionType?: string; isReschedulePending?: boolean
}

type DashData = {
  prepMaster: { id: string; name: string; email: string }
  upcoming: PrepMasterBooking[]; completed: PrepMasterBooking[]; cancelled: PrepMasterBooking[]
}

type CalEvent = { id: string; title: string; start: string | null; end: string | null; allDay: boolean; location: string | null }
type CalFilter = "day" | "month"

function formatDate(date: string) {
  if (!date) return "Date TBD"
  const d = new Date(`${date}T00:00:00`)
  if (Number.isNaN(d.getTime())) return date
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
}

function toIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function parseTime(iso: string): { hour: number; minute: number } {
  const d = new Date(iso)
  return { hour: d.getHours(), minute: d.getMinutes() }
}

function formatHour(h: number) {
  if (h === 0) return "12 AM"
  if (h === 12) return "12 PM"
  return h < 12 ? `${h} AM` : `${h - 12} PM`
}

function formatEventTime(iso: string | null): string {
  if (!iso || iso.length === 10) return "All day"
  const { hour, minute } = parseTime(iso)
  const period = hour >= 12 ? "PM" : "AM"
  const h = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour
  return `${h}:${String(minute).padStart(2, "0")} ${period} ${getTimezoneAbbr()}`.trim()
}

// ─── Hourly Timeline ────────────────────────────────────────────────────────

function HourlyView({
  dateIso,
  calEvents,
  bookings,
  onBookingPress,
}: {
  dateIso: string
  calEvents: CalEvent[]
  bookings: PrepMasterBooking[]
  onBookingPress: (b: PrepMasterBooking) => void
}) {
  const COLORS = useColors()
  const scrollRef = useRef<ScrollView>(null)
  const now = new Date()
  const todayIso = toIso(now)
  const isToday = dateIso === todayIso
  const totalHeight = HOURS.length * HOUR_HEIGHT

  useEffect(() => {
    const targetHour = isToday ? now.getHours() - 1 : 8
    const offset = Math.max(0, (targetHour - START_HOUR) * HOUR_HEIGHT - HOUR_HEIGHT)
    setTimeout(() => scrollRef.current?.scrollTo({ y: offset, animated: false }), 100)
  }, [dateIso])

  type EventBlock = { key: string; top: number; height: number; title: string; subtitle: string | null; isCDP: boolean; booking?: PrepMasterBooking; color: string }

  const blocks: EventBlock[] = useMemo(() => {
    const result: EventBlock[] = []
    for (const b of bookings) {
      if (!b.time) continue
      const [hStr, mStr] = b.time.replace(/(AM|PM)/i, "").trim().split(":")
      let hour = parseInt(hStr, 10); const minute = parseInt(mStr ?? "0", 10)
      if (b.time.toUpperCase().includes("PM") && hour !== 12) hour += 12
      if (b.time.toUpperCase().includes("AM") && hour === 12) hour = 0
      // Place the block at the viewer's local time, matching its label
      const local = b.utcDatetime ? parseTime(b.utcDatetime) : { hour, minute }
      const top = (local.hour - START_HOUR + local.minute / 60) * HOUR_HEIGHT
      // Drawn to the session's real length; sessionType ends in the minutes ("private-45")
      const mins = parseInt(sessionLength(b.sessionType) ?? "60", 10)
      result.push({ key: `b-${b.id}`, top, height: (mins / 60) * HOUR_HEIGHT, title: `Session w/ ${b.dancerName || "Member"}`, subtitle: null, isCDP: true, booking: b, color: COLORS.plum })
    }
    for (const e of calEvents) {
      if (!e.start || e.allDay) continue
      const { hour, minute } = parseTime(e.start)
      const top = (hour - START_HOUR + minute / 60) * HOUR_HEIGHT
      let height = HOUR_HEIGHT
      if (e.end) {
        const end = parseTime(e.end)
        height = Math.max(30, (end.hour - hour + (end.minute - minute) / 60) * HOUR_HEIGHT)
      }
      result.push({ key: `e-${e.id}`, top, height, title: e.title, subtitle: e.location, isCDP: false, color: COLORS.textMuted })
    }
    return result
  }, [bookings, calEvents, COLORS])

  const currentTimeTop = isToday ? (now.getHours() - START_HOUR + now.getMinutes() / 60) * HOUR_HEIGHT : null

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" ref={scrollRef} showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: SPACING.md, paddingBottom: 80 }}>
        <View style={{ flexDirection: "row" }}>
          <View style={{ width: TIME_LABEL_WIDTH }}>
            {HOURS.map((h) => (
              <View key={h} style={{ height: HOUR_HEIGHT, justifyContent: "flex-start", paddingTop: 2 }}>
                <Text style={{ fontSize: 11, color: COLORS.textMuted, textAlign: "right", paddingRight: 8 }}>{formatHour(h)}</Text>
              </View>
            ))}
          </View>
          <View style={{ flex: 1, position: "relative", height: totalHeight }}>
            {HOURS.map((h, i) => (
              <View key={h} style={{ position: "absolute", top: i * HOUR_HEIGHT, left: 0, right: 0, height: 1, backgroundColor: COLORS.border }} />
            ))}
            {currentTimeTop !== null && currentTimeTop >= 0 && currentTimeTop <= totalHeight && (
              <View style={{ position: "absolute", top: currentTimeTop, left: 0, right: 0, flexDirection: "row", alignItems: "center", zIndex: 10 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary, marginLeft: -4 }} />
                <View style={{ flex: 1, height: 1.5, backgroundColor: COLORS.primary }} />
              </View>
            )}
            {blocks.map((block) => {
              const inner = (
                <View style={{
                  position: "absolute", top: block.top + 1, left: 2, right: 2,
                  height: block.height - 2, borderRadius: 5,
                  backgroundColor: block.isCDP ? COLORS.primaryLight : `${COLORS.textMuted}22`,
                  borderLeftWidth: 3, borderLeftColor: block.color,
                  padding: 4, overflow: "hidden",
                }}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: block.isCDP ? COLORS.primary : COLORS.text }} numberOfLines={1}>
                    {/* too short for a second line: keep the length beside the name */}
                    {block.height <= 36 && block.booking ? [block.title, sessionLength(block.booking.sessionType)].filter(Boolean).join(" · ") : block.title}
                  </Text>
                  {block.height > 36 && block.subtitle ? <Text style={{ fontSize: 10, color: COLORS.textMuted, marginTop: 1 }} numberOfLines={1}>{block.subtitle}</Text> : null}
                  {block.height > 36 ? <Text style={{ fontSize: 10, color: block.isCDP ? COLORS.primary : COLORS.textMuted, marginTop: 1 }}>
                    {block.isCDP && block.booking ? [formatTime(block.booking.time, block.booking.utcDatetime), sessionLength(block.booking.sessionType)].filter(Boolean).join(" · ") : formatEventTime(calEvents.find(e => `e-${e.id}` === block.key)?.start ?? null)}
                  </Text> : null}
                </View>
              )
              if (block.booking) {
                return <TouchableOpacity key={block.key} onPress={() => onBookingPress(block.booking!)} activeOpacity={0.8}>{inner}</TouchableOpacity>
              }
              return <View key={block.key}>{inner}</View>
            })}
          </View>
        </View>
      </View>
    </ScrollView>
  )
}

// ─── Calendar View ───────────────────────────────────────────────────────────

function CalendarView({
  events,
  bookings,
  refreshing,
  onRefresh,
  onBookingPress,
}: {
  events: CalEvent[]
  bookings: PrepMasterBooking[]
  refreshing: boolean
  onRefresh: () => void
  onBookingPress: (b: PrepMasterBooking) => void
}) {
  const COLORS = useColors()
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }, [])
  const todayIso = toIso(today)
  const tCalendar = useTourTarget("portal-calendar")
  const { isDark } = useTheme()
  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [viewMonth, setViewMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [filter, setFilter] = useState<CalFilter>("month")

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalEvent[]> = {}
    for (const e of events) {
      if (!e.start) continue
      const iso = e.start.length === 10 ? e.start : toIso(new Date(e.start))
      if (!map[iso]) map[iso] = []
      map[iso].push(e)
    }
    return map
  }, [events])

  const bookingsByDate = useMemo(() => {
    const map: Record<string, PrepMasterBooking[]> = {}
    for (const b of bookings) {
      if (!b.date) continue
      if (!map[b.date]) map[b.date] = []
      map[b.date].push(b)
    }
    return map
  }, [bookings])

  function hasActivity(iso: string) {
    return (eventsByDate[iso]?.length ?? 0) > 0 || (bookingsByDate[iso]?.length ?? 0) > 0
  }

  const monthCells = useMemo(() => {
    const year = viewMonth.getFullYear(); const month = viewMonth.getMonth()
    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7
    return Array.from({ length: totalCells }, (_, i) => new Date(year, month, i - firstDay + 1))
  }, [viewMonth])

  const weekDates = useMemo(() => {
    const d = new Date(`${selectedDate}T00:00:00`)
    const sun = new Date(d); sun.setDate(d.getDate() - d.getDay())
    return Array.from({ length: 7 }, (_, i) => { const x = new Date(sun); x.setDate(sun.getDate() + i); return x })
  }, [selectedDate])

  function prevPeriod() {
    if (filter === "month") setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
    else { const d = new Date(`${selectedDate}T00:00:00`); d.setDate(d.getDate() - 1); setSelectedDate(toIso(d)) }
  }
  function nextPeriod() {
    if (filter === "month") setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
    else { const d = new Date(`${selectedDate}T00:00:00`); d.setDate(d.getDate() + 1); setSelectedDate(toIso(d)) }
  }

  function setFilterMode(f: CalFilter) {
    setSelectedDate(todayIso)
    setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1))
    setFilter(f)
  }

  const navLabel = useMemo(() => {
    if (filter === "month") return `${MONTH_NAMES[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`
    const d = new Date(`${selectedDate}T00:00:00`)
    return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
  }, [filter, viewMonth, selectedDate])

  const selectedEvents = eventsByDate[selectedDate] ?? []
  const selectedBookings = bookingsByDate[selectedDate] ?? []

  function WeekStrip() {
    return (
      <View style={{ flexDirection: "row", paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm }}>
        {weekDates.map((d) => {
          const iso = toIso(d)
          const isSelected = iso === selectedDate
          const isToday = iso === todayIso
          const activity = hasActivity(iso)
          return (
            <TouchableOpacity key={iso} style={{ flex: 1, alignItems: "center", gap: 4 }} onPress={() => setSelectedDate(iso)} activeOpacity={0.7}>
              <Text style={{ fontSize: 11, fontWeight: "600", color: isToday ? COLORS.primary : COLORS.textMuted }}>
                {["S","M","T","W","T","F","S"][d.getDay()]}
              </Text>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: isSelected ? COLORS.primary : "transparent" }}>
                <Text style={{ fontSize: 15, fontWeight: isToday || isSelected ? "700" : "400", color: isSelected ? "#fff" : isToday ? COLORS.primary : COLORS.text }}>
                  {d.getDate()}
                </Text>
              </View>
              {activity && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isSelected ? COLORS.primary : COLORS.textMuted }} />}
            </TouchableOpacity>
          )
        })}
      </View>
    )
  }

  function SelectedDayEvents() {
    const dateLabel = new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
    const hasAny = selectedEvents.length > 0 || selectedBookings.length > 0
    return (
      <View style={{ paddingHorizontal: SPACING.md, paddingTop: SPACING.md, gap: SPACING.sm }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: selectedDate === todayIso ? COLORS.primary : COLORS.textMuted, textTransform: "uppercase", letterSpacing: 0.5 }}>
          {dateLabel}
        </Text>
        {!hasAny && <Text style={{ fontSize: 13, color: COLORS.textMuted, paddingVertical: 4 }}>No sessions</Text>}
        {selectedBookings.map((b) => {
          const s = b.status.toLowerCase()
          const sc = s === "confirmed" ? { bg: COLORS.primaryLight, text: COLORS.primary }
            : s === "declined" ? { bg: COLORS.amberLight, text: COLORS.amber }
            : s.startsWith("cancelled") ? { bg: COLORS.redLight, text: COLORS.red }
            : { bg: COLORS.grayLight, text: COLORS.textMuted }
          return (
            <TouchableOpacity key={b.id} onPress={() => onBookingPress(b)} activeOpacity={0.8}>
              <View style={{ backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, borderLeftWidth: 4, borderLeftColor: COLORS.primary, padding: SPACING.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text, flex: 1, marginRight: SPACING.sm }}>{b.dancerName || "Member"}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: sc.bg }}>
                      <Text style={{ fontSize: 11, fontWeight: "600", textTransform: "capitalize", color: sc.text }}>{b.status}</Text>
                    </View>
                    <ChevronRight size={14} color={COLORS.accent} />
                  </View>
                </View>
                <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>{[formatTime(b.time, b.utcDatetime), sessionLength(b.sessionType)].filter(Boolean).join(" · ")}</Text>
              </View>
            </TouchableOpacity>
          )
        })}
        {selectedEvents.map((e) => (
          <View key={e.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, borderLeftWidth: 4, borderLeftColor: COLORS.textMuted, padding: SPACING.md }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text }}>{e.title}</Text>
              <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 2 }}>{formatEventTime(e.start)}{e.end && !e.allDay ? ` – ${formatEventTime(e.end)}` : ""}</Text>
              {e.location ? <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>{e.location}</Text> : null}
            </View>
          </View>
        ))}
      </View>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      {/* Filter tabs */}
      <View ref={tCalendar} collapsable={false}>
        <SegmentedControl
          values={["Day", "Month"]}
          selectedIndex={filter === "day" ? 0 : 1}
          appearance={isDark ? "dark" : "light"}
          onChange={(e) => setFilterMode(e.nativeEvent.selectedSegmentIndex === 0 ? "day" : "month")}
          style={{ width: 180, alignSelf: "center", marginBottom: SPACING.sm }}
        />
      </View>

      {/* Nav header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: SPACING.md, marginBottom: SPACING.sm }}>
        <TouchableOpacity onPress={prevPeriod} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} activeOpacity={0.7}>
          <ChevronLeft size={20} color={COLORS.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { setSelectedDate(todayIso); setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1)) }} activeOpacity={0.7}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: COLORS.text }}>{navLabel}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={nextPeriod} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} activeOpacity={0.7}>
          <ChevronRight size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {filter === "day" && <WeekStrip />}

      {filter === "month" && (
        <>
        <PullRefreshBrand refreshing={refreshing} />
        <ScrollView contentInsetAdjustmentBehavior="automatic" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={pullTint(COLORS.primary)} colors={[COLORS.primary]} />}>
          <View style={{ flexDirection: "row", paddingHorizontal: SPACING.md, marginBottom: 4 }}>
            {DAY_LABELS.map((d, i) => (
              <Text key={i} style={{ flex: 1, textAlign: "center", fontSize: 11, fontWeight: "700", color: COLORS.textMuted }}>{d}</Text>
            ))}
          </View>
          <View style={{ marginHorizontal: SPACING.md, borderRadius: RADIUS.md, overflow: "hidden", borderWidth: 1, borderColor: COLORS.border, marginBottom: SPACING.sm }}>
            {Array.from({ length: monthCells.length / 7 }, (_, row) => (
              <View key={row} style={{ flexDirection: "row", borderBottomWidth: row < monthCells.length / 7 - 1 ? 1 : 0, borderColor: COLORS.border }}>
                {monthCells.slice(row * 7, row * 7 + 7).map((d, col) => {
                  const iso = toIso(d)
                  const inMonth = d.getMonth() === viewMonth.getMonth()
                  const isToday = iso === todayIso
                  const isSelected = iso === selectedDate
                  const hasCDP = (bookingsByDate[iso]?.length ?? 0) > 0
                  const hasCal = (eventsByDate[iso]?.length ?? 0) > 0
                  return (
                    <TouchableOpacity
                      key={iso}
                      style={{ flex: 1, aspectRatio: 1, alignItems: "center", justifyContent: "center", backgroundColor: isSelected ? COLORS.primary : "transparent", borderRightWidth: col < 6 ? 1 : 0, borderColor: COLORS.border }}
                      onPress={() => setSelectedDate(iso)}
                      activeOpacity={0.7}
                    >
                      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: isSelected ? COLORS.primary : isToday ? COLORS.primaryLight : "transparent" }}>
                        <Text style={{ fontSize: 14, fontWeight: isToday || isSelected ? "700" : "400", color: isSelected ? "#fff" : !inMonth ? COLORS.textMuted + "66" : isToday ? COLORS.primary : COLORS.text }}>
                          {d.getDate()}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", gap: 2, height: 5, marginTop: 1 }}>
                        {hasCDP && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isSelected ? "rgba(255,255,255,0.9)" : COLORS.primary }} />}
                        {hasCal && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isSelected ? "rgba(255,255,255,0.6)" : COLORS.textMuted }} />}
                      </View>
                    </TouchableOpacity>
                  )
                })}
              </View>
            ))}
          </View>
          <SelectedDayEvents />
          <View style={{ height: 80 }} />
        </ScrollView>
        </>
      )}

      {filter === "day" && (
        <HourlyView dateIso={selectedDate} calEvents={selectedEvents} bookings={selectedBookings} onBookingPress={onBookingPress} />
      )}
    </View>
  )
}

// ─── Booking Card (List view) ────────────────────────────────────────────────

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  if (digits.length === 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
  if (digits.length === 11 && digits[0] === "1") return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`
  return raw
}

// ── Simple scroll-wheel style picker ─────────────────────────────────────────
const TIME_SLOTS = [
  "7:00 AM","7:30 AM","8:00 AM","8:30 AM","9:00 AM","9:30 AM",
  "10:00 AM","10:30 AM","11:00 AM","11:30 AM","12:00 PM","12:30 PM",
  "1:00 PM","1:30 PM","2:00 PM","2:30 PM","3:00 PM","3:30 PM",
  "4:00 PM","4:30 PM","5:00 PM","5:30 PM","6:00 PM","6:30 PM",
  "7:00 PM","7:30 PM","8:00 PM","8:30 PM","9:00 PM","9:30 PM",
  "10:00 PM","10:30 PM","11:00 PM",
]

function buildDateOptions(): { label: string; value: string }[] {
  const opts: { label: string; value: string }[] = []
  const today = new Date()
  for (let i = 0; i < 90; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() + i)
    // Use local year/month/day to avoid UTC offset shifting the date
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    const value = `${y}-${m}-${day}`
    const label = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
    opts.push({ label, value })
  }
  return opts
}

function PickerModal({ visible, title, options, selected, onSelect, onClose }: {
  visible: boolean; title: string; options: { label: string; value: string }[];
  selected: string; onSelect: (v: string) => void; onClose: () => void
}) {
  const COLORS = useColors()
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: COLORS.background }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
          <Text style={{ fontSize: 17, fontWeight: "700", color: COLORS.text }}>{title}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={8}><X size={22} color={COLORS.text} /></TouchableOpacity>
        </View>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 40 }}>
          {options.map((opt) => (
            <TouchableOpacity
              key={opt.value}
              onPress={() => { onSelect(opt.value); onClose() }}
              style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: opt.value === selected ? COLORS.primaryLight : COLORS.background }}
              activeOpacity={0.7}
            >
              <Text style={{ fontSize: 16, color: opt.value === selected ? COLORS.primary : COLORS.text, fontWeight: opt.value === selected ? "700" : "400" }}>{opt.label}</Text>
              {opt.value === selected && <Check size={16} color={COLORS.accent} />}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </Modal>
  )
}

function BookingCard({ booking, defaultExpanded, onUpdate }: {
  booking: PrepMasterBooking; defaultExpanded?: boolean; onUpdate: (id: string, patch: Partial<PrepMasterBooking>) => void
}) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const [status, setStatus] = useState(booking.status)
  const [localDate, setLocalDate] = useState(booking.date)
  const [localTime, setLocalTime] = useState(booking.time)
  const [localUtcDatetime, setLocalUtcDatetime] = useState(booking.utcDatetime)
  const [localPrepMasterNotes, setLocalPrepMasterNotes] = useState(booking.prepMasterNotes)
  const [editDate, setEditDate] = useState(booking.date)
  const [editTime, setEditTime] = useState(booking.time)
  const [editPrepMasterNotes, setEditPrepMasterNotes] = useState(booking.prepMasterNotes)
  const [mode, setMode] = useState<"idle" | "edit" | "decline-reason" | "decline-reschedule" | "cancel-reason">("idle")
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [showTimePicker, setShowTimePicker] = useState(false)
  const dateOptions = useMemo(() => buildDateOptions(), [])
  const [declineReason, setDeclineReason] = useState("")
  const [cancelReason, setCancelReason] = useState("")
  const [saving, setSaving] = useState(false)
  const [expanded, setExpanded] = useState(defaultExpanded || booking.status.toLowerCase() === "pending")

  // Sync local state when the server data changes (e.g. member submits a reschedule)
  const prevStatusRef = useRef(booking.status)
  useEffect(() => {
    if (booking.status !== prevStatusRef.current) {
      prevStatusRef.current = booking.status
      setStatus(booking.status)
      setLocalDate(booking.date)
      setLocalTime(booking.time)
      setLocalUtcDatetime(booking.utcDatetime)
      if (booking.status.toLowerCase() === "pending") setExpanded(true)
    }
  }, [booking.status, booking.date, booking.time, booking.utcDatetime])
  const [availableSlots, setAvailableSlots] = useState<string[]>(TIME_SLOTS)
  const [slotsLoading, setSlotsLoading] = useState(false)

  // Fetch available slots whenever the edit panel is open and the date changes
  useEffect(() => {
    if (mode !== "edit" || !editDate) return
    let cancelled = false
    setSlotsLoading(true)
    authClient.$fetch(`${API_BASE}/api/portal/available-slots?date=${editDate}&bookingId=${booking.id}`)
      .then(({ data }) => {
        if (!cancelled) {
          const slots = (data as { slots?: string[] })?.slots
          setAvailableSlots(slots && slots.length > 0 ? slots : TIME_SLOTS)
        }
      })
      .catch(() => { if (!cancelled) setAvailableSlots(TIME_SLOTS) })
      .finally(() => { if (!cancelled) setSlotsLoading(false) })
    return () => { cancelled = true }
  }, [mode, editDate])

  const isPending = status.toLowerCase() === "pending"
  const isConfirmed = status.toLowerCase() === "confirmed"
  const isCancelled = status.toLowerCase().startsWith("cancelled") || status.toLowerCase() === "declined"

  // "Completed" label for confirmed sessions that are in the past
  const isPastConfirmed = isConfirmed && (() => {
    if (!localDate) return false
    const sessionDate = new Date(`${localDate}T23:59:59`)
    return sessionDate < new Date()
  })()
  const displayStatus = isPastConfirmed ? "Completed" : status

  const s = status.toLowerCase()
  const sc = isPastConfirmed ? { bg: COLORS.grayLight, text: COLORS.textMuted }
    : s === "confirmed" ? { bg: COLORS.primaryLight, text: COLORS.primary }
    : s === "declined" ? { bg: COLORS.amberLight, text: COLORS.amber }
    : s.startsWith("cancelled") ? { bg: COLORS.redLight, text: COLORS.red }
    : s === "pending" ? { bg: COLORS.amberLight, text: COLORS.amber }
    : { bg: COLORS.grayLight, text: COLORS.textMuted }

  async function callAction(action: "confirm" | "decline" | "cancel" | "edit", reason?: string, rescheduleAction?: "revert" | "cancel") {
    setSaving(true)
    try {
      const body: Record<string, unknown> = action === "edit"
        ? { date: editDate, time: editTime, prepMasterNotes: editPrepMasterNotes }
        : action === "decline"
        ? { action, declineReason: reason, ...(rescheduleAction ? { rescheduleAction } : {}) }
        : action === "cancel"
        ? { action: "cancel", cancellationReason: reason }
        : { action }
      const { data, error } = await authClient.$fetch(`${API_BASE}/api/portal/bookings/${booking.id}`,
        { method: "PATCH", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } })
      if (error) throw new Error((error as any)?.message ?? "Failed")
      const res = data as { ok: boolean; error?: string; creditRefunded?: boolean; rescheduleReverted?: boolean; origDate?: string; origTime?: string; origUtc?: string | null }
      if (!res.ok) throw new Error(res.error ?? "Failed")
      if (action === "confirm") { setStatus("Confirmed"); onUpdate(booking.id, { status: "Confirmed" }) }
      if (action === "decline") {
        if (res.rescheduleReverted) {
          // PM denied a reschedule request — revert card to original date/time
          const d = res.origDate ?? localDate
          const t = res.origTime ?? localTime
          const u = res.origUtc ?? null
          setStatus("Confirmed")
          setLocalDate(d)
          setLocalTime(t)
          setLocalUtcDatetime(u)
          onUpdate(booking.id, { status: "Confirmed", isReschedulePending: false, date: d, time: t, utcDatetime: u ?? undefined })
          Alert.alert("Reschedule denied", "The reschedule request was denied. The session remains at its original time.")
        } else {
          setStatus("Declined"); onUpdate(booking.id, { status: "Declined" })
        }
        setMode("idle")
      }
      if (action === "cancel") {
        setStatus("Cancelled"); onUpdate(booking.id, { status: "Cancelled" }); setMode("idle")
        Alert.alert("Session cancelled", res.creditRefunded ? "The member's credit has been refunded." : "The session has been cancelled.")
      }
      if (action === "edit") {
        const newUtc = (res as any).utcDatetime ?? null
        setLocalDate(editDate); setLocalTime(editTime); setLocalUtcDatetime(newUtc); setLocalPrepMasterNotes(editPrepMasterNotes)
        onUpdate(booking.id, { date: editDate, time: editTime, utcDatetime: newUtc ?? undefined, prepMasterNotes: editPrepMasterNotes })
        setMode("idle")
      }
    } catch (e) { Alert.alert("Error", e instanceof Error ? e.message : "Something went wrong.") }
    finally { setSaving(false) }
  }

  return (
    <View style={[styles.card, isPending && styles.cardPending]}>
      <TouchableOpacity style={styles.cardHeader} onPress={() => setExpanded((v) => !v)} activeOpacity={0.7}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.cardDateRow}>
            <CalendarDays size={14} color={COLORS.accent} />
            <Text style={styles.cardDate}>{formatDate(localDate)}</Text>
            {localTime ? <><Clock size={13} color={COLORS.textMuted} /><Text style={styles.cardTime}>{formatTime(localTime, localUtcDatetime)}</Text></> : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
            <Text style={styles.cardDancer}>{booking.dancerName || "Dancer"}</Text>
            {booking.sessionType ? <View style={[styles.badge, { backgroundColor: COLORS.grayLight }]}><Text style={[styles.badgeText, { color: COLORS.textMuted }]}>{booking.sessionType}</Text></View> : null}
          </View>
          {isPending && booking.isReschedulePending && (
            <Text style={{ fontSize: 11, color: COLORS.amber, fontWeight: "600", marginTop: 1 }}>Reschedule requested · awaiting approval</Text>
          )}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm }}>
          <View style={[styles.badge, { backgroundColor: sc.bg }]}><Text style={[styles.badgeText, { color: sc.text }]}>{displayStatus}</Text></View>
          {expanded ? <ChevronUp size={16} color={COLORS.textMuted} /> : <ChevronDown size={16} color={COLORS.textMuted} />}
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.cardBody}>
          {booking.dancerPhone ? (
            <View style={styles.infoRow}><Phone size={13} color={COLORS.textMuted} /><Text style={styles.infoText}>{formatPhone(booking.dancerPhone)}</Text></View>
          ) : null}
          {booking.notes ? <View style={styles.infoRow}><StickyNote size={13} color={COLORS.textMuted} /><Text style={[styles.infoText, { fontStyle: "italic" }]}><Text style={{ fontWeight: "600" }}>Member: </Text>{booking.notes}</Text></View> : null}
          {localPrepMasterNotes && mode === "idle" ? <View style={styles.infoRow}><StickyNote size={13} color={COLORS.accent} /><Text style={styles.infoText}><Text style={{ fontWeight: "600", color: COLORS.plum }}>Your notes: </Text>{localPrepMasterNotes}</Text></View> : null}
          {booking.declineReason && mode === "idle" ? <View style={styles.infoRow}><StickyNote size={13} color={COLORS.amber} /><Text style={styles.infoText}><Text style={{ fontWeight: "600", color: COLORS.amber }}>Decline reason: </Text>{booking.declineReason}</Text></View> : null}
          {booking.cancellationReason && mode === "idle" ? <View style={styles.infoRow}><StickyNote size={13} color={COLORS.red} /><Text style={styles.infoText}><Text style={{ fontWeight: "600", color: COLORS.red }}>Cancellation reason: </Text>{booking.cancellationReason}</Text></View> : null}

          {mode === "idle" && !isCancelled && (
            <View style={styles.actionRow}>
              {isPending && (
                <>
                  <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPrimary, saving && { opacity: 0.5 }]} onPress={() => callAction("confirm")} disabled={saving} activeOpacity={0.8}>
                    {saving ? <ActivityIndicator size="small" color="#fff" /> : <><Check size={14} color="#fff" /><Text style={styles.actionBtnPrimaryText}>Confirm</Text></>}
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDanger, saving && { opacity: 0.5 }]}
                    onPress={() => { setDeclineReason(""); setMode(booking.isReschedulePending ? "decline-reschedule" : "decline-reason") }}
                    disabled={saving} activeOpacity={0.8}>
                    <X size={14} color={COLORS.red} /><Text style={styles.actionBtnDangerText}>Decline</Text>
                  </TouchableOpacity>
                </>
              )}
              {isConfirmed && !isPastConfirmed && (
                <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDanger, saving && { opacity: 0.5 }]}
                  onPress={() => { setCancelReason(""); setMode("cancel-reason") }}
                  disabled={saving} activeOpacity={0.8}>
                  <X size={14} color={COLORS.red} /><Text style={styles.actionBtnDangerText}>Cancel session</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[styles.actionBtn, styles.actionBtnGhost]} onPress={() => setMode("edit")} activeOpacity={0.8}>
                <Pencil size={14} color={COLORS.textMuted} /><Text style={styles.actionBtnGhostText}>Edit</Text>
              </TouchableOpacity>
            </View>
          )}

          {mode === "decline-reschedule" && (
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <View style={styles.editPanel}>
                <Text style={styles.editPanelTitle}>Decline reschedule request</Text>
                <Text style={{ fontSize: 13, color: COLORS.textMuted, marginBottom: 8 }}>Provide a reason, then choose what to do with the original booking.</Text>
                <TextInput
                  style={[styles.editInput, { minHeight: 56, textAlignVertical: "top" }]}
                  value={declineReason}
                  onChangeText={setDeclineReason}
                  placeholder="e.g. Already booked at that time…"
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  autoFocus
                />
                <View style={[styles.actionRow, { flexDirection: "column", gap: 8 }]}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { borderWidth: 1, borderColor: COLORS.plum, backgroundColor: COLORS.primaryLight, opacity: saving ? 0.5 : 1, flex: undefined, width: "100%" }]}
                    onPress={() => {
                      if (!declineReason.trim()) { Alert.alert("Required", "Please enter a reason."); return }
                      callAction("decline", declineReason.trim(), "revert")
                    }}
                    disabled={saving} activeOpacity={0.8}>
                    {saving ? <ActivityIndicator size="small" color={COLORS.primary} /> : <Text style={{ color: COLORS.plum, fontWeight: "700", fontSize: 14 }}>Keep original booking</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.actionBtnDanger, { opacity: saving ? 0.5 : 1, flex: undefined, width: "100%" }]}
                    onPress={() => {
                      if (!declineReason.trim()) { Alert.alert("Required", "Please enter a reason."); return }
                      callAction("decline", declineReason.trim(), "cancel")
                    }}
                    disabled={saving} activeOpacity={0.8}>
                    {saving ? <ActivityIndicator size="small" color={COLORS.red} /> : <Text style={styles.actionBtnDangerText}>Cancel booking entirely</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.actionBtnGhost]} onPress={() => setMode("idle")} activeOpacity={0.8}>
                    <Text style={styles.actionBtnGhostText}>Go back</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          )}

          {mode === "decline-reason" && (
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <View style={styles.editPanel}>
                <Text style={styles.editPanelTitle}>Reason for declining</Text>
                <TextInput
                  style={[styles.editInput, { minHeight: 72, textAlignVertical: "top" }]}
                  value={declineReason}
                  onChangeText={setDeclineReason}
                  placeholder="e.g. Scheduling conflict, unavailable that day…"
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  autoFocus
                />
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.actionBtnDanger, saving && { opacity: 0.5 }]}
                    onPress={() => {
                      if (!declineReason.trim()) { Alert.alert("Required", "Please enter a reason for declining."); return }
                      callAction("decline", declineReason.trim())
                    }}
                    disabled={saving} activeOpacity={0.8}>
                    {saving ? <ActivityIndicator size="small" color={COLORS.red} /> : <><X size={14} color={COLORS.red} /><Text style={styles.actionBtnDangerText}>Confirm decline</Text></>}
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.actionBtnGhost]} onPress={() => setMode("idle")} activeOpacity={0.8}>
                    <Text style={styles.actionBtnGhostText}>Go back</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          )}

          {mode === "cancel-reason" && (
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <View style={styles.editPanel}>
                <Text style={[styles.editPanelTitle, { color: COLORS.red }]}>Cancel this session?</Text>
                <Text style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 8 }}>If the session is within 24 hours, the member's credit will be refunded since you are cancelling.</Text>
                <TextInput
                  style={[styles.editInput, { minHeight: 72, textAlignVertical: "top" }]}
                  value={cancelReason}
                  onChangeText={setCancelReason}
                  placeholder="e.g. Unavailable due to illness, please rebook…"
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  autoFocus
                />
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.actionBtnDanger, saving && { opacity: 0.5 }]}
                    onPress={() => {
                      if (!cancelReason.trim()) { Alert.alert("Required", "Please enter a reason for cancelling."); return }
                      callAction("cancel", cancelReason.trim())
                    }}
                    disabled={saving} activeOpacity={0.8}>
                    {saving ? <ActivityIndicator size="small" color={COLORS.red} /> : <><X size={14} color={COLORS.red} /><Text style={styles.actionBtnDangerText}>Confirm cancellation</Text></>}
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.actionBtnGhost]} onPress={() => setMode("idle")} activeOpacity={0.8}>
                    <Text style={styles.actionBtnGhostText}>Keep session</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          )}

          {mode === "edit" && (
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <View style={styles.editPanel}>
                <Text style={styles.editPanelTitle}>Edit booking</Text>
                <View style={styles.editRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.editLabel}>Date</Text>
                    <TouchableOpacity style={styles.editInput} onPress={() => setShowDatePicker(true)} activeOpacity={0.7}>
                      <Text style={{ color: editDate ? COLORS.text : COLORS.textMuted, fontSize: 14 }}>
                        {editDate ? dateOptions.find((o) => o.value === editDate)?.label ?? editDate : "Select date"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.editLabel}>Time</Text>
                    <TouchableOpacity style={styles.editInput} onPress={() => { if (!slotsLoading) setShowTimePicker(true) }} activeOpacity={0.7}>
                      {slotsLoading
                        ? <ActivityIndicator size="small" color={COLORS.textMuted} />
                        : <Text style={{ color: editTime ? COLORS.text : COLORS.textMuted, fontSize: 14 }}>{editTime || "Select time"}</Text>}
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.editLabel}>Your notes</Text>
                <TextInput style={[styles.editInput, { minHeight: 64, textAlignVertical: "top" }]} value={editPrepMasterNotes} onChangeText={setEditPrepMasterNotes} placeholder="Notes visible to the member…" placeholderTextColor={COLORS.textMuted} multiline />
                <View style={styles.actionRow}>
                  <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPrimary, saving && { opacity: 0.5 }]} onPress={() => callAction("edit")} disabled={saving} activeOpacity={0.8}>
                    {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.actionBtnPrimaryText}>Save changes</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.actionBtnGhost]} onPress={() => { setEditDate(localDate); setEditTime(localTime); setEditPrepMasterNotes(localPrepMasterNotes); setMode("idle") }} activeOpacity={0.8}>
                    <Text style={styles.actionBtnGhostText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <PickerModal
                visible={showDatePicker}
                title="Select Date"
                options={dateOptions}
                selected={editDate}
                onSelect={(d) => { setEditDate(d); setEditTime(""); setShowDatePicker(false) }}
                onClose={() => setShowDatePicker(false)}
              />
              <PickerModal
                visible={showTimePicker}
                title="Select Time"
                options={availableSlots.map((t) => ({ label: t, value: t }))}
                selected={editTime}
                onSelect={(t) => { setEditTime(t); setShowTimePicker(false) }}
                onClose={() => setShowTimePicker(false)}
              />
            </KeyboardAvoidingView>
          )}
        </View>
      )}
    </View>
  )
}

// ─── Main Dashboard ──────────────────────────────────────────────────────────

export default function PortalDashboard() {
  const { openBookingId } = useLocalSearchParams<{ openBookingId?: string }>()
  const { data: session } = useSession()
  const COLORS = useColors()
  const [tab, setTab] = useState<"list" | "calendar" | "history">("list")
  const { isDark } = useTheme()
  const tTabs = useTourTarget("portal-tabs", "portal-dashboard")
  const dashboardScroll = useRef<ScrollView>(null)
  useTourScroller("portal-dashboard", dashboardScroll)
  useTourTabs(useCallback((t: string) => setTab(t as typeof TABS[number]), []))
  const [data, setData] = useState<DashData | null>(null)
  const firstName = data?.prepMaster?.name?.split(" ")[0] ?? session?.user?.name?.split(" ")[0] ?? "there"
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [calEvents, setCalEvents] = useState<CalEvent[]>([])
  const [calConnected, setCalConnected] = useState(false)
  const [selectedBooking, setSelectedBooking] = useState<PrepMasterBooking | null>(null)

  // Tracks optimistic status patches so stale server re-fetches can't downgrade them.
  // Patches are cleared only once the server data catches up to the optimistic status —
  // never on a timer — so any polling interval length is safe.
  const optimisticRef = useRef<Map<string, Partial<PrepMasterBooking>>>(new Map())

  const load = useCallback(async (retrying = false): Promise<void> => {
    try {
      const [dashRes, calRes] = await Promise.all([
        authClient.$fetch(`${API_BASE}/api/portal/dashboard`),
        // From the start of today, so earlier events still show in today's schedule
        authClient.$fetch(`${API_BASE}/api/portal/calendar-events?timeMin=${encodeURIComponent(new Date(new Date().setHours(0, 0, 0, 0)).toISOString())}`),
      ])
      if (dashRes.error || !dashRes.data) {
        // See apps/mobile/app/member/index.tsx for the full explanation —
        // the auth cookie can lag a beat behind this screen's mount right
        // after switching views, producing a transient 401. Retry once.
        if ((dashRes.error as any)?.status === 401 && !retrying) {
          await new Promise((r) => setTimeout(r, 400))
          return load(true)
        }
        throw new Error((dashRes.error as any)?.statusText ?? "Failed to load")
      }
      const raw = dashRes.data as DashData
      const patches = optimisticRef.current

      if (patches.size > 0) {
        // Apply optimistic patches on top of server data.
        // If the server has caught up (status matches), clear the patch so it doesn't linger.
        // If the server is still stale, keep our patch so it wins.
        const applyToList = (list: PrepMasterBooking[], removeTerminal = false) =>
          list
            .filter((b) => {
              if (!removeTerminal) return true
              const optStatus = patches.get(b.id)?.status?.toLowerCase()
              // Remove from upcoming if we already optimistically marked it as terminal
              return optStatus !== "declined" && optStatus !== "cancelled"
            })
            .map((b) => {
              const p = patches.get(b.id)
              if (!p) return b
              const serverStatus = b.status.toLowerCase()
              const optStatus = p.status?.toLowerCase()
              if (!optStatus || serverStatus === optStatus) {
                patches.delete(b.id) // server caught up — drop the patch
                return b
              }
              return { ...b, ...p } // server is stale — apply our optimistic version
            })
        setData({
          ...raw,
          upcoming: applyToList(raw.upcoming, true),
          completed: applyToList(raw.completed),
          cancelled: applyToList(raw.cancelled),
        })
      } else {
        setData(raw)
      }
      setError(null)
      if (!calRes.error && calRes.data) {
        const cal = calRes.data as { connected: boolean; events: CalEvent[] }
        setCalConnected(cal.connected)
        setCalEvents(cal.events ?? [])
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong.") }
  }, [])

  useEffect(() => { load().finally(() => setLoading(false)) }, [load])

  // Keep the home screen widget in step with what this screen shows, including replies just made
  useEffect(() => {
    if (!data) return
    publishPrepMasterSessions(data.upcoming ?? [])
    publishMonthStats([...(data.upcoming ?? []), ...(data.completed ?? []), ...(data.cancelled ?? [])], "prepMaster")
  }, [data])

  // When arriving from an inbox notification, force a fresh load then open the booking.
  // The portal tab can be already-mounted with stale data, so we must re-fetch first.
  const openBookingIdRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!openBookingId || openBookingId === openBookingIdRef.current) return
    openBookingIdRef.current = openBookingId
    // Re-fetch so we always open the latest version of the booking
    load().then(() => {
      setData((latest) => {
        if (!latest) return latest
        const all = [...(latest.upcoming ?? []), ...(latest.completed ?? []), ...(latest.cancelled ?? [])]
        const target = all.find((b) => b.id === openBookingId)
        if (target) setSelectedBooking(target)
        return latest
      })
    })
  }, [openBookingId, load])

  const onRefresh = useCallback(async () => { setRefreshing(true); await load(); setRefreshing(false) }, [load])

  // Re-fetch when app comes back to foreground (fixes stale data + calendar reconnect)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") load()
    })
    return () => sub.remove()
  }, [load])

  // Poll every 30 seconds so new reschedule requests appear without a manual reload
  useEffect(() => {
    const interval = setInterval(load, 10_000)
    return () => clearInterval(interval)
  }, [load])

  function handleUpdate(id: string, patch: Partial<PrepMasterBooking>) {
    // Register optimistic patch so load() can't overwrite it with stale server data
    const existing = optimisticRef.current.get(id) ?? {}
    optimisticRef.current.set(id, { ...existing, ...patch })

    setData((prev) => {
      if (!prev) return prev
      const newStatus = patch.status?.toLowerCase()
      const isTerminal = newStatus === "declined" || newStatus === "cancelled"
      const patchList = (list: PrepMasterBooking[]) => list.map((b) => b.id === id ? { ...b, ...patch } : b)
      // Remove terminal items from upcoming so they don't remain tappable while load() is in flight
      const upcoming = isTerminal
        ? prev.upcoming.filter((b) => b.id !== id)
        : patchList(prev.upcoming)
      return { ...prev, upcoming, completed: patchList(prev.completed), cancelled: patchList(prev.cancelled) }
    })
    setSelectedBooking((prev) => prev?.id === id ? { ...prev, ...patch } : prev)
  }

  const styles = makeStyles(COLORS)

  if (loading) {
    return <SafeAreaView style={styles.safe} edges={["top"]}><View style={styles.center}><CdpLoader /></View></SafeAreaView>
  }

  const upcomingBookings = data?.upcoming ?? []
  const allBookings = [...upcomingBookings, ...(data?.completed ?? []), ...(data?.cancelled ?? [])]

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Booking action sheet */}
      <Modal visible={!!selectedBooking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSelectedBooking(null)}>
        <View style={{ flex: 1, backgroundColor: COLORS.background }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
            <Text style={{ fontSize: 17, fontWeight: "700", color: COLORS.text }}>Session</Text>
            <TouchableOpacity onPress={() => setSelectedBooking(null)} hitSlop={8} accessibilityLabel="Close"><X size={22} color={COLORS.text} /></TouchableOpacity>
          </View>
          <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: SPACING.md }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            {selectedBooking && (
              <BookingCard key={selectedBooking.id} booking={selectedBooking} defaultExpanded onUpdate={(id, patch) => {
              handleUpdate(id, patch)
              // Close the sheet and re-fetch on any terminal action so the list reflects the new state
              if (patch.status === "Confirmed" || patch.status === "Declined" || patch.status === "Cancelled") {
                setSelectedBooking(null)
                load()
              }
            }} />
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingHorizontal: SPACING.md, paddingTop: SPACING.md, paddingBottom: SPACING.sm }}>
        <View>
          <Text style={styles.pageTitle}>Welcome, {firstName}!</Text>
          <Text style={styles.pageSub}>Manage your upcoming sessions.</Text>
        </View>
      </View>

      {/* Overview / Calendar / History — native control, Liquid Glass on iOS 26 */}
      <View ref={tTabs} collapsable={false}>
        <SegmentedControl
          values={["Overview", "Calendar", "History"]}
          selectedIndex={TABS.indexOf(tab)}
          appearance={isDark ? "dark" : "light"}
          onChange={(e) => { const next = TABS[e.nativeEvent.selectedSegmentIndex]; setTab(next); if (next === "calendar") load() }}
          style={{ marginHorizontal: SPACING.md, marginBottom: SPACING.sm }}
        />
      </View>

      {error ? (
        <View style={[styles.errorBox, { margin: SPACING.md }]}><Text style={styles.errorText}>{error}</Text></View>
      ) : tab === "calendar" ? (
        calConnected
          ? <CalendarView events={calEvents} bookings={upcomingBookings} refreshing={refreshing} onRefresh={onRefresh} onBookingPress={setSelectedBooking} />
          : (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: SPACING.xl, gap: SPACING.md }}>
              <CalendarDays size={48} color={COLORS.textMuted} />
              <Text style={{ fontSize: 16, fontWeight: "700", color: COLORS.text, textAlign: "center" }}>Connect Google Calendar</Text>
              <Text style={{ fontSize: 13, color: COLORS.textMuted, textAlign: "center", lineHeight: 20 }}>
                Sign in with Google to automatically connect your calendar.
              </Text>
            </View>
          )
      ) : (
        <>
        <PullRefreshBrand refreshing={refreshing} />
        <ScrollView contentInsetAdjustmentBehavior="automatic"
          ref={dashboardScroll}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={pullTint(COLORS.primary)} colors={[COLORS.primary]} />}
        >
          {tab === "history" ? <PortalHistory bookings={allBookings} onOpen={setSelectedBooking} /> : <>
          <PortalSummary
            bookings={allBookings}
            events={calEvents}
            onOpen={setSelectedBooking}
            renderCard={(b) => <BookingCard booking={b} onUpdate={handleUpdate} />}
          />
          <PortalAgenda bookings={allBookings} onOpen={setSelectedBooking} />
          </>}
        </ScrollView>
        </>
      )}
    </SafeAreaView>
  )
}

function makeStyles(COLORS: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.background },
    center: { flex: 1, justifyContent: "center", alignItems: "center" },
    scroll: { padding: SPACING.md, gap: SPACING.lg, paddingBottom: SPACING.xl },
    pageTitle: { fontSize: 24, color: COLORS.text, fontFamily: "Sora_700Bold" },
    pageSub: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
    errorBox: { backgroundColor: COLORS.redLight, borderRadius: RADIUS.sm, padding: SPACING.sm },
    errorText: { fontSize: 13, color: COLORS.red },
    section: { gap: SPACING.sm },
    sectionTitle: { fontSize: 17, fontWeight: "700", color: COLORS.text, fontFamily: "Sora_600SemiBold" },
    emptyCard: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.lg, alignItems: "center" },
    emptyText: { fontSize: 14, color: COLORS.textMuted },
    card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, overflow: "hidden" },
    cardPending: { borderColor: COLORS.plum, backgroundColor: COLORS.primaryLight },
    cardHeader: { flexDirection: "row", alignItems: "center", padding: SPACING.md, gap: SPACING.sm },
    cardDateRow: { flexDirection: "row", alignItems: "center", gap: 5 },
    cardDate: { fontSize: 13, fontWeight: "600", color: COLORS.text },
    cardTime: { fontSize: 12, color: COLORS.textMuted },
    cardDancer: { fontSize: 15, fontWeight: "700", color: COLORS.text },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
    badgeText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
    cardBody: { borderTopWidth: 1, borderTopColor: COLORS.border, padding: SPACING.md, gap: SPACING.sm },
    infoRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
    infoText: { fontSize: 13, color: COLORS.textMuted, flex: 1 },
    actionRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm, marginTop: 4 },
    actionBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full },
    actionBtnPrimary: { backgroundColor: COLORS.primary },
    actionBtnPrimaryText: { fontSize: 13, fontWeight: "700", color: "#fff" },
    actionBtnDanger: { borderWidth: 1, borderColor: COLORS.red, backgroundColor: COLORS.redLight },
    actionBtnDangerText: { fontSize: 13, fontWeight: "700", color: COLORS.red },
    actionBtnGhost: { borderWidth: 1, borderColor: COLORS.border },
    actionBtnGhostText: { fontSize: 13, fontWeight: "600", color: COLORS.textMuted },
    editPanel: { gap: SPACING.sm, paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.border },
    editPanelTitle: { fontSize: 13, fontWeight: "700", color: COLORS.text },
    editRow: { flexDirection: "row", gap: SPACING.sm },
    editLabel: { fontSize: 11, fontWeight: "600", color: COLORS.textMuted, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 4 },
    editInput: { backgroundColor: COLORS.background, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACING.sm, paddingVertical: 8, fontSize: 14, color: COLORS.text },
  })
}
