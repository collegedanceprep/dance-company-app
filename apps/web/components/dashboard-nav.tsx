"use client"

import { usePathname } from "next/navigation"
import { CircleUser, House, Inbox, Package, Star } from "lucide-react"
import { SidebarShell, type ShellUser } from "@/components/app-sidebar"

const links = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/dashboard/coaches", label: "PrepMasters", icon: Star },
  { href: "/dashboard/packages", label: "Packages", icon: Package },
  { href: "/dashboard/inbox", label: "Inbox", icon: Inbox },
  { href: "/dashboard/profile", label: "Profile", icon: CircleUser },
]

export function MemberShell({ children, ...shell }: Omit<ShellUser, "homeHref" | "roleLabel" | "profileHref"> & { children: React.ReactNode }) {
  const pathname = usePathname()
  const items = links.map((link) => ({
    ...link,
    active:
      link.href === "/dashboard"
        ? pathname === "/dashboard"
        : pathname.startsWith(link.href) ||
          // Booking a session is part of the PrepMasters flow.
          (link.href === "/dashboard/coaches" && pathname.startsWith("/book/")),
  }))
  return (
    <SidebarShell
      {...shell}
      items={items}
      homeHref="/dashboard"
      profileHref="/dashboard/profile"
    >
      {children}
    </SidebarShell>
  )
}
