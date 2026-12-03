import { useEffect, useRef, useState } from "react"
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from "react-native"
import { useTheme } from "@/lib/theme-context"

const LETTERS = ["C", "D", "P"]
const STAGGER = 140
const HOP = 260

/** Full-screen loading indicator: "CDP" hopping one letter at a time. */
export function CdpLoader({ small = false }: { small?: boolean }) {
  const { colors: COLORS } = useTheme()
  const values = useRef(LETTERS.map(() => new Animated.Value(0))).current

  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined
    let cancelled = false
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return
      loop = Animated.loop(
        Animated.sequence([
          Animated.stagger(STAGGER, values.map((v) =>
            Animated.sequence([
              Animated.timing(v, { toValue: 1, duration: HOP, easing: Easing.out(Easing.quad), useNativeDriver: true }),
              Animated.timing(v, { toValue: 0, duration: HOP, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            ])
          )),
          Animated.delay(200),
        ])
      )
      loop.start()
    })
    return () => { cancelled = true; loop?.stop() }
  }, [values])

  // Screens differ in headers and safe areas, so the full-size loader measures itself
  // and moves to the middle of the screen: it sits in the same spot everywhere.
  const anchor = useRef<View>(null)
  const { height: screenHeight } = useWindowDimensions()
  const [offset, setOffset] = useState<number | null>(small ? 0 : null)
  const center = () => {
    if (small) return
    anchor.current?.measureInWindow((_x, y, _w, h) => setOffset(h ? screenHeight / 2 - (y + h / 2) : 0))
  }

  return (
    <View ref={anchor} onLayout={center} collapsable={false}>
    <View style={[styles.wrap, !small && styles.wrapFull, { opacity: offset === null ? 0 : 1, transform: [{ translateY: offset ?? 0 }] }]} accessible accessibilityRole="progressbar" accessibilityLabel="Loading">
      <View style={[styles.row, small && styles.rowSmall]}>
        {LETTERS.map((letter, i) => (
          <Animated.Text
            key={letter}
            allowFontScaling={false}
            style={[styles.letter, small && styles.letterSmall, { color: COLORS.primary, transform: [{ translateY: values[i].interpolate({ inputRange: [0, 1], outputRange: [0, small ? -7 : -18] }) }] }]}
          >
            {letter}
          </Animated.Text>
        ))}
      </View>
      <ActivityIndicator size="small" color={COLORS.primary} style={styles.wheel} />
    </View>
    </View>
  )
}

/**
 * Pull-to-refresh indicator: small hopping "CDP" with a tiny pink wheel under it.
 * Place it directly before the scrolling list; the list's RefreshControl hides its
 * own iOS wheel with `tintColor={pullTint(...)}`. Android keeps its native circle.
 */
export function PullRefreshBrand({ refreshing }: { refreshing: boolean }) {
  if (Platform.OS !== "ios" || !refreshing) return null
  return (
    <View style={styles.pullAnchor} pointerEvents="none">
      <View style={styles.pull}>
        <CdpLoader small />
      </View>
    </View>
  )
}

export const pullTint = (color: string) => (Platform.OS === "ios" ? "transparent" : color)

const styles = StyleSheet.create({
  wrap: { alignItems: "center" },
  // Balances the hop room above the letters, so what you see is what gets centered
  wrapFull: { paddingBottom: 26 },
  // Top padding leaves room for the hop so letters aren't clipped.
  row: { flexDirection: "row", gap: 4, paddingTop: 20, alignSelf: "center" },
  letter: { fontSize: 40, lineHeight: 50, fontFamily: "Sora_700Bold" },
  rowSmall: { gap: 2, paddingTop: 7 },
  letterSmall: { fontSize: 17, lineHeight: 22 },
  pullAnchor: { height: 0, zIndex: 10 },
  pull: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center" },
  wheel: { transform: [{ scale: 0.7 }] },
})
