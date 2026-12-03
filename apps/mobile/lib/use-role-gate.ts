import { useEffect, useState } from "react"
import { useRouter } from "expo-router"
import { authClient } from "@/lib/auth-client"
import { API_BASE } from "@/lib/config"

// True only once the server has confirmed this account may see the view. Layouts must render
// nothing from the view until then, or it flashes up for people who aren't allowed in.
export function useRoleGate(roles: string[]) {
  const router = useRouter()
  const [allowed, setAllowed] = useState(false)
  useEffect(() => {
    let gone = false
    const check = async (retrying: boolean) => {
      const { data } = await authClient.$fetch(`${API_BASE}/api/me`).catch(() => ({ data: null }))
      if (gone) return
      const role = (data as { role?: string } | null)?.role
      if (role && roles.includes(role)) return setAllowed(true)
      // No answer: try once more, as the login can lag a moment behind a view switch
      if (!role && !retrying) return void setTimeout(() => check(true), 400)
      // "/" sends each account to its own view, or offers a retry if the server can't be reached
      router.replace("/")
    }
    check(false)
    return () => { gone = true }
  }, [])
  return allowed
}
