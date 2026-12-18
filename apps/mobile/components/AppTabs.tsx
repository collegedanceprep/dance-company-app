import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router"
import { NativeTabs } from "expo-router/unstable-native-tabs"
import type { ComponentProps } from "react"
import { promoActive } from "@cdp/core"
import { useTheme } from "@/lib/theme-context"

type IconProps = ComponentProps<typeof NativeTabs.Trigger.Icon>

// Christmas tab icons, shown only while the sale runs; the normal ones return by themselves.
const FESTIVE = {
  home: require("@/assets/festive/home.png"),
  profile: require("@/assets/festive/profile.png"),
  members: require("@/assets/festive/members.png"),
  star: require("@/assets/festive/star.png"),
  wreath: require("@/assets/festive/wreath.png"),
  clock: require("@/assets/festive/clock.png"),
  inbox: require("@/assets/festive/inbox.png"),
  plans: require("@/assets/festive/plans.png"),
  calendar: require("@/assets/festive/calendar.png"),
}

export type AppTab = {
  festive?: keyof typeof FESTIVE
  name: string
  label: string
  sf: Extract<IconProps, { sf?: unknown }>["sf"]
  md: Extract<IconProps, { md?: unknown }>["md"]
  badge?: number
}

// The bottom bar for all three views. It's the native one, so iOS 26 gives it Liquid Glass.
export function AppTabs({ tabs }: { tabs: AppTab[] }) {
  const { colors: COLORS, isDark } = useTheme()
  const base = isDark ? DarkTheme : DefaultTheme
  return (
    // The app has its own light/dark setting, so tell the native bar which one is in use.
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: COLORS.background } }}>
      <NativeTabs
        tintColor={COLORS.primary}
        iconColor={{ default: COLORS.textMuted, selected: COLORS.primary }}
        labelStyle={{ color: COLORS.textMuted }}
        badgeBackgroundColor={COLORS.primary}
        backgroundColor={COLORS.background}
      >
        {tabs.map((t) => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
            {t.festive && promoActive()
              ? <NativeTabs.Trigger.Icon src={FESTIVE[t.festive]} renderingMode="original" />
              : <NativeTabs.Trigger.Icon sf={t.sf} md={t.md} />}
            {t.badge ? <NativeTabs.Trigger.Badge>{t.badge > 9 ? "9+" : String(t.badge)}</NativeTabs.Trigger.Badge> : null}
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </ThemeProvider>
  )
}
