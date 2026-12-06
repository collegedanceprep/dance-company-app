import { useState } from "react"
import { View, Text, TouchableOpacity, StyleSheet } from "react-native"
import { useRouter } from "expo-router"
import { ChevronDown, ChevronUp, Check, Crown, Users, ShieldCheck } from "lucide-react-native"
import { SPACING, RADIUS } from "@/constants/theme"
import { useColors } from "@/lib/theme-context"

export type AppView = "admin" | "member" | "portal"

const VIEWS: Record<AppView, { label: string; href: string; Icon: any }> = {
  admin: { label: "Admin", href: "/admin", Icon: Crown },
  member: { label: "Member", href: "/member", Icon: Users },
  portal: { label: "PrepMaster", href: "/portal", Icon: ShieldCheck },
}

/**
 * Role badge that doubles as a view switcher for admins: tap the pill to pick a view.
 * Everyone else (PrepMasters included) gets a plain badge that does nothing, because
 * PrepMasters must not reach the member side.
 */
export function ViewSwitcher({ current, actualRole, currentLabel }: {
  current: AppView
  actualRole: string | null
  currentLabel?: string
}) {
  const router = useRouter()
  const COLORS = useColors()
  const [open, setOpen] = useState(false)
  const styles = makeStyles(COLORS)

  const available: AppView[] = ["admin", "member", "portal"]
  const Current = VIEWS[current]
  const Chevron = open ? ChevronUp : ChevronDown

  // Also covers the moment before the role has loaded
  if (actualRole !== "admin") {
    return (
      <View style={styles.pill}>
        <Current.Icon size={12} color={COLORS.accent} />
        <Text style={styles.pillText}>{currentLabel ?? Current.label}</Text>
      </View>
    )
  }

  return (
    <View style={styles.wrap}>
      <TouchableOpacity style={styles.pill} onPress={() => setOpen((o) => !o)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Switch view" accessibilityState={{ expanded: open }}>
        <Current.Icon size={12} color={COLORS.accent} />
        <Text style={styles.pillText}>{currentLabel ?? Current.label}</Text>
        <Chevron size={14} color={COLORS.accent} />
      </TouchableOpacity>
      {open && (
        <View style={styles.menu}>
          <Text style={styles.menuHeader}>Switch view</Text>
          {available.map((v) => {
            const { label, href, Icon } = VIEWS[v]
            const active = v === current
            return (
              <TouchableOpacity
                key={v}
                style={styles.item}
                onPress={() => { setOpen(false); if (!active) router.replace(href as any) }}
                activeOpacity={0.7}
              >
                <Icon size={16} color={COLORS.accent} />
                <Text style={[styles.itemText, active && styles.itemTextActive]}>{label} view</Text>
                {active && <Check size={16} color={COLORS.accent} />}
              </TouchableOpacity>
            )
          })}
        </View>
      )}
    </View>
  )
}

function makeStyles(COLORS: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    wrap: { alignItems: "center" },
    pill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: COLORS.primaryLight, paddingLeft: 10, paddingRight: 8, paddingVertical: 5, borderRadius: RADIUS.full },
    pillText: { fontSize: 12, fontWeight: "700", color: COLORS.accent },
    menu: { marginTop: SPACING.sm, minWidth: 220, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingVertical: 4, overflow: "hidden" },
    menuHeader: { fontSize: 11, fontWeight: "700", color: COLORS.textMuted, textTransform: "uppercase", letterSpacing: 0.8, paddingHorizontal: SPACING.md, paddingTop: 8, paddingBottom: 4 },
    item: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, paddingHorizontal: SPACING.md, paddingVertical: 12 },
    itemText: { flex: 1, fontSize: 15, fontWeight: "600", color: COLORS.text },
    itemTextActive: { color: COLORS.accent },
  })
}
