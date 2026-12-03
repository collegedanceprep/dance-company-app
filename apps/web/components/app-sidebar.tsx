"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Globe, Menu, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { BrandLogo } from "@/components/brand-logo"
import { AccountMenu, type AccountUser } from "@/components/account-menu"
import { ViewSwitcher, type AppView } from "@/components/view-switcher"
import { getUnreadCount } from "@/app/actions/notifications"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"

const PINNED_KEY = "sidebar-pinned"

export type SidebarItem = {
  href: string
  label: string
  icon: LucideIcon
  active: boolean
  /** Swap the view in place (no history entry or scroll jump). */
  inPlace?: boolean
  /** Unread count shown on the item. */
  badge?: number
}

export type ShellUser = {
  user: AccountUser
  /** Badge text when it differs from the view's name (e.g. "Scheduler"). */
  roleLabel?: string
  homeHref: string
  isAdmin?: boolean
  /** Unread notifications, shown on the Inbox item. */
  unreadCount?: number
  profileHref?: string
}

type ShellProps = ShellUser & { items: SidebarItem[] }

function Links({ items, collapsed, onNavigate }: { items: SidebarItem[]; collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon, active, inPlace, badge }) => (
        <Link
          key={href}
          href={href}
          replace={inPlace}
          scroll={!inPlace}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          aria-label={collapsed ? label : undefined}
          title={collapsed ? label : undefined}
          className={cn(
            "relative flex h-10 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
            collapsed && "justify-center px-0",
            active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Icon className="size-[18px] shrink-0" />
          {!collapsed && label}
          {!!badge && (
            <span className={cn("grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-primary-foreground", collapsed ? "absolute top-1 right-1" : "ml-auto")}>
              {badge > 9 ? "9+" : badge}
            </span>
          )}
        </Link>
      ))}
    </nav>
  )
}

const viewOf = (homeHref: string): AppView =>
  homeHref === "/admin" ? "admin" : homeHref === "/portal" ? "portal" : "member"

// lucide dropped its brand marks, so Instagram is drawn here in the same line style.
function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <path d="M17.5 6.5h.01" />
    </svg>
  )
}

const OUTSIDE_LINKS = [
  { href: "https://collegedanceprep.com", label: "CDP website", icon: Globe },
  { href: "https://instagram.com/collegedanceprep", label: "Instagram", icon: InstagramIcon },
]

function OutsideLinks({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-t pt-3">
      {OUTSIDE_LINKS.map(({ href, label, icon: Icon }) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label} (opens in a new tab)`}
          title={collapsed ? label : undefined}
          className={cn("flex h-9 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", collapsed && "justify-center px-0")}
        >
          <Icon className="size-[18px] shrink-0" />
          {!collapsed && label}
        </a>
      ))}
    </div>
  )
}

/**
 * Left-docked navigation on tablets and up, holding the logo, links and account menu.
 * Rests as an icon rail and opens over the page on hover or keyboard focus.
 * The arrow keeps it open, and that choice is remembered.
 */
function Sidebar({ items, user, roleLabel, homeHref, isAdmin, profileHref }: ShellProps) {
  const [pinned, setPinned] = useState(false)
  const [peek, setPeek] = useState(false)
  useEffect(() => {
    try { setPinned(localStorage.getItem(PINNED_KEY) === "1") } catch {}
  }, [])

  function toggle() {
    setPinned(!pinned)
    setPeek(false)
    try { localStorage.setItem(PINNED_KEY, pinned ? "0" : "1") } catch {}
  }

  const collapsed = !pinned && !peek
  const Arrow = pinned ? ChevronLeft : ChevronRight
  return (
    // The outer box reserves the space, so peeking never shifts the page.
    <div className={cn("sticky top-0 z-40 hidden h-dvh shrink-0 transition-[width] duration-200 md:block", pinned ? "w-60" : "w-[72px]")}>
      <aside
        onMouseEnter={() => setPeek(true)}
        onMouseLeave={() => setPeek(false)}
        onFocus={(e) => { if (e.target.matches(":focus-visible")) setPeek(true) }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPeek(false) }}
        className={cn(
          "absolute inset-y-0 left-0 flex flex-col gap-4 border-r p-3 backdrop-blur-xl transition-[width] duration-200",
          peek && !pinned ? "bg-card" : "bg-card/60",
          collapsed ? "w-[72px]" : "w-60",
          peek && !pinned && "shadow-2xl shadow-black/30",
        )}
      >
        <div aria-hidden="true" className="sidebar-gradient" />
        <div className="relative flex min-h-[108px] shrink-0 flex-col items-center justify-end gap-2">
          {!collapsed && (
            <button
              type="button"
              onClick={toggle}
              aria-pressed={pinned}
              aria-label={pinned ? "Collapse sidebar" : "Keep sidebar open"}
              title={pinned ? "Collapse sidebar" : "Keep sidebar open"}
              className="absolute right-0 top-0 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Arrow className="size-4" />
            </button>
          )}
          <Link href={homeHref} aria-label="College Dance Prep home">
            <BrandLogo showText={!collapsed} className={cn("liquid-logo", collapsed && "[&>span]:text-xl")} />
          </Link>
          <ViewSwitcher current={viewOf(homeHref)} label={roleLabel} canSwitch={isAdmin} iconOnly={collapsed} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <Links items={items} collapsed={collapsed} />
        </div>
        <OutsideLinks collapsed={collapsed} />
        <div className={cn("flex border-t pt-3", collapsed && "justify-center")}>
          <AccountMenu user={user} profileHref={profileHref} placement="up" showName={!collapsed} />
        </div>
      </aside>
    </div>
  )
}

/** Phones have no room for a sidebar: a slim bar opens the same links in a drawer. */
function MobileBar({ items, user, roleLabel, homeHref, isAdmin, profileHref }: ShellProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="sticky top-0 z-40 flex items-center gap-3 border-b bg-background/80 px-4 py-2 backdrop-blur-md md:hidden">
      <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="-ml-2 rounded-lg p-2 hover:bg-muted">
        <Menu className="size-5" />
      </button>
      <Link href={homeHref} aria-label="College Dance Prep home" className="mr-auto">
        <BrandLogo showText={false} />
      </Link>
      <ViewSwitcher current={viewOf(homeHref)} label={roleLabel} canSwitch={isAdmin} floating />
      <AccountMenu user={user} profileHref={profileHref} />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="isolate gap-3 overflow-y-auto p-3">
          <div aria-hidden="true" className="sidebar-gradient" />
          <SheetHeader className="px-3 py-2"><SheetTitle>Menu</SheetTitle></SheetHeader>
          <Links items={items} onNavigate={() => setOpen(false)} />
          <div className="mt-auto">
            <OutsideLinks />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

/** Page frame used by every signed-in area: sidebar (or phone bar) beside the content. */
export function SidebarShell({ children, unreadCount = 0, ...rest }: ShellProps & { children: React.ReactNode }) {
  const [unread, setUnread] = useState(unreadCount)
  useEffect(() => setUnread(unreadCount), [unreadCount])
  // The inbox announces when items are read or unread.
  useEffect(() => {
    const refresh = () => { getUnreadCount().then(setUnread) }
    window.addEventListener("notifications-updated", refresh)
    return () => window.removeEventListener("notifications-updated", refresh)
  }, [])
  const props = { ...rest, items: rest.items.map((item) => item.label === "Inbox" ? { ...item, badge: unread } : item) }

  return (
    <div className="flex min-h-screen items-start">
      <Sidebar {...props} />
      <div className="min-w-0 flex-1">
        <MobileBar {...props} />
        {children}
      </div>
    </div>
  )
}
