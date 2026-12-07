"use client"

import { usePathname } from "next/navigation"
import { House, Clock, CalendarPlus, Inbox, User, BookOpen, Users, ClipboardList, CalendarCheck, UserCheck, Mail } from "lucide-react"
import { SidebarShell, type ShellUser } from "@/components/app-sidebar"

const BASE_LINKS = [
  { href: "/portal", label: "Dashboard", icon: House },
  { href: "/portal/book", label: "Book session", icon: CalendarPlus },
  { href: "/portal/availability", label: "Availability", icon: Clock },
  { href: "/portal/inbox", label: "Inbox", icon: Inbox },
  { href: "/portal/profile", label: "Profile", icon: User },
  { href: "/portal/onboarding", label: "Onboarding", icon: BookOpen },
]

const RD_LINK = { href: "/portal/my-prep-masters", label: "My PrepMasters", icon: Users }
const OPS_LINK = { href: "/portal/ops-management", label: "Ops Management", icon: ClipboardList }

const SEND_EMAIL_LINK = { href: "/portal/send-email", label: "Send email", icon: Mail }

const SCHEDULER_LINK = { href: "/portal/book-for-dancers", label: "Book for dancers", icon: CalendarCheck }

const APPROVALS_LINK = { href: "/portal/approvals", label: "Approvals", icon: UserCheck }

type Props = { isRD?: boolean; isOps?: boolean; opsOnly?: boolean; isScheduler?: boolean; isApprover?: boolean }

function portalLinks({ isRD, isOps, opsOnly, isScheduler, isApprover }: Props) {
  // A person who has ops access but isn't an admin or PrepMaster only makes
  // sense of the Ops Management tab — the booking/schedule tabs are for
  // PrepMasters managing their own sessions.
  const links = opsOnly
    ? [...(isOps ? [OPS_LINK, SEND_EMAIL_LINK] : []), ...(isScheduler ? [SCHEDULER_LINK] : []), ...(isApprover ? [APPROVALS_LINK] : [])]
    : [
        BASE_LINKS[0],
        ...(isRD ? [RD_LINK] : []),
        ...(isOps ? [OPS_LINK, SEND_EMAIL_LINK] : []),
        ...(isScheduler ? [SCHEDULER_LINK] : []),
        ...(isApprover ? [APPROVALS_LINK] : []),
        ...BASE_LINKS.slice(1),
      ]

  return links
}

export function PortalShell({ access, children, ...shell }: ShellUser & { access: Props; children: React.ReactNode }) {
  const pathname = usePathname()
  const items = portalLinks(access).map((link) => ({ ...link, active: pathname === link.href }))
  return <SidebarShell {...shell} items={items}>{children}</SidebarShell>
}
