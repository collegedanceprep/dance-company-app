import { Stack } from "expo-router"
import { CdpLoader } from "@/components/CdpLoader"
import { useRoleGate } from "@/lib/use-role-gate"

// The tabs, plus the booking flow, which opens on top of them and isn't a tab itself.
export default function MemberLayout() {
  // PrepMasters must never see the member side (it has Plans and pricing), not even for a moment,
  // so nothing is drawn until the server has confirmed the account.
  const allowed = useRoleGate(["dancer", "admin"])
  if (!allowed) return <CdpLoader />

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="book" />
    </Stack>
  )
}
