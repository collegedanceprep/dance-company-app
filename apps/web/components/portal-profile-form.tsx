"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Mail, MapPin, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ConnectedAccounts, GoogleNudge } from "@/components/connected-accounts"
import { FIELD, Row, Section } from "@/components/profile-sections"
import { UniversityPicker } from "@/components/university-picker"
import { formatPhone } from "@/lib/phone"

type Props = {
  email: string
  initialPhone: string
  initialAddress: string
  initialUniversity: string
  /** null hides the section (no staff record). */
  reportsTo: string | null
  workerRole: string
  calendarConnected: boolean
  isGoogleLinked: boolean
}

export function PortalProfileForm({
  email, initialPhone, initialAddress, initialUniversity, reportsTo, workerRole, calendarConnected, isGoogleLinked,
}: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const initial = { phone: formatPhone(initialPhone), address: initialAddress, university: initialUniversity }
  const [saved, setSaved] = useState(initial)
  const [form, setForm] = useState(initial)
  const set = (patch: Partial<typeof initial>) => setForm((f) => ({ ...f, ...patch }))
  const dirty = JSON.stringify(form) !== JSON.stringify(saved)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // Send only what changed, so untouched fields are never rewritten.
    const changed = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== saved[k as keyof typeof saved]))
    startTransition(async () => {
      const res = await fetch("/api/portal/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changed),
      }).catch(() => null)
      if (res?.ok) {
        setSaved(form)
        toast.success("Profile updated")
        router.refresh()
      } else {
        toast.error("Failed to save")
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <GoogleNudge linked={isGoogleLinked} storageKey="pm-google-nudge-dismissed" />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <Section title="Contact">
          <div className="divide-y overflow-hidden rounded-xl border bg-card">
            <Row icon={Mail} label="Email" htmlFor="pm-email">
              <p id="pm-email" className="truncate text-sm">{email}</p>
            </Row>
            <Row icon={Phone} label="Phone" htmlFor="pm-phone">
              <Input id="pm-phone" type="tel" value={form.phone} onChange={(e) => set({ phone: formatPhone(e.target.value) })} placeholder="Add phone number" className={FIELD} />
            </Row>
            <Row icon={MapPin} label="Address" htmlFor="pm-address">
              <Input id="pm-address" value={form.address} onChange={(e) => set({ address: e.target.value })} placeholder="Add address" className={FIELD} />
            </Row>
          </div>
        </Section>

        {reportsTo !== null && (
          <Section title="Reports to">
            <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
              <span className="flex size-9 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                {reportsTo ? reportsTo.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase() : "?"}
              </span>
              <div>
                {reportsTo && workerRole === "PrepMaster" && <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Regional Director</p>}
                <p className="text-sm font-medium">{reportsTo || "Not assigned yet"}</p>
              </div>
            </div>
          </Section>
        )}

        <Section title="University">
          <UniversityPicker value={form.university} onChange={(university) => set({ university })} />
        </Section>

        {dirty && (
          <div className="sticky bottom-4 z-10">
            <Button type="submit" disabled={isPending} size="lg" className="w-full shadow-lg">
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Save changes
            </Button>
          </div>
        )}
      </form>

      <ConnectedAccounts isGoogleLinked={isGoogleLinked} calendarConnected={calendarConnected} />
    </div>
  )
}
