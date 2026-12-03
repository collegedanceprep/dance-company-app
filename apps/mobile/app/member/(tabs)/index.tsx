import { PullRefreshBrand, pullTint } from "@/components/CdpLoader"
import { CdpLoader } from "@/components/CdpLoader"
import { useEffect, useState, useCallback, useRef } from "react"
import { API_BASE } from "@/lib/config"
import {
  View, Text, StyleSheet, ScrollView, RefreshControl,
  TouchableOpacity,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useRouter, useFocusEffect } from "expo-router"
import { Ticket, Package, ChevronRight, CalendarPlus } from "lucide-react-native"
import { authClient, useSession } from "@/lib/auth-client"
import { SPACING, RADIUS } from "@/constants/theme"
import { useColors } from "@/lib/theme-context"
import { BookingDetailModal, formatDate, formatTime, type Booking } from "@/components/BookingDetailModal"
import { length } from "@/components/PortalOverview"
import { fallbackUtcMs } from "@/lib/time-utils"


type MemberPlan = {
  id: string; userId: string; planName: string; sessions: number
  pricePaid: number; purchasedAt: string; expiresAt: string; status: string
}
type DashboardData = {
  profile: { name: string; creditsRemaining: number; isParentView?: boolean }
  plans: MemberPlan[]; upcoming: Booking[]; past: Booking[]; cancelled: Booking[]
}

function planDisplayStatus(plan: MemberPlan): string {
  if (plan.status === "Active" && plan.expiresAt && new Date(plan.expiresAt) < new Date()) return "Inactive"
  return plan.status
}

function CreditsCard({ plans, credits, onUse }: { plans: MemberPlan[]; credits: number; onUse: (planId?: string) => void }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const activePlans = plans.filter((p) => planDisplayStatus(p) === "Active")
  const historyPlans = plans.filter((p) => planDisplayStatus(p) !== "Active")
  const isEmpty = credits === 0 && plans.length === 0
  const [view, setView] = useState<"active" | "history">("active")
  // Switch to history only if there are no active plans and history exists
  useEffect(() => {
    if (activePlans.length === 0 && historyPlans.length > 0) setView("history")
    else setView("active")
  }, [activePlans.length, historyPlans.length])
  const shownPlans = view === "active" ? activePlans : historyPlans

  return (
    <View style={[styles.card, { gap: SPACING.sm }]}>
      <View style={styles.cardHeaderRow}>
        <Text style={styles.sectionTitle}>Session credits</Text>
        <View style={styles.toggle}>
            <TouchableOpacity style={[styles.toggleBtn, view === "active" && styles.toggleBtnActive]} onPress={() => setView("active")} activeOpacity={0.7}>
              <Text style={[styles.toggleText, view === "active" && styles.toggleTextActive]}>Active</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.toggleBtn, view === "history" && styles.toggleBtnActive]} onPress={() => setView("history")} activeOpacity={0.7}>
              <Text style={[styles.toggleText, view === "history" && styles.toggleTextActive]}>History</Text>
            </TouchableOpacity>
        </View>
      </View>
      {isEmpty && view === "active" ? (
        <Text style={styles.emptyText}>Purchase a package to start booking.</Text>
      ) : shownPlans.length === 0 && !(view === "active" && credits > 0) ? (
        <Text style={styles.emptyText}>{view === "active" ? "No active credits." : "No past credits yet."}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={CREDIT_TILE_W + SPACING.sm} snapToAlignment="start" style={styles.creditScroll} contentContainerStyle={styles.creditRow}>
          {shownPlans.length === 0 ? (
            <CreditTile name="Session credits" count={credits} status="Active" single={false} onPress={() => onUse()} />
          ) : shownPlans.map((plan) => {
            const status = planDisplayStatus(plan)
            const isActive = status === "Active"
            const count = !isActive ? null : plan.sessions === 1 ? 1 : Math.max(0, credits)
            const expiry = plan.expiresAt ? new Date(plan.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null
            return <CreditTile key={plan.id} name={plan.planName} count={count} status={status} expiry={expiry} single={plan.sessions === 1} onPress={isActive ? () => onUse(plan.id) : undefined} />
          })}
        </ScrollView>
      )}
    </View>
  )
}

const CREDIT_TILE_W = 140

// Singles are colored by session length; packs get their own color. Mid tones read in light and dark mode.
const SINGLE_COLORS: Record<string, string> = { "30": "#0891b2", "45": "#8b5cf6", "60": "#ec4899", "90": "#ea580c" }
const PACK_COLOR = "#059669"

function CreditTile({ name, count, status, expiry, single, onPress }: { name: string; count: number | null; status: string; expiry?: string | null; single: boolean; onPress?: () => void }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const tint = single ? SINGLE_COLORS[name.match(/30|45|60|90/)?.[0] ?? "60"] : PACK_COLOR
  const Icon = single ? Ticket : Package
  return (
    <TouchableOpacity style={[styles.creditTile, { borderColor: tint, backgroundColor: `${tint}1f` }]} onPress={onPress} disabled={!onPress} activeOpacity={0.7}
      accessibilityRole={onPress ? "button" : undefined} accessibilityHint={onPress ? "Books a session with this credit" : undefined}>
      <View style={styles.creditTop}>
        <Icon size={20} color={tint} />
        {status !== "Active" && <Text style={styles.creditStatus}>{status}</Text>}
      </View>
      <Text style={[styles.creditName, { color: tint }]} numberOfLines={2}>{name}</Text>
      {count !== null && <Text style={styles.creditCount}>{count} {count === 1 ? "credit" : "credits"} left</Text>}
      {expiry ? <Text style={styles.creditExpiry}>Expires {expiry}</Text> : null}
    </TouchableOpacity>
  )
}


function fmtSessionType(s: string | null | undefined): string {
  if (!s) return ""
  const map: Record<string, string> = { "private-60": "60 min", "private-45": "45 min", "private-30": "30 min", "pack-hour": "60 min" }
  return map[s] ?? s
}

function BookingCard({ booking, dimmed, onPress }: { booking: Booking; dimmed?: boolean; onPress?: () => void }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const s = booking.status.toLowerCase()
  const sc = s === "confirmed" ? { bg: COLORS.primaryLight, text: COLORS.primary }
    : s === "declined" ? { bg: COLORS.amberLight, text: COLORS.amber }
    : s.startsWith("cancelled") ? { bg: COLORS.redLight, text: COLORS.red }
    : { bg: COLORS.grayLight, text: COLORS.textMuted }
  const content = (
    <View style={[styles.bookingCard, dimmed && { opacity: 0.65 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.bookingCoach}>{booking.prepMasterName || "PrepMaster"}</Text>
        <Text style={styles.bookingDate}>{formatDate(booking.date)}{booking.time ? ` · ${formatTime(booking.time, booking.utcDatetime)}` : ""}</Text>
        {booking.sessionType ? <Text style={styles.bookingType}>{fmtSessionType(booking.sessionType)}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
          <Text style={[styles.statusText, { color: sc.text }]}>{booking.status}</Text>
        </View>
        {onPress && <ChevronRight size={14} color={COLORS.textMuted} />}
      </View>
    </View>
  )
  if (onPress) {
    return <TouchableOpacity onPress={onPress} activeOpacity={0.7}>{content}</TouchableOpacity>
  }
  return content
}

/** Same layout as the PrepMaster dashboard's Upcoming card: one line per session, grouped by day. */
function UpcomingCard({ bookings, onOpen }: { bookings: Booking[]; onOpen: (b: Booking) => void }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const startMs = (b: Booking) => (b.utcDatetime ? new Date(b.utcDatetime).getTime() : b.date ? fallbackUtcMs(b.date, b.time || "12:00 AM") : 0)
  // Days are the viewer's local days.
  const groups = new Map<string, Booking[]>()
  for (const b of [...bookings].sort((x, y) => startMs(x) - startMs(y))) {
    const k = new Date(startMs(b)).toDateString()
    groups.set(k, [...(groups.get(k) ?? []), b])
  }
  const dotColor = (b: Booking) => {
    const s = b.status.toLowerCase()
    return s === "confirmed" ? COLORS.primary : s === "pending" ? COLORS.amber : COLORS.textMuted
  }

  return (
    <View style={[styles.card, { gap: SPACING.sm }]}>
      <Text style={styles.sectionTitle}>Upcoming</Text>
      {bookings.length === 0 ? <Text style={styles.upEmpty}>No sessions coming up. Book a PrepMaster to get started.</Text> : null}
      {Array.from(groups.entries()).map(([k, items]) => (
        <View key={k}>
          <Text style={styles.upDay}>{new Date(k).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</Text>
          {items.map((b) => {
            const time = b.time ? formatTime(b.time, b.utcDatetime) : ""
            const mins = length(b.sessionType ?? undefined) ?? fmtSessionType(b.sessionType)
            return (
              <TouchableOpacity key={b.id} style={styles.upRow} onPress={() => onOpen(b)} activeOpacity={0.7}
                accessibilityLabel={`${b.prepMasterName || "PrepMaster"}, ${time}, ${mins}, ${b.status}`}>
                <Text style={styles.upTime}>{time}</Text>
                <Text style={styles.upName} numberOfLines={1}>{b.prepMasterName || "PrepMaster"}</Text>
                {mins ? <View style={styles.upPill}><Text style={styles.upPillText}>{mins}</Text></View> : null}
                <View style={[styles.statusDot, { backgroundColor: dotColor(b) }]} />
                <ChevronRight size={16} color={COLORS.textMuted} />
              </TouchableOpacity>
            )
          })}
        </View>
      ))}
      <View style={styles.upLegend}>
        <View style={[styles.statusDot, { backgroundColor: COLORS.primary }]} />
        <Text style={[styles.upLegendText, { marginRight: 6 }]}>Confirmed</Text>
        <View style={[styles.statusDot, { backgroundColor: COLORS.amber }]} />
        <Text style={styles.upLegendText}>Pending</Text>
      </View>
    </View>
  )
}

export default function MemberHomeScreen() {
  const { data: session } = useSession()
  const router = useRouter()
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null)
  const [cancelledExpanded, setCancelledExpanded] = useState(false)
  const firstName = (data?.profile.name ?? session?.user?.name)?.split(" ")[0] ?? "Dancer"
  const isParentView = data?.profile.isParentView ?? false

  const load = useCallback(async (retrying = false) => {
    try {
      const { data: result, error: err } = await authClient.$fetch(`${API_BASE}/api/member/dashboard`)
      if (err || !result) {
        // Right after switching views (e.g. admin → member preview via
        // router.replace), the auth cookie can lag a beat behind this
        // screen's mount, producing a transient 401 even though the user
        // really is signed in. Retry once after a short delay before
        // surfacing an error.
        if ((err as any)?.status === 401 && !retrying) {
          await new Promise((r) => setTimeout(r, 400))
          return load(true)
        }
        throw new Error((err as any)?.statusText ?? "Failed to load")
      }
      setData(result as DashboardData); setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong.") }
  }, [])

  const initialLoad = useRef(true)
  useEffect(() => { load().finally(() => setLoading(false)) }, [load])
  // Refresh credits/bookings whenever screen comes back into focus
  useFocusEffect(useCallback(() => {
    if (initialLoad.current) { initialLoad.current = false; return }
    load()
  }, [load]))
  const onRefresh = useCallback(async () => { setRefreshing(true); await load(); setRefreshing(false) }, [load])

  function handleCancelled(id: string) {
    setData((prev) => {
      if (!prev) return prev
      const cancel = (b: Booking) => b.id === id ? { ...b, status: "Cancelled" } : b
      return {
        ...prev,
        upcoming: prev.upcoming.filter((b) => b.id !== id),
        cancelled: [{ ...prev.upcoming.find((b) => b.id === id)!, status: "Cancelled" }, ...prev.cancelled].filter(Boolean),
      }
    })
  }

  function handleRescheduled(id: string, date: string, time: string) {
    setData((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        upcoming: prev.upcoming.map((b) => b.id === id ? { ...b, date, time, status: "Pending" } : b),
      }
    })
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}><CdpLoader /></View>
      </SafeAreaView>
    )
  }

  const plans = data?.plans ?? []
  const credits = data?.profile.creditsRemaining ?? 0
  const upcoming = data?.upcoming ?? []
  const past = data?.past ?? []
  const cancelled = data?.cancelled ?? []

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <PullRefreshBrand refreshing={refreshing} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={pullTint(COLORS.primary)} colors={[COLORS.primary]} />}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.bookBtn} onPress={() => router.push("/member/book" as any)} activeOpacity={0.8} accessibilityLabel="Book a session">
            <CalendarPlus size={15} color="#fff" />
            <Text style={styles.bookBtnText}>Book</Text>
          </TouchableOpacity>
          <View style={{ gap: 4 }}>
              <Text style={styles.greeting}>{isParentView ? `Welcome to ${firstName}'s account!` : `Welcome, ${firstName}!`}</Text>
              <Text style={styles.greetingSub}>{isParentView ? `Here's ${firstName}'s training overview.` : "Here's your training overview."}</Text>
          </View>
        </View>
        {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}
        <CreditsCard plans={plans} credits={credits} onUse={(planId) => router.push((planId ? `/member/book?planId=${encodeURIComponent(planId)}` : "/member/book") as any)} />
        <UpcomingCard bookings={upcoming} onOpen={setSelectedBooking} />
        {past.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionRow}>
              <Text style={[styles.sectionTitle, { color: COLORS.textMuted }]}>Past sessions</Text>
              <TouchableOpacity onPress={() => router.push("/member/bookings" as any)} style={styles.seeAll}>
                <Text style={styles.seeAllText}>See all</Text>
                <ChevronRight size={14} color={COLORS.accent} />
              </TouchableOpacity>
            </View>
            {past.slice(0, 3).map((b) => <BookingCard key={b.id} booking={b} dimmed />)}
          </View>
        )}
        {cancelled.length > 0 && (
          <View style={styles.section}>
            <TouchableOpacity style={styles.sectionRow} onPress={() => setCancelledExpanded((v) => !v)} activeOpacity={0.7}>
              <Text style={[styles.sectionTitle, { color: COLORS.textMuted }]}>Cancelled sessions ({cancelled.length})</Text>
              <ChevronRight size={16} color={COLORS.textMuted} style={{ transform: [{ rotate: cancelledExpanded ? "90deg" : "0deg" }] }} />
            </TouchableOpacity>
            {cancelledExpanded && cancelled.map((b) => <BookingCard key={b.id} booking={b} dimmed />)}
          </View>
        )}
      </ScrollView>
      <BookingDetailModal
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onCancelled={handleCancelled}
        onRescheduled={handleRescheduled}
        onRefresh={load}
      />
    </SafeAreaView>
  )
}

function makeStyles(COLORS: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.background },
    center: { flex: 1, justifyContent: "center", alignItems: "center" },
    scroll: { padding: SPACING.md, gap: SPACING.md, paddingBottom: SPACING.xl },
    header: { gap: SPACING.sm },
    bookBtn: { alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.full },
    bookBtnText: { fontSize: 13, fontWeight: "700", color: "#fff" },
    creditScroll: { marginHorizontal: -SPACING.md },
    creditRow: { paddingHorizontal: SPACING.md, gap: SPACING.sm },
    creditTile: { width: 140, gap: 4, borderRadius: RADIUS.sm, borderWidth: 1, padding: 12 },
    creditTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    creditCount: { fontSize: 13, fontWeight: "600", color: COLORS.text },
    creditExpiry: { fontSize: 11, color: COLORS.textMuted },
    creditStatus: { fontSize: 11, fontWeight: "700", color: COLORS.textMuted },
    creditName: { fontSize: 18, fontFamily: "Sora_700Bold" },
    greeting: { fontSize: 26, color: COLORS.text, fontFamily: "Sora_700Bold" },
    greetingSub: { fontSize: 14, color: COLORS.textMuted },
    errorBox: { backgroundColor: COLORS.redLight, borderRadius: RADIUS.sm, padding: SPACING.sm },
    errorText: { fontSize: 13, color: COLORS.red },
    card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md, gap: SPACING.sm },
    cardHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    toggle: { flexDirection: "row", backgroundColor: COLORS.grayLight, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, padding: 3 },
    toggleBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: RADIUS.sm - 2 },
    toggleBtnActive: { backgroundColor: COLORS.background, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
    toggleText: { fontSize: 13, fontWeight: "600", color: COLORS.textMuted },
    toggleTextActive: { color: COLORS.text },
    emptyText: { fontSize: 14, color: COLORS.textMuted },
    section: { gap: SPACING.sm },
    sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    sectionTitle: { fontSize: 17, fontWeight: "700", color: COLORS.text, fontFamily: "Sora_600SemiBold" },
    seeAll: { flexDirection: "row", alignItems: "center", gap: 2 },
    seeAllText: { fontSize: 13, color: COLORS.plum, fontWeight: "600" },
    emptyCard: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.xl, alignItems: "center", gap: SPACING.sm },
    emptyTitle: { fontSize: 15, fontWeight: "600", color: COLORS.text },
    emptySub: { fontSize: 13, color: COLORS.textMuted, textAlign: "center" },
    bookingCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md },
    bookingCoach: { fontSize: 14, fontWeight: "600", color: COLORS.text },
    bookingDate: { fontSize: 12, color: COLORS.textMuted },
    bookingType: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
    statusText: { fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    upEmpty: { fontSize: 13, color: COLORS.textMuted, paddingVertical: 6 },
    upDay: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, paddingTop: 6 },
    upRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
    upTime: { width: 94, fontSize: 12, color: COLORS.textSecondary },
    upName: { flex: 1, fontSize: 15, fontWeight: "600", color: COLORS.text },
    upPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border },
    upPillText: { fontSize: 11, fontWeight: "700", color: COLORS.textSecondary },
    upLegend: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4 },
    upLegendText: { fontSize: 11, color: COLORS.textMuted },
  })
}
