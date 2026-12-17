import { PullRefreshBrand, pullTint } from "@/components/CdpLoader"
import { CdpLoader } from "@/components/CdpLoader"
import { useState, useCallback, useMemo } from "react"
import { API_BASE } from "@/lib/config"
import { AuthImage } from "@/components/AuthImage"
import { PhotoViewer } from "@/components/PhotoViewer"
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  Modal, ScrollView, RefreshControl, Alert, Keyboard, useWindowDimensions,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Search, ChevronDown, ChevronUp, Plus, X, Ticket, Package, Trash2, Check, ArrowLeft, Clock, UserPlus, Users } from "lucide-react-native"
import { PACK_COLOR, SINGLE_COLORS } from "@/components/CreditTile"
import { SPACING, RADIUS, initials } from "@/constants/theme"
import { useColors } from "@/lib/theme-context"
import { useAdmin } from "@/lib/admin-context"
import { authClient } from "@/lib/auth-client"
import { formatTime } from "@/components/BookingDetailModal"
import { fallbackUtcMs } from "@/lib/time-utils"
import type { AdminMember, AdminBooking, MemberPlan, DancePackage } from "@/lib/admin-types"

const API = "https://app.collegedanceprep.com"


function lastNameKey(name: string): string {
  const parts = name.trim().split(/\s+/)
  return (parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? "").toLowerCase()
}

function planDisplayStatus(plan: MemberPlan): string {
  if (plan.status === "Active" && plan.expiresAt && new Date(plan.expiresAt) < new Date()) return "Inactive"
  return plan.status
}

type MemberStatus = "Active" | "Idle" | "Lead"

// Active: has credits to use. Idle: out of credits but has booked before. Lead: hasn't booked anything.
function memberStatusLabel(member: AdminMember, credits: number, memberBookings: AdminBooking[]): MemberStatus {
  const single = Object.values(member.singleCredits ?? {}).reduce((s, v) => s + (v ?? 0), 0)
  if (credits > 0 || single > 0) return "Active"
  return memberBookings.length > 0 ? "Idle" : "Lead"
}

function memberStatusInfo(label: MemberStatus, COLORS: ReturnType<typeof useColors>) {
  if (label === "Active") return { label, bg: COLORS.greenLight, fg: COLORS.green }
  if (label === "Lead") return { label, bg: "#dbeafe", fg: "#1d4ed8" }
  return { label, bg: COLORS.amberLight, fg: COLORS.amber }
}

const FILTERS: { value: MemberStatus | ""; label: string; hint: string }[] = [
  { value: "", label: "All members", hint: "Everyone" },
  { value: "Active", label: "Active", hint: "Has credits" },
  { value: "Idle", label: "Idle", hint: "Out of credits, has booked before" },
  { value: "Lead", label: "Leads", hint: "Hasn't booked anything yet" },
]

function FilterIcon({ value }: { value: MemberStatus | "" }) {
  const COLORS = useColors()
  const info = value ? memberStatusInfo(value, COLORS) : { bg: COLORS.primaryLight, fg: COLORS.plum }
  const Icon = value === "Active" ? Check : value === "Idle" ? Clock : value === "Lead" ? UserPlus : Users
  return <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: info.bg, alignItems: "center", justifyContent: "center" }}><Icon size={15} color={info.fg} /></View>
}

export default function AdminMembersScreen() {
  const { data, loading, refresh } = useAdmin()
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const { width } = useWindowDimensions()
  const tileWidth = Math.floor((width - SPACING.md * 2 - SPACING.sm) / 2)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<MemberStatus | "">("")
  const [filterOpen, setFilterOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [localMembers, setLocalMembers] = useState<AdminMember[] | null>(null)
  const [localPlans, setLocalPlans] = useState<MemberPlan[] | null>(null)
  const [localCredits, setLocalCredits] = useState<Record<string, number>>({})
  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await refresh()
    setLocalMembers(null); setLocalPlans(null); setLocalCredits({})
    setRefreshing(false)
  }, [refresh])

  // Bookings looked up by account and by email, built once rather than searched per member
  const bookingIndex = useMemo(() => {
    const byUser = new Map<string, AdminBooking[]>()
    const byEmail = new Map<string, AdminBooking[]>()
    const push = (map: Map<string, AdminBooking[]>, key: string, b: AdminBooking) => {
      if (!key) return
      const list = map.get(key)
      if (list) list.push(b)
      else map.set(key, [b])
    }
    for (const b of data?.bookings ?? []) {
      push(byUser, b.userId, b)
      push(byEmail, (b.clientEmail ?? "").toLowerCase(), b)
    }
    return { byUser, byEmail }
  }, [data?.bookings])

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}><CdpLoader /></View>
      </SafeAreaView>
    )
  }

  const members = localMembers ?? data?.members ?? []
  const plans = localPlans ?? data?.plans ?? []
  const packages = data?.packages ?? []

  function memberBookings(m: AdminMember) {
    const mine = (m.userId && bookingIndex.byUser.get(m.userId)) || []
    const byEmail = (m.email && bookingIndex.byEmail.get(m.email.toLowerCase())) || []
    return Array.from(new Set([...mine, ...byEmail]))
  }
  function memberPlans(m: AdminMember) { return plans.filter((p) => p.userId === m.userId) }
  function creditsFor(m: AdminMember) { return localCredits[m.id] ?? m.creditsRemaining }

  const rows = members.map((m) => ({ member: m, status: memberStatusLabel(m, creditsFor(m), memberBookings(m)) }))
  const q = query.trim().toLowerCase()
  const visible = rows
    .filter((r) => (!filter || r.status === filter) && (!q || r.member.name.toLowerCase().includes(q) || r.member.email.toLowerCase().includes(q)))
    .sort((a, b) => lastNameKey(a.member.name || a.member.email).localeCompare(lastNameKey(b.member.name || b.member.email)))
  const countFor = (value: MemberStatus | "") => (value ? rows.filter((r) => r.status === value).length : rows.length)
  const current = FILTERS.find((f) => f.value === filter)!

  const selected = rows.find((r) => r.member.id === selectedId)
  if (selected) {
    const m = selected.member
    const credits = creditsFor(m)
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.detailBody}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSelectedId(null)} activeOpacity={0.7}>
            <ArrowLeft size={16} color={COLORS.accent} /><Text style={styles.backText}>All members</Text>
          </TouchableOpacity>
          <MemberCard
            key={m.id}
            member={m} credits={credits} plans={memberPlans(m)} bookings={memberBookings(m)} packages={packages}
            statusInfo={memberStatusInfo(selected.status, COLORS)}
            onCreditsChange={(id, val) => setLocalCredits((prev) => ({ ...prev, [id]: val }))}
            onPlanAdded={(plan, creditsAdded) => { setLocalPlans((prev) => [plan, ...(prev ?? plans)]); setLocalCredits((prev) => ({ ...prev, [m.id]: credits + creditsAdded })) }}
            onPlanRemoved={(planId, deducted) => { setLocalPlans((prev) => (prev ?? plans).filter((p) => p.id !== planId)); setLocalCredits((prev) => ({ ...prev, [m.id]: Math.max(0, credits - deducted) })) }}
          />
        </ScrollView>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.toolbar}>
        <View style={[styles.searchRow, { flex: 1 }]}>
          <Search size={16} color={COLORS.textMuted} style={{ marginRight: 6 }} />
          <TextInput
            style={styles.searchInput} placeholder="Search members…" placeholderTextColor={COLORS.textMuted}
            value={query} onChangeText={setQuery} autoCorrect={false} clearButtonMode="while-editing"
          />
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddForm(true)} activeOpacity={0.7}>
          <Plus size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.filterSelect, filterOpen && { borderColor: COLORS.plum }]}
        onPress={() => { Keyboard.dismiss(); setFilterOpen((v) => !v) }}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Filter members: ${current.label}`}
        accessibilityState={{ expanded: filterOpen }}
      >
        <FilterIcon value={filter} />
        <Text style={styles.filterSelectText}>{current.label}</Text>
        <Text style={styles.filterCount}>{countFor(filter)}</Text>
        {filterOpen ? <ChevronUp size={18} color={COLORS.textMuted} /> : <ChevronDown size={18} color={COLORS.textMuted} />}
      </TouchableOpacity>
      {filterOpen && (
        <View style={styles.dropdown}>
          {FILTERS.map((f) => (
            <TouchableOpacity key={f.label} style={[styles.dropdownRow, f.value === filter && { backgroundColor: COLORS.primaryLight }]} onPress={() => { setFilter(f.value); setFilterOpen(false) }} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ selected: f.value === filter }}>
              <FilterIcon value={f.value} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{f.label}</Text>
                <Text style={styles.email}>{f.hint}</Text>
              </View>
              <Text style={styles.filterCount}>{countFor(f.value)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <PullRefreshBrand refreshing={refreshing} />
      <FlatList contentInsetAdjustmentBehavior="automatic"
        data={visible}
        keyExtractor={(item) => item.member.id}
        numColumns={2}
        columnWrapperStyle={{ gap: SPACING.sm }}
        contentContainerStyle={styles.grid}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={pullTint(COLORS.primary)} colors={[COLORS.primary]} />}
        ListEmptyComponent={<Text style={styles.empty}>{members.length === 0 ? "No members yet." : "No members match."}</Text>}
        renderItem={({ item }) => {
          const m = item.member
          const info = memberStatusInfo(item.status, COLORS)
          const singles = (["90", "60", "45", "30"] as const).filter((min) => (m.singleCredits as Record<string, number>)?.[min])
          return (
            <TouchableOpacity style={[styles.tile, { width: tileWidth }]} onPress={() => { Keyboard.dismiss(); setFilterOpen(false); setSelectedId(m.id) }} activeOpacity={0.7}>
              <View accessible accessibilityLabel={`${info.label} member`}>
                {m.photoUrl ? <AuthImage path={m.photoUrl} style={styles.tilePhoto} /> : <View style={[styles.tilePhoto, styles.tileInitials]}><Text style={styles.tileInitialsText}>{initials(m.name || m.email || "?")}</Text></View>}
                <View style={[styles.statusDot, { backgroundColor: info.fg }]} />
              </View>
              <Text style={styles.tileName} numberOfLines={2}>{m.name || "(no name)"}</Text>
              <Text style={styles.email} numberOfLines={1}>{m.email}</Text>
              <View style={styles.tileBadges}>
                <View style={[styles.badge, { backgroundColor: `${PACK_COLOR}1f`, flexDirection: "row", alignItems: "center", gap: 3 }]}>
                  <Package size={10} color={PACK_COLOR} />
                  <Text style={[styles.badgeText, { color: PACK_COLOR }]}>{creditsFor(m)}</Text>
                </View>
                {singles.map((min) => {
                  const count = (m.singleCredits as Record<string, number>)[min]
                  const c = SINGLE_COLORS[min]
                  return (
                    <View key={min} style={[styles.badge, { backgroundColor: `${c}1f`, flexDirection: "row", alignItems: "center", gap: 3 }]}>
                      <Ticket size={10} color={c} />
                      <Text style={[styles.badgeText, { color: c }]}>{count > 1 ? `${count} × ` : ""}{min} min</Text>
                    </View>
                  )
                })}
              </View>
            </TouchableOpacity>
          )
        }}
      />

      <Modal visible={showAddForm} animationType="slide" presentationStyle="pageSheet">
        <AddMemberForm onClose={() => setShowAddForm(false)} onSuccess={(member) => { setLocalMembers([member, ...members]); setShowAddForm(false) }} />
      </Modal>
    </SafeAreaView>
  )
}

type MemberCardProps = {
  member: AdminMember; credits: number; plans: MemberPlan[]; bookings: AdminBooking[]
  packages: DancePackage[]; statusInfo: { label: string; bg: string; fg: string }
  onCreditsChange: (id: string, val: number) => void
  onPlanAdded: (plan: MemberPlan, creditsAdded: number) => void
  onPlanRemoved: (planId: string, deducted: number) => void
}

function MemberCard({ member: m, credits, plans, bookings, packages, statusInfo, onCreditsChange, onPlanAdded, onPlanRemoved }: MemberCardProps) {
  const goalList = (m.goals ?? "").split("\n").map((g) => g.trim()).filter(Boolean).map(parseGoal)
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const [selectedPkg, setSelectedPkg] = useState("")
  const [pkgPickerOpen, setPkgPickerOpen] = useState(false)
  const [editCredits, setEditCredits] = useState("")
  const [saving, setSaving] = useState(false)
  const [bookingsExpanded, setBookingsExpanded] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)

  function addSingleSession(label: string) {
    Alert.alert(
      "Add single session",
      `Add 1 × ${label} single session credit to ${m.name || m.email}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Add session",
          onPress: async () => {
            setSaving(true)
            const { data, error } = await authClient.$fetch(`${API}/api/admin/members/plans`, {
              method: "POST", body: JSON.stringify({ memberId: m.id, userId: m.userId, email: m.email, currentCredits: credits, label }), headers: { "Content-Type": "application/json" },
            })
            setSaving(false)
            if (error || !data) { Alert.alert("Error", "Failed to add session."); return }
            onPlanAdded((data as any).plan, 0) // single credits are per-type; pack credits unchanged
          },
        },
      ],
    )
  }

  async function assignPackage() {
    if (!selectedPkg) return
    const pkg = packages.find((p) => p.id === selectedPkg); if (!pkg) return
    setSaving(true)
    const { data, error } = await authClient.$fetch(`${API}/api/admin/members/plans`, {
      method: "POST", body: JSON.stringify({ memberId: m.id, userId: m.userId, email: m.email, currentCredits: credits, packageId: selectedPkg }), headers: { "Content-Type": "application/json" },
    })
    setSaving(false)
    if (error || !data) { Alert.alert("Error", "Failed to assign plan."); return }
    setSelectedPkg(""); setPkgPickerOpen(false); onPlanAdded((data as any).plan, pkg.sessions)
  }

  async function removePlan(plan: MemberPlan) {
    Alert.alert("Remove Plan", `Remove "${plan.planName}" from ${m.name || m.email}? This will deduct ${plan.sessions} credits.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => {
        setSaving(true)
        const { error } = await authClient.$fetch(`${API}/api/admin/members/plans`, {
          method: "DELETE", body: JSON.stringify({ planId: plan.id, memberId: m.id, planSessions: plan.sessions, currentCredits: credits }), headers: { "Content-Type": "application/json" },
        })
        setSaving(false)
        if (error) { Alert.alert("Error", "Failed to remove plan."); return }
        onPlanRemoved(plan.id, plan.sessions)
      }},
    ])
  }

  async function setCredits() {
    const val = parseInt(editCredits, 10)
    if (Number.isNaN(val) || val < 0) { Alert.alert("Error", "Enter a valid number."); return }
    setSaving(true)
    const { error } = await authClient.$fetch(`${API}/api/admin/members/credits`, {
      method: "POST", body: JSON.stringify({ memberId: m.id, newCredits: val }), headers: { "Content-Type": "application/json" },
    })
    setSaving(false)
    if (error) { Alert.alert("Error", "Failed to set credits."); return }
    onCreditsChange(m.id, val); setEditCredits("")
  }

  return (
    <View style={{ gap: SPACING.md }}>
      {m.photoUrl ? (
        <PhotoViewer visible={photoOpen} onClose={() => setPhotoOpen(false)}>
          {(size) => <AuthImage path={m.photoUrl!} style={{ width: size, height: size, borderRadius: RADIUS.lg }} />}
        </PhotoViewer>
      ) : null}
      <View style={styles.card}>
      <View style={[styles.cardHeader, { flexWrap: "wrap" }]}>
        {m.photoUrl ? <TouchableOpacity onPress={() => setPhotoOpen(true)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="View photo larger"><AuthImage path={m.photoUrl} style={styles.avatar} /></TouchableOpacity> : <View style={styles.avatar}><Text style={styles.avatarText}>{initials(m.name || m.email || "?")}</Text></View>}
        <View style={{ flex: 1, minWidth: 180 }}>
          <Text style={styles.name} numberOfLines={1}>{m.name || "(no name)"}</Text>
          <Text style={styles.email} numberOfLines={1}>{m.email}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: statusInfo.bg }]}><Text style={[styles.badgeText, { color: statusInfo.fg }]}>{statusInfo.label}</Text></View>
        <View style={[styles.badge, { backgroundColor: COLORS.primaryLight, flexDirection: "row", gap: 3 }]}>
          <Ticket size={10} color={COLORS.accent} />
          <Text style={[styles.badgeText, { color: COLORS.plum }]}>{credits}</Text>
        </View>
        {(["90", "60", "45", "30"] as const).map((min) => {
          const count = (m.singleCredits as Record<string, number>)?.[min] ?? 0
          if (!count) return null
          const bg = min === "90" ? "#fff7ed" : min === "60" ? "#eff6ff" : min === "45" ? "#fffbeb" : "#faf5ff"
          const fg = min === "90" ? "#c2410c" : min === "60" ? "#1d4ed8" : min === "45" ? "#b45309" : "#7e22ce"
          return (
            <View key={min} style={[styles.badge, { backgroundColor: bg, flexDirection: "row", gap: 3 }]}>
              <Ticket size={10} color={fg} />
              <Text style={[styles.badgeText, { color: fg }]}>{count > 1 ? `${count} × ` : ""}{min} min</Text>
            </View>
          )
        })}
      </View>

      </View>

          <View style={styles.panel}>
            <Text style={styles.sectionTitle}>Info</Text>
            <InfoRow label="Email" value={m.email} />
            <InfoRow label="Phone" value={m.phone ? formatPhone(m.phone) : "Not added"} />
            {m.parentEmail ? <InfoRow label="Parent email" value={m.parentEmail} /> : null}
          </View>
          <View style={styles.panel}>
            <Text style={styles.sectionTitle}>Training goals</Text>
            {goalList.length === 0 ? <Text style={styles.hint}>No goals added yet.</Text> : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm }}>
                {goalList.map((g, i) => (
                  <View key={`${g.text}-${i}`} style={styles.goalTile}>
                    <View style={styles.goalIcon}><Text style={{ fontSize: 17 }}>{g.icon}</Text></View>
                    <Text style={styles.goalText}>{g.text}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
          <View style={styles.panel}>
            <Text style={styles.sectionTitle}>Assign a plan</Text>
            <TouchableOpacity style={styles.picker} onPress={() => setPkgPickerOpen(true)} activeOpacity={0.7}>
              <Text style={{ color: selectedPkg ? COLORS.text : COLORS.textMuted, fontSize: 14, flex: 1 }}>
                {selectedPkg ? packages.find((p) => p.id === selectedPkg)?.name ?? "Select package…" : "Select package…"}
              </Text>
              <ChevronDown size={14} color={COLORS.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btnPrimary, (!selectedPkg || saving) && styles.btnDisabled]} onPress={assignPackage} disabled={!selectedPkg || saving} activeOpacity={0.7}>
              <Text style={styles.btnPrimaryText}>{saving ? "Saving…" : "Assign"}</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>Assigning a plan adds its sessions as credits to the member's account.</Text>
          </View>
          <View style={styles.panel}>
            <Text style={styles.sectionTitle}>Add single session</Text>
            <View style={styles.btnRow}>
              {(["90 min", "60 min", "45 min", "30 min"] as const).map((label) => (
                <TouchableOpacity key={label} style={styles.btnOutline} onPress={() => addSingleSession(label)} disabled={saving} activeOpacity={0.7}>
                  <Plus size={12} color={COLORS.accent} />
                  <Text style={styles.btnOutlineText}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={styles.panel}>
            <Text style={styles.sectionTitle}>Set credit balance</Text>
            <View style={styles.inputRow}>
              <TextInput style={styles.numberInput} keyboardType="number-pad" placeholder={String(credits)} placeholderTextColor={COLORS.textMuted} value={editCredits} onChangeText={setEditCredits} />
              <TouchableOpacity style={[styles.btnOutline, (!editCredits || saving) && styles.btnDisabled]} onPress={setCredits} disabled={!editCredits || saving} activeOpacity={0.7}>
                <Text style={styles.btnOutlineText}>Save</Text>
              </TouchableOpacity>
              <Text style={styles.hint}>Current: {credits}</Text>
            </View>
          </View>
          <GroupedPlanHistory plans={plans} credits={credits} saving={saving} onRemove={removePlan} COLORS={COLORS} styles={styles} />
          <View style={styles.panel}>
            <TouchableOpacity style={styles.collapseRow} onPress={() => setBookingsExpanded((v) => !v)} activeOpacity={0.7}>
              <Text style={[styles.sectionTitle, { flex: 1 }]}>Booking history ({bookings.length})</Text>
              {bookingsExpanded ? <ChevronUp size={14} color={COLORS.textMuted} /> : <ChevronDown size={14} color={COLORS.textMuted} />}
            </TouchableOpacity>
            {bookingsExpanded && <BookingHistory bookings={bookings} COLORS={COLORS} styles={styles} />}
          </View>

      <Modal visible={pkgPickerOpen} transparent animationType="slide">
        <TouchableOpacity style={styles.overlay} onPress={() => setPkgPickerOpen(false)} activeOpacity={1}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Select Package</Text>
            {packages.map((pkg) => (
              <TouchableOpacity key={pkg.id} style={[styles.sheetOption, selectedPkg === pkg.id && { backgroundColor: COLORS.primaryLight }]} onPress={() => { setSelectedPkg(pkg.id); setPkgPickerOpen(false) }} activeOpacity={0.7}>
                <Text style={[styles.sheetOptionText, selectedPkg === pkg.id && { color: COLORS.plum }]}>{pkg.name} — {pkg.sessions} sessions (${pkg.price})</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  )
}

const HISTORY_STATUS_GROUPS = ["pending", "confirmed", "completed", "cancelled", "other"] as const
const SESSION_TYPE_LABELS: Record<string, string> = {
  "pack-hour": "Pack hour", "private-30": "30 min per-private", "private-45": "45 min per-private",
  "private-60": "60 min per-private", "private-90": "90 min per-private",
}

// Same layout as the PrepMaster booking history: month chips, then grouped by status
function BookingHistory({ bookings, COLORS, styles }: {
  bookings: AdminBooking[]; COLORS: ReturnType<typeof useColors>; styles: ReturnType<typeof makeStyles>
}) {
  const [filterMonth, setFilterMonth] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)

  if (bookings.length === 0) return <Text style={styles.hint}>No bookings yet.</Text>

  const statusOf = (b: AdminBooking) => {
    const s = (b.status ?? "").toLowerCase()
    const past = b.utcDatetime
      ? new Date(b.utcDatetime) <= new Date()
      : b.date && b.time ? fallbackUtcMs(b.date, b.time) <= Date.now() : b.date ? new Date(b.date) <= new Date() : false
    return s === "confirmed" && past ? "completed" : s
  }
  const groupOf = (status: string) =>
    status.startsWith("cancelled") ? "cancelled" : status === "pending" || status === "confirmed" || status === "completed" ? status : "other"

  const months = Array.from(new Set(bookings.map((b) => b.date?.slice(0, 7)).filter(Boolean))).sort().reverse()
  const shown = (filterMonth ? bookings.filter((b) => b.date?.startsWith(filterMonth)) : bookings)
    .slice().sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))
  const groups = HISTORY_STATUS_GROUPS
    .map((key) => ({ key, items: shown.filter((b) => groupOf(statusOf(b)) === key) }))
    .filter((g) => g.items.length > 0)

  return (
    <>
      {months.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {["", ...months].map((month) => (
            <TouchableOpacity key={month || "all"} style={[styles.filterChip, filterMonth === month && styles.filterChipActive]} onPress={() => setFilterMonth(month)} activeOpacity={0.7}>
              <Text style={[styles.filterChipText, filterMonth === month && { color: COLORS.plum }]}>
                {month ? new Date(month + "-01T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "All"}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      {groups.map((g) => (
        <View key={g.key}>
          <Text style={styles.historyGroupLabel}>{g.key} ({g.items.length})</Text>
          {g.items.map((b) => {
            const isOpen = openId === b.id
            const status = statusOf(b)
            const bg = status === "confirmed" ? COLORS.primaryLight : status.startsWith("cancelled") ? COLORS.redLight : COLORS.grayLight
            const fg = status === "confirmed" ? COLORS.primary : status.startsWith("cancelled") ? COLORS.red : COLORS.textMuted
            const type = b.sessionType ? SESSION_TYPE_LABELS[b.sessionType] ?? b.sessionType : ""
            const time = b.time ? formatTime(b.time, b.utcDatetime) : ""
            const cells: [string, string][] = [
              ["PrepMaster", b.prepMasterName || "—"],
              ["Credit used", b.singleCreditUsed ? "Single" : "Pack"],
              ["Date", b.date || "—"],
              ["Time", time || "—"],
              ["Session type", type || "—"],
              ["Status", b.status],
              ...(b.utcDatetime ? [["Timezone", Intl.DateTimeFormat().resolvedOptions().timeZone] as [string, string]] : []),
            ]
            return (
              <View key={b.id} style={styles.bookingCard}>
                <TouchableOpacity style={styles.bookingRow} onPress={() => setOpenId(isOpen ? null : b.id)} activeOpacity={0.7}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bookingName}>{b.prepMasterName || "PrepMaster"}</Text>
                    <Text style={styles.bookingMeta}>{b.date}{time ? ` · ${time}` : ""}</Text>
                    {type ? <Text style={styles.bookingSessionType}>{type}</Text> : null}
                  </View>
                  <View style={[styles.badge, { backgroundColor: bg }]}><Text style={[styles.badgeText, { color: fg }]}>{status}</Text></View>
                  {isOpen ? <ChevronUp size={12} color={COLORS.textMuted} /> : <ChevronDown size={12} color={COLORS.textMuted} />}
                </TouchableOpacity>
                {isOpen && (
                  <View style={styles.bookingDetail}>
                    <View style={styles.detailGrid}>
                      {cells.map(([label, value]) => (
                        <View key={label} style={styles.detailCell}>
                          <Text style={styles.detailCellLabel}>{label}</Text>
                          <Text style={styles.detailCellValue}>{value}</Text>
                        </View>
                      ))}
                    </View>
                    {b.notes ? (
                      <View style={styles.notesBox}>
                        <Text style={styles.detailCellLabel}>Notes</Text>
                        <Text style={styles.detailCellValue}>{b.notes}</Text>
                      </View>
                    ) : <Text style={styles.noNotes}>No notes on this booking.</Text>}
                  </View>
                )}
              </View>
            )
          })}
        </View>
      ))}
    </>
  )
}

const PLAN_STATUS_ORDER = ["Active", "Expired", "Used"] as const

function GroupedPlanHistory({ plans, credits, saving, onRemove, COLORS, styles }: {
  plans: MemberPlan[]; credits: number; saving: boolean
  onRemove: (plan: MemberPlan) => void
  COLORS: ReturnType<typeof useColors>; styles: ReturnType<typeof makeStyles>
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ Used: true })

  return (
    <View style={styles.panel}>
      <Text style={styles.sectionTitle}>Plan history ({plans.length})</Text>
      {plans.length === 0 ? <Text style={styles.hint}>No plans yet.</Text> : null}
      {PLAN_STATUS_ORDER.map((group) => {
        const groupPlans = plans.filter((p) => planDisplayStatus(p) === group)
        if (groupPlans.length === 0) return null
        const isCollapsed = collapsed[group] ?? false
        return (
          <View key={group}>
            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 }}
              onPress={() => setCollapsed((prev) => ({ ...prev, [group]: !prev[group] }))}
              activeOpacity={0.7}
            >
              {isCollapsed ? <ChevronDown size={12} color={COLORS.textMuted} /> : <ChevronUp size={12} color={COLORS.textMuted} />}
              <Text style={{ fontSize: 11, fontWeight: "700", color: COLORS.textMuted, textTransform: "uppercase", letterSpacing: 0.5 }}>
                {group} ({groupPlans.length})
              </Text>
            </TouchableOpacity>
            {!isCollapsed && groupPlans.map((plan) => {
              const s = planDisplayStatus(plan)
              const purchaseDate = plan.purchasedAt ? new Date(plan.purchasedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null
              const expiryDate = plan.expiresAt ? new Date(plan.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null
              const planStatusBg = s === "Active" ? COLORS.greenLight : s === "Used" ? COLORS.amberLight : COLORS.grayLight
              const planStatusFg = s === "Active" ? COLORS.green : s === "Used" ? COLORS.amber : COLORS.textMuted
              const displayCount = s !== "Active" ? plan.sessions : plan.sessions === 1 ? 1 : Math.max(0, credits)
              return (
                <View key={plan.id} style={[styles.planItem, { marginBottom: 6 }]}>
                  <View style={styles.planRow}>
                    <Package size={12} color={COLORS.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.planName}>{plan.planName}</Text>
                      <Text style={styles.planMeta}>{displayCount} {displayCount === 1 ? "credit" : "credits"} · ${plan.pricePaid}{purchaseDate ? ` · ${purchaseDate}` : ""}</Text>
                      {expiryDate ? <Text style={styles.planMeta}>Expires {expiryDate}</Text> : null}
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      {plan.source === "stripe" && (
                        <View style={[styles.badge, { backgroundColor: COLORS.primaryLight }]}><Text style={[styles.badgeText, { color: COLORS.plum }]}>Stripe</Text></View>
                      )}
                      {plan.source === "admin" && (
                        <View style={[styles.badge, { backgroundColor: COLORS.amberLight }]}><Text style={[styles.badgeText, { color: COLORS.amber }]}>Admin</Text></View>
                      )}
                      <View style={[styles.badge, { backgroundColor: planStatusBg }]}><Text style={[styles.badgeText, { color: planStatusFg }]}>{s}</Text></View>
                      {s !== "Used" && <TouchableOpacity onPress={() => onRemove(plan)} disabled={saving} hitSlop={8}><Trash2 size={14} color={COLORS.textMuted} /></TouchableOpacity>}
                    </View>
                  </View>
                </View>
              )
            })}
          </View>
        )
      })}
    </View>
  )
}

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  const d = digits.startsWith("1") && digits.length === 11 ? digits.slice(1) : digits
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
  return raw
}

// Same format the dancer's profile saves: one goal per line, optionally led by an icon
const GOAL_ICONS = ["🎯", "🌀", "🤸", "🩰", "💃", "🔥", "💪", "🏆", "⭐", "✨", "🎭", "🎵"]
function parseGoal(line: string): { icon: string; text: string } {
  for (const ic of GOAL_ICONS) if (line.startsWith(ic)) return { icon: ic, text: line.slice(ic.length).trim() || line }
  return { icon: "🎯", text: line }
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  )
}

function AddMemberForm({ onClose, onSuccess }: { onClose: () => void; onSuccess: (m: AdminMember) => void }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const [name, setName] = useState(""); const [email, setEmail] = useState("")
  const [phone, setPhone] = useState(""); const [goals, setGoals] = useState("")
  const [credits, setCredits] = useState("0"); const [saving, setSaving] = useState(false)

  async function submit() {
    if (!name.trim()) { Alert.alert("Error", "Name is required."); return }
    if (!email.trim()) { Alert.alert("Error", "Email is required."); return }
    setSaving(true)
    const { data, error } = await authClient.$fetch(`${API}/api/admin/members`, {
      method: "POST", body: JSON.stringify({ name: name.trim(), email: email.trim(), phone: phone.trim(), goals: goals.trim(), creditsRemaining: parseInt(credits, 10) || 0 }), headers: { "Content-Type": "application/json" },
    })
    setSaving(false)
    if (error || !data) { Alert.alert("Error", "Failed to create member."); return }
    onSuccess((data as any).member)
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.modalHeader}>
        <Text style={styles.modalTitle}>Add New Member</Text>
        <TouchableOpacity onPress={onClose} hitSlop={8}><X size={22} color={COLORS.text} /></TouchableOpacity>
      </View>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.formBody}>
        <Text style={styles.formHint}>Creates a member record in Airtable. They'll be linked automatically when they sign in with the same email.</Text>
        <FormField label="Full name *" value={name} onChangeText={setName} placeholder="Jane Doe" />
        <FormField label="Email *" value={email} onChangeText={setEmail} placeholder="jane@example.com" keyboardType="email-address" />
        <FormField label="Phone" value={phone} onChangeText={setPhone} placeholder="(555) 000-0000" keyboardType="phone-pad" />
        <FormField label="Goals" value={goals} onChangeText={setGoals} placeholder="e.g. Improve turns, prepare for auditions…" />
        <FormField label="Starting credits" value={credits} onChangeText={setCredits} placeholder="0" keyboardType="number-pad" />
        <TouchableOpacity style={[styles.btnPrimary, saving && styles.btnDisabled]} onPress={submit} disabled={saving} activeOpacity={0.7}>
          <Text style={styles.btnPrimaryText}>{saving ? "Adding…" : "Add Member"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}

function FormField({ label, value, onChangeText, placeholder, keyboardType }: {
  label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; keyboardType?: any
}) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  return (
    <View style={styles.formField}>
      <Text style={styles.formLabel}>{label}</Text>
      <TextInput style={styles.formInput} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={COLORS.textMuted} keyboardType={keyboardType} autoCapitalize="none" />
    </View>
  )
}

function makeStyles(COLORS: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.background },
    center: { flex: 1, justifyContent: "center", alignItems: "center" },
    toolbar: { flexDirection: "row", gap: SPACING.sm, marginHorizontal: SPACING.md, marginVertical: SPACING.sm, alignItems: "center" },
    searchRow: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACING.sm },
    searchInput: { flex: 1, height: 40, fontSize: 14, color: COLORS.text },
    addBtn: { backgroundColor: COLORS.primary, width: 40, height: 40, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
    grid: { paddingHorizontal: SPACING.md, paddingBottom: 100, paddingTop: SPACING.xs, gap: SPACING.sm },
    filterSelect: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginHorizontal: SPACING.md, marginBottom: SPACING.sm, paddingHorizontal: SPACING.sm, height: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
    filterSelectText: { flex: 1, fontSize: 14, fontWeight: "600", color: COLORS.text },
    filterCount: { fontSize: 12, color: COLORS.textMuted },
    dropdown: { marginHorizontal: SPACING.md, marginBottom: SPACING.sm, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, overflow: "hidden" },
    dropdownRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, paddingHorizontal: SPACING.sm, paddingVertical: 8 },
    tile: { alignItems: "center", gap: 6, paddingVertical: SPACING.md, paddingHorizontal: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
    tilePhoto: { width: 76, height: 76, borderRadius: 38 },
    tileInitials: { backgroundColor: COLORS.pinkLight, alignItems: "center", justifyContent: "center" },
    tileInitialsText: { color: COLORS.primary, fontWeight: "700", fontSize: 22 },
    statusDot: { position: "absolute", right: 2, bottom: 2, width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: COLORS.surface },
    tileName: { lineHeight: 18, marginTop: 2, fontSize: 14, fontWeight: "700", color: COLORS.text, textAlign: "center" },
    tileBadges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 4 },
    detailBody: { padding: SPACING.md, gap: SPACING.sm, paddingBottom: 100 },
    backBtn: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 4 },
    backText: { fontSize: 14, fontWeight: "500", color: COLORS.plum },
    separator: { height: SPACING.sm },
    emptyWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
    empty: { fontSize: 14, color: COLORS.textMuted, textAlign: "center", marginTop: SPACING.xl },
    sectionHeaderRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: SPACING.sm, paddingTop: SPACING.md },
    sectionHeaderText: { fontSize: 12, fontWeight: "700", color: COLORS.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
    card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, overflow: "hidden" },
    pendingCardInner: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, padding: SPACING.md },
    cardHeader: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, padding: SPACING.md },
    avatar: { width: 36, height: 36, borderRadius: RADIUS.full, backgroundColor: COLORS.pinkLight, alignItems: "center", justifyContent: "center" },
    avatarText: { fontSize: 13, fontWeight: "700", color: COLORS.primary },
    name: { fontSize: 14, fontWeight: "600", color: COLORS.text },
    email: { fontSize: 12, color: COLORS.textMuted, marginTop: 1 },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, alignItems: "center" },
    badgeText: { fontSize: 11, fontWeight: "600" },
    approvalBtns: { flexDirection: "column", gap: 6 },
    denyBtn: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: COLORS.redLight, borderRadius: RADIUS.sm, paddingVertical: 5, paddingHorizontal: 10 },
    approveBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: COLORS.primary, borderRadius: RADIUS.sm, paddingVertical: 5, paddingHorizontal: 10 },
    approvalBtnText: { fontSize: 12, fontWeight: "600" },
    expanded: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.md },
    divider: { height: 1, backgroundColor: COLORS.border, marginBottom: SPACING.md },
    section: { marginBottom: SPACING.md, gap: 6 },
    sectionHeader: { flexDirection: "row", alignItems: "center", gap: 5 },
    sectionTitle: { fontSize: 13, fontWeight: "600", color: COLORS.text },
    panel: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, padding: SPACING.md, gap: SPACING.sm },
    goalTile: { width: 140, minHeight: 100, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.md, gap: SPACING.sm },
    goalIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.primaryLight, alignItems: "center", justifyContent: "center" },
    goalText: { fontSize: 14, fontWeight: "700", color: COLORS.text, lineHeight: 19 },
    infoRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
    infoLabel: { fontSize: 13, color: COLORS.textMuted },
    infoValue: { fontSize: 13, color: COLORS.text, fontWeight: "500", flex: 1, textAlign: "right" },
    picker: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, padding: SPACING.sm, backgroundColor: COLORS.background },
    btnPrimary: { backgroundColor: COLORS.primary, borderRadius: RADIUS.sm, paddingVertical: 10, alignItems: "center" },
    btnPrimaryText: { color: "#fff", fontWeight: "600", fontSize: 14 },
    btnDisabled: { opacity: 0.4 },
    hint: { fontSize: 11, color: COLORS.textMuted },
    planItem: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, padding: SPACING.sm, backgroundColor: COLORS.background },
    planRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
    planName: { fontSize: 13, fontWeight: "600", color: COLORS.text },
    planMeta: { fontSize: 11, color: COLORS.textMuted, marginTop: 1 },
    btnRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
    btnOutline: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingVertical: 7, paddingHorizontal: 12 },
    btnOutlineText: { fontSize: 13, color: COLORS.plum, fontWeight: "500" },
    inputRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
    numberInput: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, padding: SPACING.sm, width: 80, fontSize: 14, color: COLORS.text, backgroundColor: COLORS.background },
    collapseRow: { flexDirection: "row", alignItems: "center", gap: 5 },
    bookingCard: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, overflow: "hidden", marginBottom: 6, backgroundColor: COLORS.background },
    bookingRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, padding: SPACING.sm },
    bookingSessionType: { fontSize: 11, color: COLORS.plum, marginTop: 2, fontWeight: "500" },
    bookingDetail: { borderTopWidth: 1, borderTopColor: COLORS.border, padding: SPACING.sm, gap: SPACING.sm, backgroundColor: COLORS.surface },
    detailGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
    detailCell: { flex: 1, minWidth: "40%" },
    detailCellLabel: { fontSize: 10, color: COLORS.textMuted },
    detailCellValue: { fontSize: 13, fontWeight: "500", color: COLORS.text, marginTop: 1 },
    notesBox: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, padding: SPACING.sm, backgroundColor: COLORS.background },
    noNotes: { fontSize: 11, color: COLORS.textMuted, fontStyle: "italic" },
    historyGroupLabel: { fontSize: 10, fontWeight: "700", color: COLORS.textMuted, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 6 },
    filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border, marginRight: 6, backgroundColor: COLORS.background },
    filterChipActive: { borderColor: COLORS.plum, backgroundColor: COLORS.primaryLight },
    filterChipText: { fontSize: 12, fontWeight: "500", color: COLORS.textMuted },
    bookingName: { fontSize: 13, fontWeight: "600", color: COLORS.text },
    bookingMeta: { fontSize: 11, color: COLORS.textMuted, marginTop: 1 },
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
    sheet: { backgroundColor: COLORS.background, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.md, paddingBottom: 40 },
    sheetTitle: { fontSize: 16, fontWeight: "700", color: COLORS.text, marginBottom: SPACING.md },
    sheetOption: { paddingVertical: 12, paddingHorizontal: SPACING.sm, borderRadius: RADIUS.sm },
    sheetOptionText: { fontSize: 14, color: COLORS.text },
    modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
    modalTitle: { fontSize: 18, fontWeight: "700", color: COLORS.text, fontFamily: "Sora_600SemiBold" },
    formBody: { padding: SPACING.md, gap: SPACING.md },
    formHint: { fontSize: 13, color: COLORS.textMuted },
    formField: { gap: 4 },
    formLabel: { fontSize: 13, fontWeight: "600", color: COLORS.text },
    formInput: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, padding: SPACING.sm, fontSize: 14, color: COLORS.text, backgroundColor: COLORS.background },
  })
}
