import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode, RefObject } from "react"
import { Modal, View, Text, StyleSheet, TouchableOpacity, useWindowDimensions, ActivityIndicator } from "react-native"
import type { ScrollView } from "react-native"
import { useRouter, usePathname } from "expo-router"
import * as SecureStore from "expo-secure-store"
import { SPACING, RADIUS } from "@/constants/theme"
import { useTheme } from "@/lib/theme-context"

/** Bump to show the intro prompt again after the next release. */
export const TOUR_VERSION = "4.1.0"
const SEEN_KEY = "whats-new-seen"

export type TourRole = "member" | "portal"
type Step = { route: string; tab?: string; target?: string; title: string; body: string }

const MEMBER_STEPS: Step[] = [
  { route: "/member", title: "A fresh look", body: "There's a new glass bar along the bottom, easier-to-read headings and a cleaner light mode." },
  { route: "/member/bookings", target: "member-bookings", title: "List or calendar", body: "Switch between a list of your bookings and a calendar view up here." },
  { route: "/member/profile", target: "member-photo", title: "Your profile photo", body: "Tap your picture to take a new photo or choose one from your library. You can remove it there too." },
  { route: "/member/profile", target: "member-contact", title: "Your contact card", body: "Email, phone and parent email now live in one tidy card. Tap the phone field to edit it." },
  { route: "/member/profile", target: "member-goals", title: "Goals as tiles", body: "Swipe through your training goals. Tap a goal's icon to choose an emoji, and use the plus tile to add one." },
  { route: "/member/profile", target: "member-dream", title: "Dream schools", body: "Pick every school you're aiming for. Search by name and they appear here with their logos." },
  { route: "/member/profile", target: "tour-row-member", title: "Replay anytime", body: "Tap here whenever you want to see this tour again." },
]

const PORTAL_STEPS: Step[] = [
  { route: "/portal", tab: "list", target: "portal-tabs", title: "A new dashboard", body: "Switch between Overview, Calendar and History up here." },
  { route: "/portal", tab: "list", target: "portal-month", title: "Your month at a glance", body: "Pending, confirmed, completed and cancelled bookings. Tap a tile to see them, or use the arrows to change month." },
  { route: "/portal", tab: "list", target: "portal-today", title: "Today's schedule", body: "Everything on today, with open requests to reply to. Turn on Show Calendar Events to see your other plans too." },
  { route: "/portal", tab: "list", target: "portal-upcoming", title: "Upcoming sessions", body: "Your next sessions by date, with each one's length. Tap a row for details and actions." },
  { route: "/portal", tab: "calendar", target: "portal-calendar", title: "Calendar", body: "See your sessions by day or month, including how long each one is." },
  { route: "/portal", tab: "history", target: "portal-history", title: "Your history", body: "Completed sessions by length and by month. Tap a length or a bar to filter." },
  { route: "/portal/profile", target: "portal-photo", title: "Your profile photo", body: "Tap your picture to take or choose a photo. Dancers see it when they book with you." },
  { route: "/portal/profile", target: "portal-contact", title: "Your contact card", body: "Email, phone and address are together in one card. Phone and address save with a tap." },
  { route: "/portal/profile", target: "portal-reports", title: "Who you report to", body: "Your regional director is now listed here on your profile." },
  { route: "/portal/profile", target: "portal-university", title: "My university", body: "Tap this tile to pick your university from a grid of logos, or search by name." },
  { route: "/portal/profile", target: "tour-row-portal", title: "Replay anytime", body: "Tap here whenever you want to see this tour again." },
]

const STEPS: Record<TourRole, Step[]> = { member: MEMBER_STEPS, portal: PORTAL_STEPS }

type Rect = { x: number; y: number; w: number; h: number }
type Target = { ref: RefObject<View | null>; scrollKey?: string }
const targets = new Map<string, Target>()
const scrollers = new Map<string, RefObject<ScrollView | null>>()

let showTab: ((tab: string) => void) | null = null

/** Let the tour switch a screen's in-page tabs (the PrepMaster dashboard). */
export function useTourTabs(set: (tab: string) => void) {
  useEffect(() => {
    showTab = set
    return () => { if (showTab === set) showTab = null }
  }, [set])
}

/** Attach the returned ref to a View (with collapsable={false}) to make it a tour stop. */
export function useTourTarget(id: string, scrollKey?: string) {
  const ref = useRef<View>(null)
  useEffect(() => {
    targets.set(id, { ref, scrollKey })
    return () => { if (targets.get(id)?.ref === ref) targets.delete(id) }
  }, [id, scrollKey])
  return ref
}

/** Register the screen's vertical ScrollView so the tour can scroll targets into view. */
export function useTourScroller(key: string, ref: RefObject<ScrollView | null>) {
  useEffect(() => {
    scrollers.set(key, ref)
    return () => { if (scrollers.get(key) === ref) scrollers.delete(key) }
  }, [key, ref])
}

type Ctx = { start: (role: TourRole) => void }
const TourContext = createContext<Ctx>({ start: () => {} })
export const useTour = () => useContext(TourContext)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function measureWindow(view: View): Promise<Rect | null> {
  return new Promise((resolve) => view.measureInWindow((x, y, w, h) => resolve(w > 0 && h > 0 ? { x, y, w, h } : null)))
}

export function TourProvider({ children }: { children: ReactNode }) {
  const { colors: COLORS } = useTheme()
  const styles = useMemo(() => makeStyles(COLORS), [COLORS])
  const router = useRouter()
  const pathname = usePathname()
  const pathRef = useRef(pathname)
  pathRef.current = pathname
  const { width: W, height: H } = useWindowDimensions()

  const [role, setRole] = useState<TourRole | null>(null)
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [loading, setLoading] = useState(false)
  const originRef = useRef<string | null>(null)
  const runId = useRef(0)

  const steps = role ? STEPS[role] : []
  const step = steps[index]

  const start = useCallback((r: TourRole) => {
    originRef.current = pathRef.current
    setIndex(0); setRect(null); setRole(r)
  }, [])

  const finish = useCallback(() => {
    runId.current++
    const r = role
    setRole(null); setRect(null)
    showTab?.("list")
    SecureStore.setItemAsync(SEEN_KEY, TOUR_VERSION).catch(() => {})
    // Go back to the view the tour was started from.
    if (r && originRef.current && !pathRef.current.startsWith(originRef.current.split("/").slice(0, 2).join("/"))) router.navigate(originRef.current as any)
  }, [role, router])

  // Navigate to the step's screen, scroll the target into view, then measure it.
  useEffect(() => {
    if (!role || !step) return
    const id = ++runId.current
    const alive = () => runId.current === id
    setRect(null); setLoading(true)
    ;(async () => {
      if (pathRef.current !== step.route) {
        router.navigate(step.route as any)
        await sleep(450)
      }
      if (step.tab) {
        for (let i = 0; i < 30 && !showTab && alive(); i++) await sleep(100)
        showTab?.(step.tab)
        await sleep(250)
      }
      if (!step.target) { if (alive()) setLoading(false); return }
      let t: Target | undefined
      for (let i = 0; i < 30 && alive(); i++) {
        t = targets.get(step.target)
        if (t?.ref.current) break
        await sleep(100)
      }
      if (!alive()) return
      const view = t?.ref.current
      if (!view) { setLoading(false); return }
      // scroll the target into view if its screen has a registered ScrollView
      const sc = t?.scrollKey ? scrollers.get(t.scrollKey)?.current : null
      const inner = (sc as any)?.getInnerViewRef?.()
      if (sc && inner) {
        await new Promise<void>((resolve) => {
          view.measureLayout(inner, (_x, y, _w, h) => {
            const top = Math.max(0, y - Math.max(120, (H - h) / 2 - 60))
            sc.scrollTo({ y: top, animated: true })
            resolve()
          }, () => resolve())
        })
        await sleep(550)
      } else {
        await sleep(300)
      }
      let r: Rect | null = null
      for (let i = 0; i < 6 && alive(); i++) {
        r = await measureWindow(view)
        if (r) break
        await sleep(150)
      }
      if (!alive()) return
      setRect(r); setLoading(false)
    })()
  }, [role, index])

  const last = index === steps.length - 1
  const pad = 8
  const hole = rect ? { x: Math.max(0, rect.x - pad), y: Math.max(0, rect.y - pad), w: Math.min(W, rect.w + pad * 2), h: rect.h + pad * 2 } : null

  const CARD_H = 190
  let cardPos: any = { top: Math.max(60, (H - CARD_H) / 2) }
  if (hole) {
    const below = H - (hole.y + hole.h)
    const above = hole.y
    if (below >= CARD_H + 24 || below >= above) cardPos = { top: Math.min(hole.y + hole.h + 12, H - CARD_H - 40) }
    else cardPos = { bottom: H - hole.y + 12 }
  }

  return (
    <TourContext.Provider value={{ start }}>
      {children}
      <Modal visible={!!role && !!step} transparent animationType="fade" statusBarTranslucent onRequestClose={finish}>
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {hole ? (
            <>
              <View style={[styles.dim, { top: 0, left: 0, right: 0, height: hole.y }]} />
              <View style={[styles.dim, { top: hole.y + hole.h, left: 0, right: 0, bottom: 0 }]} />
              <View style={[styles.dim, { top: hole.y, left: 0, width: hole.x, height: hole.h }]} />
              <View style={[styles.dim, { top: hole.y, left: hole.x + hole.w, right: 0, height: hole.h }]} />
              <View pointerEvents="none" style={[styles.ring, { top: hole.y, left: hole.x, width: hole.w, height: hole.h }]} />
            </>
          ) : (
            <View style={[styles.dim, StyleSheet.absoluteFill]} />
          )}
          {loading && !hole && <View style={styles.loader} pointerEvents="none"><ActivityIndicator color="#fff" /></View>}
          {step && !loading && (
            <View style={[styles.card, cardPos]}>
              <View style={styles.cardTop}>
                <Text style={styles.count}>{index + 1} of {steps.length}</Text>
                {!last && (
                  <TouchableOpacity onPress={finish} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Skip tour">
                    <Text style={styles.skip}>Skip</Text>
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.title}>{step.title}</Text>
              <Text style={styles.body}>{step.body}</Text>
              <View style={styles.btnRow}>
                {index > 0 && (
                  <TouchableOpacity style={styles.backBtn} onPress={() => setIndex(index - 1)} activeOpacity={0.8}>
                    <Text style={styles.backText}>Back</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.nextBtn} onPress={() => (last ? finish() : setIndex(index + 1))} activeOpacity={0.85}>
                  <Text style={styles.nextText}>{last ? "Done" : "Next"}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </TourContext.Provider>
  )
}

function makeStyles(COLORS: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    dim: { position: "absolute", backgroundColor: "rgba(0,0,0,0.74)" },
    ring: { position: "absolute", borderRadius: RADIUS.md + 4, borderWidth: 2, borderColor: COLORS.primary },
    loader: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
    card: { position: "absolute", left: SPACING.md, right: SPACING.md, backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md, gap: 6 },
    cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    count: { fontSize: 12, fontWeight: "800", color: COLORS.plum, textTransform: "uppercase", letterSpacing: 0.6 },
    skip: { fontSize: 14, fontWeight: "700", color: COLORS.textSecondary },
    title: { fontSize: 18, color: COLORS.text, fontFamily: "Sora_700Bold" },
    body: { fontSize: 14, lineHeight: 20, color: COLORS.textSecondary },
    btnRow: { flexDirection: "row", gap: SPACING.sm, marginTop: SPACING.sm },
    backBtn: { paddingVertical: 12, paddingHorizontal: SPACING.lg, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
    backText: { fontSize: 15, fontWeight: "700", color: COLORS.textSecondary },
    nextBtn: { flex: 1, backgroundColor: COLORS.primary, borderRadius: RADIUS.sm, paddingVertical: 12, alignItems: "center" },
    nextText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  })
}
