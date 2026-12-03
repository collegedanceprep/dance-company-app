"use client"

import { useState, useRef, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { LogOut, User } from "lucide-react"

export type AccountUser = { name: string; email: string; image?: string | null }

/** Profile circle with the account menu. */
export function AccountMenu({
  user,
  placement = "down",
  showName = false,
  profileHref,
}: {
  user: AccountUser
  /** "up" for a menu sitting at the bottom of a sidebar. */
  placement?: "down" | "up"
  showName?: boolean
  profileHref?: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  async function handleSignOut() {
    await authClient.signOut()
    router.push("/")
    router.refresh()
  }

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

  const trigger = (
    <Avatar className="size-9">
      {user.image ? <AvatarImage src={user.image} alt="" /> : null}
      <AvatarFallback>{initials || "?"}</AvatarFallback>
    </Avatar>
  )

  return (
    <div className={cn("relative", showName && "w-full")} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex cursor-pointer items-center gap-2.5 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          showName ? "w-full rounded-lg p-1.5 text-left hover:bg-muted" : "rounded-full",
        )}
        aria-label="Account menu"
        aria-expanded={open}
      >
        {trigger}
        {showName && <span className="min-w-0 flex-1 truncate text-sm font-medium">{user.name}</span>}
      </button>

      {open && (
        <div className={cn("absolute z-50 w-56 rounded-lg border bg-background shadow-lg", placement === "up" ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2")}>
          <div className="border-b px-3 py-2">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <div className="p-1">
            {profileHref && (
              <Link href={profileHref} onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-muted">
                <User className="size-4 text-muted-foreground" />
                Profile
              </Link>
            )}
            <button
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
            >
              <LogOut className="size-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
