import { useEffect, useMemo, useState } from "react"
import { Modal, View, Text, StyleSheet, TouchableOpacity } from "react-native"
import * as SecureStore from "expo-secure-store"
import { Sparkles } from "lucide-react-native"
import { SPACING, RADIUS } from "@/constants/theme"
import { useTheme } from "@/lib/theme-context"
import { useTour, useTourTarget, TOUR_VERSION } from "@/lib/tour"
import type { TourRole } from "@/lib/tour"

export type { TourRole }
const SEEN_KEY = "whats-new-seen"

/** One-time prompt after an update offering the guided tour. */
export function WhatsNewHost({ role }: { role: TourRole }) {
  const { colors: COLORS } = useTheme()
  const styles = useMemo(() => makeStyles(COLORS), [COLORS])
  const { start } = useTour()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    SecureStore.getItemAsync(SEEN_KEY)
      .then((v) => {
        if (cancelled || v === TOUR_VERSION) return
        timer = setTimeout(() => { if (!cancelled) setVisible(true) }, 900)
      })
      .catch(() => {})
    return () => { cancelled = true; if (timer) clearTimeout(timer) }
  }, [])

  function dismiss() {
    setVisible(false)
    SecureStore.setItemAsync(SEEN_KEY, TOUR_VERSION).catch(() => {})
  }
  function begin() {
    setVisible(false)
    setTimeout(() => start(role), 250)
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={dismiss}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconWrap}><Sparkles size={30} color={COLORS.plum} /></View>
          <Text style={styles.title}>What's new</Text>
          <Text style={styles.body}>We've updated the app. Want a quick walkthrough that shows you exactly where everything lives?</Text>
          <TouchableOpacity style={styles.btn} onPress={begin} activeOpacity={0.85}>
            <Text style={styles.btnText}>Show me around</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={dismiss} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Text style={styles.later}>Maybe later</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  )
}

/** Row for the bottom of a Profile screen that replays the tour. */
export function WhatsNewRow({ role }: { role: TourRole }) {
  const { colors: COLORS } = useTheme()
  const styles = useMemo(() => makeStyles(COLORS), [COLORS])
  const { start } = useTour()
  const targetRef = useTourTarget(`tour-row-${role}`, `${role}-profile`)
  return (
    <View ref={targetRef} collapsable={false}>
      <TouchableOpacity style={styles.row} onPress={() => start(role)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Take the What's new tour">
        <Sparkles size={16} color={COLORS.plum} />
        <Text style={styles.rowText}>What's new · Take the tour</Text>
      </TouchableOpacity>
    </View>
  )
}

function makeStyles(COLORS: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: SPACING.lg },
    card: { width: "100%", maxWidth: 380, backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.lg, alignItems: "center", gap: SPACING.sm },
    iconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primaryLight, alignItems: "center", justifyContent: "center" },
    title: { fontSize: 22, color: COLORS.text, fontFamily: "Sora_700Bold" },
    body: { fontSize: 15, lineHeight: 22, color: COLORS.textSecondary, textAlign: "center", marginBottom: SPACING.sm },
    btn: { alignSelf: "stretch", backgroundColor: COLORS.primary, borderRadius: RADIUS.sm, paddingVertical: 14, alignItems: "center" },
    btnText: { color: "#fff", fontWeight: "800", fontSize: 16 },
    later: { fontSize: 14, fontWeight: "700", color: COLORS.textSecondary, marginTop: SPACING.sm },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, borderRadius: RADIUS.sm, padding: SPACING.md },
    rowText: { fontSize: 15, fontWeight: "600", color: COLORS.plum },
  })
}
