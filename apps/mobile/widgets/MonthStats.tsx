import { HStack, Spacer, Text, VStack } from "@expo/ui/swift-ui"
import { background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, padding, widgetURL } from "@expo/ui/swift-ui/modifiers"
import { createWidget, type WidgetEnvironment } from "expo-widgets"

export type MonthStatsProps = {
  // null until a PrepMaster or admin dashboard has loaded; dancers never get past it
  role: "admin" | "prepMaster" | null
  month: string // "YYYY-MM" the counts belong to
  total: number
  pending: number
  confirmed: number
  completed: number
  cancelled: number
}

// A widget runs on its own: everything it uses has to be declared inside this function.
function MonthStats(props: MonthStatsProps, env: WidgetEnvironment) {
  "widget"
  const pink = "#f53fa3"
  const white = "#f4f2f8"
  const muted = "#a39db3"
  const small = env.widgetFamily === "systemSmall"
  const month = env.date.getFullYear() + "-" + ("0" + (env.date.getMonth() + 1)).slice(-2)
  const known = props.role === "admin" || props.role === "prepMaster"
  const current = known && props.month === month
  const home = props.role === "admin" ? "cdp:///admin" : props.role === "prepMaster" ? "cdp:///portal" : "cdp:///"
  const frameAll = [frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }), containerBackground("#14101f", "widget"), widgetURL(home)]

  const tile = (label: string, value: number, color: string) => (
    <VStack spacing={1} modifiers={[frame({ maxWidth: 1000 }), padding({ vertical: small ? 4 : 10 }), background("#231d33"), cornerRadius(10)]}>
      <Text modifiers={[font({ size: small ? 17 : 22, weight: "bold" }), foregroundStyle(color)]}>{String(value)}</Text>
      <Text modifiers={[font({ size: 8, weight: "bold" }), foregroundStyle(muted), lineLimit(1)]}>{label}</Text>
    </VStack>
  )

  if (!current) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={frameAll}>
        <Text modifiers={[font({ size: 11, weight: "heavy" }), foregroundStyle(pink)]}>DASHBOARD</Text>
        <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>{known ? "Open the app to update" : "For PrepMasters and admins. Open the app to load."}</Text>
        <Spacer />
      </VStack>
    )
  }

  const scope = (props.role === "admin" ? "All" : "Your") + " bookings this month"
  return (
    <VStack alignment="leading" spacing={small ? 4 : 8} modifiers={frameAll}>
      <HStack spacing={6}>
        <VStack alignment="leading" spacing={1}>
          <Text modifiers={[font({ size: small ? 12 : 15, weight: "bold" }), foregroundStyle(white), lineLimit(1)]}>Dashboard</Text>
          <Text modifiers={[font({ size: 10 }), foregroundStyle(muted), lineLimit(1)]}>{small ? "This month" : scope}</Text>
        </VStack>
        <Spacer />
        <Text modifiers={[font({ size: small ? 18 : 24, weight: "bold" }), foregroundStyle(white)]}>{String(props.total)}</Text>
      </HStack>
      <Spacer />
      {small ? (
        <VStack spacing={4}>
          <HStack spacing={4}>
            {tile("PENDING", props.pending, "#fbbf24")}
            {tile("CONFIRMED", props.confirmed, pink)}
          </HStack>
          <HStack spacing={4}>
            {tile("COMPLETED", props.completed, "#4ade80")}
            {tile("CANCELLED", props.cancelled, "#f87171")}
          </HStack>
        </VStack>
      ) : (
        <HStack spacing={6}>
          {tile("PENDING", props.pending, "#fbbf24")}
          {tile("CONFIRMED", props.confirmed, pink)}
          {tile("COMPLETED", props.completed, "#4ade80")}
          {tile("CANCELLED", props.cancelled, "#f87171")}
        </HStack>
      )}
    </VStack>
  )
}

export default createWidget("MonthStats", MonthStats)
