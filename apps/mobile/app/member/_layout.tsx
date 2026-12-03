import { useEffect, useRef } from "react"
import { API_BASE } from "@/lib/config"
import { Stack, useRouter } from "expo-router"
import { authClient } from "@/lib/auth-client"

function RoleGuard() {
  const router = useRouter()
  const checked = useRef(false)
  useEffect(() => {
    if (checked.current) return
    checked.current = true
    authClient.$fetch(`${API_BASE}/api/me`).then(({ data }: any) => {
      const role = data?.role
      if (role && role === "prep_master") router.replace("/")
    }).catch(() => { /* network error — do not redirect */ })
  }, [])
  return null
}

// The tabs, plus the booking flow, which opens on top of them and isn't a tab itself.
export default function MemberLayout() {
  return (
    <>
      <RoleGuard />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="book" />
      </Stack>
    </>
  )
}
