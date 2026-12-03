"use client"

import { useState } from "react"
import { toast } from "sonner"
import { X } from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import { Section } from "@/components/profile-sections"

function useLinkGoogle() {
  const [linking, setLinking] = useState(false)
  async function link() {
    setLinking(true)
    try {
      await authClient.linkSocial({ provider: "google", callbackURL: window.location.href })
    } catch {
      toast.error("Could not connect Google account.")
      setLinking(false)
    }
  }
  return { linking, link }
}

/** Dismissible "link Google" banner, shown until the account is linked. */
export function GoogleNudge({ linked, storageKey }: { linked: boolean; storageKey: string }) {
  const { linking: googleLinking, link: handleConnectGoogle } = useLinkGoogle()
  const [nudgeDismissed, setNudgeDismissed] = useState(() => {
    try { return localStorage.getItem(storageKey) === "1" } catch { return false }
  })
  function dismissNudge() {
    try { localStorage.setItem(storageKey, "1") } catch {}
    setNudgeDismissed(true)
  }
  const googleLinked = linked
  return (
    <>
      {!googleLinked && !nudgeDismissed && (
        <div className="relative flex items-center gap-4 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
            <svg viewBox="0 0 24 24" className="size-5" fill="none">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">Sign in faster with Google</p>
            <p className="text-xs text-muted-foreground mt-0.5">Link your Google account to skip the password next time you log in.</p>
          </div>
          <Button size="sm" variant="secondary" onClick={handleConnectGoogle} disabled={googleLinking} type="button" className="shrink-0 text-xs font-semibold">
            {googleLinking ? "Connecting…" : "Link Google"}
          </Button>
          <button type="button" onClick={dismissNudge} className="absolute right-3 top-3 rounded p-0.5 text-muted-foreground/50 hover:text-muted-foreground transition-colors" aria-label="Dismiss">
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </>
  )
}

function Connected() {
  return <span className="flex items-center gap-2 text-sm"><span className="size-2 rounded-full bg-green-500" />Connected</span>
}

export function ConnectedAccounts({ isGoogleLinked: googleLinked, calendarConnected }: { isGoogleLinked: boolean; calendarConnected: boolean }) {
  const { linking: googleLinking, link: handleConnectGoogle } = useLinkGoogle()
  const [calendarOn, setCalendarOn] = useState(calendarConnected)
  const [disconnecting, setDisconnecting] = useState(false)

  async function disconnectCalendar() {
    if (!window.confirm("Disconnect Google Calendar?")) return
    setDisconnecting(true)
    const res = await fetch("/api/google-calendar", { method: "DELETE" }).catch(() => null)
    if (res?.ok) {
      setCalendarOn(false)
      toast.success("Google Calendar disconnected.")
    } else {
      toast.error("Failed to disconnect. Please try again.")
    }
    setDisconnecting(false)
  }

  return (
      <Section title="Connected accounts">
        <div className="divide-y rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Google Auth</p>
              <p className="text-xs text-muted-foreground">{googleLinked ? "You can sign in with Google." : "Link Google to sign in without a password."}</p>
            </div>
            {googleLinked ? (
              <Connected />
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={handleConnectGoogle} disabled={googleLinking}>
                {googleLinking ? "Connecting…" : "Link Google"}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Google Calendar</p>
              <p className="text-xs text-muted-foreground">
                {calendarOn ? "Sessions sync to your calendar. " : "Sync your CDP sessions to your calendar."}
                {calendarOn && (
                  <button type="button" onClick={disconnectCalendar} disabled={disconnecting} className="underline underline-offset-2 hover:text-foreground">
                    {disconnecting ? "Disconnecting…" : "Disconnect"}
                  </button>
                )}
              </p>
            </div>
            {calendarOn ? (
              <Connected />
            ) : (
              <Button variant="outline" size="sm" asChild>
                <a href="/api/google-calendar">Connect</a>
              </Button>
            )}
          </div>
        </div>
      </Section>
  )
}
