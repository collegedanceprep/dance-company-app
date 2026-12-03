"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { CalendarPlus, CircleCheck, Inbox, LayoutGrid, Star, Users } from "lucide-react"
import { SidebarShell, type ShellUser } from "@/components/app-sidebar"

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "members", label: "Members", icon: Users },
  { id: "prep-masters", label: "PrepMasters", icon: Star },
  { id: "book", label: "Book Session", icon: CalendarPlus },
  { id: "approvals", label: "Approvals", icon: CircleCheck },
] as const

export function AdminShell({ children, ...shell }: ShellUser & { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const active = searchParams.get("tab") ?? "overview"

  const items = TABS.map((tab) => {
    const onAdminPage = pathname === "/admin"
    const params = new URLSearchParams(onAdminPage ? searchParams.toString() : "")
    params.set("tab", tab.id)
    return {
      href: `/admin?${params.toString()}`,
      label: tab.label,
      icon: tab.icon,
      active: onAdminPage && active === tab.id,
      inPlace: onAdminPage,
    }
  })

  const inbox = { href: "/admin/inbox", label: "Inbox", icon: Inbox, active: pathname === "/admin/inbox" }

  return <SidebarShell {...shell} items={[...items, inbox]}>{children}</SidebarShell>
}
