import { useEffect, useState } from "react"
import { API_BASE } from "@/lib/config"
import { usePathname } from "expo-router"
import { AppTabs } from "@/components/AppTabs"
import { authClient } from "@/lib/auth-client"
import { WhatsNewHost } from "@/components/WhatsNewTour"

// Same standard tab bar as the admin and PrepMaster views.
export default function MemberTabsLayout() {
  const pathname = usePathname()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    authClient.$fetch(`${API_BASE}/api/notifications`).then(({ data }: any) => {
      if (data?.notifications) setUnread(data.notifications.filter((n: any) => !n.read).length)
    }).catch(() => {})
  }, [pathname])

  return (
    <>
      <AppTabs tabs={[
        { name: "index", festive: "home", label: "Home", sf: { default: "house", selected: "house.fill" }, md: "home" },
        { name: "inbox", festive: "inbox", label: "Inbox", sf: { default: "tray", selected: "tray.fill" }, md: "inbox", badge: unread },
        { name: "bookings", festive: "calendar", label: "Bookings", sf: { default: "calendar", selected: "calendar" }, md: "calendar_month" },
        { name: "plans", festive: "plans", label: "Plans", sf: { default: "shippingbox", selected: "shippingbox.fill" }, md: "inventory_2" },
        { name: "profile", festive: "profile", label: "Profile", sf: { default: "person.crop.circle", selected: "person.crop.circle.fill" }, md: "account_circle" },
      ]} />
      <WhatsNewHost role="member" />
    </>
  )
}
