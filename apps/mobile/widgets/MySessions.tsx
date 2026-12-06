import { HStack, Link, Spacer, Text, VStack } from "@expo/ui/swift-ui"
import { background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, padding, widgetURL } from "@expo/ui/swift-ui/modifiers"
import { createWidget, type WidgetEnvironment } from "expo-widgets"

export type WidgetSession = { id: string; start: number; day: string; time: string; name: string; pending: boolean }
export type MySessionsProps = {
  signedIn: boolean
  sessions: WidgetSession[]
  role?: "dancer" | "prepMaster" | "admin"
  // PrepMasters only: start time of every request awaiting a reply, including ones past the listed sessions
  pendingStarts?: number[]
}

// A widget runs on its own: everything it uses has to be declared inside this function.
function MySessions(props: MySessionsProps, env: WidgetEnvironment) {
  "widget"
  const pink = "#f53fa3"
  const white = "#f4f2f8"
  const muted = "#a39db3"
  const amber = "#fbbf24"
  const small = env.widgetFamily === "systemSmall"
  const limit = env.widgetFamily === "systemLarge" ? 5 : small ? 1 : 2
  const now = env.date.getTime()
  const upcoming = (props.sessions || []).filter((s) => s.start > now).slice(0, limit)
  const isPrepMaster = props.signedIn && props.role === "prepMaster"
  const isMember = props.signedIn && props.role === "dancer"
  const isAdmin = props.signedIn && props.role === "admin"
  const empty = isAdmin ? "Open the app" : props.signedIn ? "No bookings coming up" : "Open the app to sign in"
  const waiting = isPrepMaster ? (props.pendingStarts || []).filter((t) => t > now).length : 0
  const waitingLabel = waiting === 1 ? "1 request" : waiting + " requests"
  // Only known members are sent to member screens. Anyone else opens at "/", which picks their own view.
  const home = isPrepMaster ? "cdp:///portal" : isMember ? "cdp:///member/bookings" : "cdp:///"

  const button = (label: string, url: string, filled: boolean) => (
    <Link destination={url}>
      <Text modifiers={[font({ size: 12, weight: "bold" }), foregroundStyle(filled ? "#ffffff" : pink), frame({ maxWidth: 1000 }), padding({ vertical: 7 }), background(filled ? pink : "#2a1a33"), cornerRadius(14)]}>{label}</Text>
    </Link>
  )

  return (
    <VStack alignment="leading" spacing={6} modifiers={[frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }), containerBackground("#14101f", "widget"), widgetURL(home)]}>
      <HStack spacing={8}>
        <Text modifiers={[font({ size: 11, weight: "heavy" }), foregroundStyle(pink)]}>{small ? "NEXT BOOKING" : "MY BOOKINGS"}</Text>
        <Spacer />
        {!small && waiting > 0 ? (
          <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle(amber)]}>{waitingLabel + " waiting"}</Text>
        ) : null}
      </HStack>
      {upcoming.length === 0 ? (
        <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>{empty}</Text>
      ) : (
        // The list needs its own stack: a list mixed in with other children is not drawn
        <VStack alignment="leading" spacing={6}>
        {upcoming.map((s) =>
          small ? (
            <VStack key={s.id} alignment="leading" spacing={2}>
              <Text modifiers={[font({ size: 17, weight: "bold" }), foregroundStyle(white), lineLimit(1)]}>{s.day}</Text>
              <Text modifiers={[font({ size: 13 }), foregroundStyle(white), lineLimit(1)]}>{s.time}</Text>
              <Text modifiers={[font({ size: 13 }), foregroundStyle(muted), lineLimit(1)]}>{s.name}</Text>
              {s.pending && waiting === 0 ? <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle(amber)]}>Pending</Text> : null}
            </VStack>
          ) : (
            <HStack key={s.id} spacing={8}>
              <VStack alignment="leading" spacing={1}>
                <Text modifiers={[font({ size: 14, weight: "semibold" }), foregroundStyle(white), lineLimit(1)]}>{s.name}</Text>
                <Text modifiers={[font({ size: 11 }), foregroundStyle(muted), lineLimit(1)]}>{s.day + " · " + s.time}</Text>
              </VStack>
              <Spacer />
              <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle(s.pending ? amber : pink)]}>{s.pending ? "Pending" : "Confirmed"}</Text>
            </HStack>
          ),
        )}
        </VStack>
      )}
      <Spacer />
      {small && waiting > 0 ? (
        <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle(amber)]}>{waitingLabel + " waiting"}</Text>
      ) : null}
      {/* Small widgets allow only one tap target, so the buttons are for the larger sizes */}
      {/* Replies happen in the app, so nothing is confirmed or declined by an accidental tap */}
      {!small && isPrepMaster ? button(waiting > 0 ? "Reply to " + waitingLabel : "Open Dashboard", home, true) : null}
      {!small && isMember ? (
        <HStack spacing={8}>
          {button("Book a session", "cdp:///member/book", true)}
          {button("Add a goal", "cdp:///member/profile?addGoal=1", false)}
        </HStack>
      ) : null}
    </VStack>
  )
}

export default createWidget("MySessions", MySessions)
