import { PullRefreshBrand, pullTint } from "@/components/CdpLoader"
import { CdpLoader } from "@/components/CdpLoader"
import React, { useCallback, useRef, useState } from "react"
import { API_BASE } from "@/lib/config"
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl, Alert, Animated, PanResponder, TextInput, Share,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useFocusEffect } from "expo-router"
import { Check, X, Trash2, Search, Copy } from "lucide-react-native"
import { authClient } from "@/lib/auth-client"
import { useColors } from "@/lib/theme-context"
import { SPACING, RADIUS } from "@/constants/theme"


type PendingUser = {
  id: string
  name: string
  email: string
  status: string
  createdAt: string
  accountType: "prepmaster" | "member"
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

function ago(iso: string) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 1) return "Just now"
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`
  const days = Math.floor(hrs / 24)
  return days < 7 ? `${days} day${days === 1 ? "" : "s"} ago` : fmtDate(iso)
}
const isNew = (iso: string) => Date.now() - new Date(iso).getTime() < 24 * 60 * 60 * 1000
const isRelay = (email: string) => email.endsWith("@privaterelay.appleid.com")
const displayName = (u: { name: string; email: string }) => u.name?.trim() || (isRelay(u.email) ? "Name not shared by Apple" : u.email)
const initialsOf = (u: { name: string; email: string }) =>
  (u.name?.trim() || (isRelay(u.email) ? "" : u.email)).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?"
const SWIPE_THRESHOLD = 72

/** The email line. Apple relay addresses can be copied/shared so staff can reach the person. */
function EmailLine({ email, styles, COLORS }: { email: string; styles: any; COLORS: any }) {
  if (!isRelay(email)) return <Text style={styles.email} numberOfLines={1}>{email}</Text>
  return (
    <TouchableOpacity
      onPress={() => Share.share({ message: email }).catch(() => {})}
      activeOpacity={0.6} hitSlop={{ top: 6, bottom: 6, left: 0, right: 12 }}
      accessibilityRole="button" accessibilityLabel="Copy or share this Apple hidden email address"
      style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 1 }}>
      <Text style={[styles.email, { marginTop: 0, flexShrink: 1 }]} numberOfLines={1}>Apple hidden email · tap to copy</Text>
      <Copy size={12} color={COLORS.textMuted} />
    </TouchableOpacity>
  )
}

function SwipeableDeniedRow({
  user, acting, onApprove, onDelete, COLORS, styles,
}: {
  user: PendingUser
  acting: boolean
  onApprove: () => void
  onDelete: () => void
  COLORS: any
  styles: ReturnType<typeof makeStyles>
}) {
  const translateX = useRef(new Animated.Value(0)).current
  const isOpen = useRef(false)
  const snapOpenRef = useRef<() => void>(() => {})
  const snapClosedRef = useRef<() => void>(() => {})
  const handleDeleteRef = useRef<() => void>(() => {})

  snapOpenRef.current = () => {
    isOpen.current = true
    Animated.spring(translateX, { toValue: -90, useNativeDriver: true, bounciness: 4 }).start()
  }
  snapClosedRef.current = () => {
    isOpen.current = false
    Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start()
  }
  handleDeleteRef.current = () => {
    snapClosedRef.current()
    onDelete()
  }

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        if (g.dx < 0) translateX.setValue(Math.max(g.dx, -110))
        else if (isOpen.current) translateX.setValue(Math.min(0, -90 + g.dx))
      },
      onPanResponderRelease: (_, g) => {
        if (isOpen.current) {
          g.dx > 20 ? snapClosedRef.current() : snapOpenRef.current()
        } else {
          g.dx < -SWIPE_THRESHOLD ? snapOpenRef.current() : snapClosedRef.current()
        }
      },
    })
  ).current

  return (
    <View style={{ overflow: "hidden" }}>
      <TouchableOpacity
        style={styles.swipeDeleteAction}
        onPress={() => handleDeleteRef.current()}
        activeOpacity={0.8}
      >
        <Trash2 size={18} color="#fff" />
        <Text style={styles.swipeDeleteText}>Delete</Text>
      </TouchableOpacity>

      <Animated.View
        style={[styles.row, { backgroundColor: COLORS.surface, transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <Text style={styles.name} numberOfLines={1}>{displayName(user)}</Text>
            <View style={user.accountType === "prepmaster" ? styles.chipPrepmaster : styles.chipMember}>
              <Text style={user.accountType === "prepmaster" ? styles.chipTextPrepmaster : styles.chipTextMember}>
                {user.accountType === "prepmaster" ? "PrepMaster" : "Member"}
              </Text>
            </View>
          </View>
          <EmailLine email={user.email} styles={styles} COLORS={COLORS} />
        </View>
        <TouchableOpacity
          style={[styles.btn, styles.btnOutline]}
          onPress={onApprove}
          disabled={acting}
          activeOpacity={0.7}
        >
          {acting
            ? <ActivityIndicator size="small" color={COLORS.text} />
            : <><Check size={14} color={COLORS.text} /><Text style={[styles.btnText, { color: COLORS.text }]}>Approve</Text></>
          }
        </TouchableOpacity>
      </Animated.View>
    </View>
  )
}

export default function ApprovalsScreen() {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const [users, setUsers] = useState<PendingUser[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [acting, setActing] = useState<string | null>(null)
  const [tab, setTab] = useState<"pending" | "denied">("pending")
  const [query, setQuery] = useState("")

  const load = useCallback(async () => {
    const { data, error } = await authClient.$fetch(`${API_BASE}/api/admin/pending-users`)
    if (!error && Array.isArray(data)) setUsers(data)
  }, [])

  useFocusEffect(useCallback(() => {
    load().finally(() => setLoading(false))
  }, [load]))

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }, [load])

  async function handleAction(user: PendingUser, status: "active" | "denied") {
    const label = status === "active" ? "approve" : "deny"
    Alert.alert(
      status === "active" ? "Approve member?" : "Deny member?",
      `${user.name} (${user.email})`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: status === "active" ? "Approve" : "Deny",
          style: status === "active" ? "default" : "destructive",
          onPress: async () => {
            setActing(user.id)
            try {
              await authClient.$fetch(`${API_BASE}/api/admin/users/${user.id}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status }),
              })
              setUsers((prev) => prev.filter((u) => u.id !== user.id))
            } catch {
              Alert.alert("Error", `Failed to ${label} member.`)
            } finally {
              setActing(null)
            }
          },
        },
      ]
    )
  }

  function handleDelete(user: PendingUser) {
    Alert.alert(
      "Remove request?",
      `This permanently deletes ${user.name}'s (${user.email}) denied signup. This can't be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setActing(user.id)
            try {
              await authClient.$fetch(`${API_BASE}/api/admin/delete-user`, {
                method: "DELETE",
                body: JSON.stringify({ email: user.email }),
              })
              setUsers((prev) => prev.filter((u) => u.id !== user.id))
            } catch {
              Alert.alert("Error", "Failed to delete this request.")
            } finally {
              setActing(null)
            }
          },
        },
      ]
    )
  }

  const newestFirst = (a: PendingUser, b: PendingUser) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  const q = query.trim().toLowerCase()
  const matches = (u: PendingUser) => !q || u.name?.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
  const pending = users.filter((u) => u.status === "pending" && matches(u)).sort(newestFirst)
  const denied = users.filter((u) => u.status === "denied" && matches(u)).sort(newestFirst)
  const searching = q.length > 0

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.center}><CdpLoader /></View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Approvals</Text>
      </View>
      <View style={styles.searchRow}>
        <Search size={16} color={COLORS.textMuted} style={{ marginRight: 6 }} />
        <TextInput
          style={styles.searchInput} placeholder="Search requests by name…" placeholderTextColor={COLORS.textMuted}
          value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" clearButtonMode="while-editing"
          accessibilityLabel="Search requests"
        />
      </View>
      <View style={styles.tabs}>
        {([["pending", "Pending", pending.length], ["denied", "Denied", denied.length]] as const).map(([key, label, n]) => (
          <TouchableOpacity key={key} style={[styles.tab, tab === key && styles.tabActive]} onPress={() => setTab(key)} activeOpacity={0.8}
            accessibilityRole="tab" accessibilityState={{ selected: tab === key }}>
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
            <View style={[styles.tabCount, tab === key && styles.tabCountActive]}><Text style={[styles.tabCountText, tab === key && { color: "#fff" }]}>{n}</Text></View>
          </TouchableOpacity>
        ))}
      </View>
      <PullRefreshBrand refreshing={refreshing} />
      <FlatList contentInsetAdjustmentBehavior="automatic"
        data={[{ key: "content" }]}
        keyExtractor={(i) => i.key}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={pullTint(COLORS.primary)} colors={[COLORS.primary]} />}
        contentContainerStyle={styles.content}
        renderItem={() => (
          <>
            {tab === "pending" && (pending.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>{searching ? "No pending requests match your search." : "No pending accounts."}</Text>
              </View>
            ) : (
              <View style={{ gap: SPACING.sm }}>
                {pending.map((u) => (
                  <View key={u.id} style={styles.reqCard}>
                    <View style={styles.reqTop}>
                      <View style={styles.reqAvatar}><Text style={styles.reqAvatarText}>{initialsOf(u)}</Text></View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <Text style={styles.reqName} numberOfLines={1}>{displayName(u)}</Text>
                          {u.accountType === "prepmaster" && (
                            <View style={styles.chipPrepmaster}><Text style={styles.chipTextPrepmaster}>PrepMaster</Text></View>
                          )}
                        </View>
                        <EmailLine email={u.email} styles={styles} COLORS={COLORS} />
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 4 }}>
                        {isNew(u.createdAt) && <View style={styles.newChip}><Text style={styles.newChipText}>NEW</Text></View>}
                        <Text style={styles.meta}>{ago(u.createdAt)}</Text>
                      </View>
                    </View>
                    <View style={styles.reqActions}>
                      <TouchableOpacity
                        style={[styles.reqBtn, styles.btnDeny]}
                        onPress={() => handleAction(u, "denied")}
                        disabled={acting === u.id}
                        activeOpacity={0.7}
                      >
                        {acting === u.id
                          ? <ActivityIndicator size="small" color={COLORS.red ?? "#ef4444"} />
                          : <><X size={16} color={COLORS.red ?? "#ef4444"} /><Text style={[styles.btnText, { color: COLORS.red ?? "#ef4444" }]}>Deny</Text></>
                        }
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.reqBtn, styles.btnApprove]}
                        onPress={() => handleAction(u, "active")}
                        disabled={acting === u.id}
                        activeOpacity={0.7}
                      >
                        {acting === u.id
                          ? <ActivityIndicator size="small" color="#fff" />
                          : <><Check size={16} color="#fff" /><Text style={[styles.btnText, { color: "#fff" }]}>Approve</Text></>
                        }
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            ))}

            {/* Denied tab */}
            {tab === "denied" && (denied.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>{searching ? "No denied requests match your search." : "No denied requests."}</Text>
              </View>
            ) : (
              <>
                <Text style={styles.swipeHint}>Swipe left to permanently remove a request.</Text>
                <View style={styles.card}>
                  {denied.map((u, i) => (
                    <View key={u.id} style={i > 0 && styles.rowBorder}>
                      <SwipeableDeniedRow
                        user={u}
                        acting={acting === u.id}
                        onApprove={() => handleAction(u, "active")}
                        onDelete={() => handleDelete(u)}
                        COLORS={COLORS}
                        styles={styles}
                      />
                    </View>
                  ))}
                </View>
              </>
            ))}
          </>
        )}
      />
    </SafeAreaView>
  )
}

function makeStyles(COLORS: any) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.background },
    center: { flex: 1, justifyContent: "center", alignItems: "center" },
    header: {
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
    },
    title: { fontSize: 26, color: COLORS.text, fontFamily: "Sora_700Bold" },
    searchRow: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACING.sm, marginHorizontal: SPACING.md, marginBottom: SPACING.xs },
    searchInput: { flex: 1, height: 40, fontSize: 14, color: COLORS.text },
    tabs: { flexDirection: "row", gap: SPACING.sm, marginHorizontal: SPACING.md, marginTop: SPACING.xs, marginBottom: SPACING.sm },
    tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
    tabActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
    tabText: { fontSize: 14, fontWeight: "700", color: COLORS.textMuted },
    tabTextActive: { color: COLORS.text },
    tabCount: { minWidth: 22, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 99, backgroundColor: COLORS.border, alignItems: "center" },
    tabCountActive: { backgroundColor: COLORS.primary },
    tabCountText: { fontSize: 12, fontWeight: "800", color: COLORS.textMuted },
    content: { padding: SPACING.md, paddingBottom: SPACING.xl },
    sectionHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: SPACING.sm },
    sectionTitle: { fontSize: 14, fontWeight: "600", color: COLORS.text },
    emptyBox: {
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.md,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    emptyText: { fontSize: 13, color: COLORS.textMuted },
    card: {
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface,
      overflow: "hidden",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      padding: SPACING.md,
    },
    reqCard: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: SPACING.md, gap: SPACING.md },
    reqTop: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
    reqAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.pinkLight, alignItems: "center", justifyContent: "center" },
    reqAvatarText: { fontSize: 15, fontWeight: "700", color: COLORS.primary },
    reqName: { fontSize: 16, fontWeight: "700", color: COLORS.text, flexShrink: 1 },
    reqActions: { flexDirection: "row", gap: SPACING.sm },
    reqBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 11, borderRadius: RADIUS.sm },
    newChip: { backgroundColor: COLORS.primary, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2 },
    newChipText: { fontSize: 10, fontWeight: "800", color: "#fff", letterSpacing: 0.5 },
    rowBorder: { borderTopWidth: 1, borderTopColor: COLORS.border },
    name: { fontSize: 14, fontWeight: "600", color: COLORS.text },
    email: { fontSize: 13, color: COLORS.textMuted, marginTop: 1 },
    meta: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
    actions: { flexDirection: "row", gap: 8, flexShrink: 0 },
    btn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.sm,
      minWidth: 70,
      justifyContent: "center",
    },
    btnDeny: { borderWidth: 1, borderColor: COLORS.red ?? "#ef4444" },
    btnApprove: { backgroundColor: COLORS.primary },
    btnOutline: { borderWidth: 1, borderColor: COLORS.border },
    btnText: { fontSize: 13, fontWeight: "600" },
    chipPrepmaster: {
      backgroundColor: "#1d4ed820",
      borderRadius: 99,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    chipTextPrepmaster: { fontSize: 11, fontWeight: "700", color: "#3b82f6" },
    chipMember: {
      backgroundColor: COLORS.border,
      borderRadius: 99,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    chipTextMember: { fontSize: 11, fontWeight: "700", color: COLORS.textMuted },
    swipeHint: { fontSize: 11, color: COLORS.textMuted, marginBottom: SPACING.xs },
    swipeDeleteAction: {
      position: "absolute",
      top: 0, bottom: 0, right: 0,
      width: 90,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: COLORS.red ?? "#ef4444",
    },
    swipeDeleteText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  })
}
