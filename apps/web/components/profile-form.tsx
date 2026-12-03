"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { updateProfile, type ClientProfile } from "@/app/actions/profile"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DreamSchools } from "@/components/dream-schools"
import { TrainingGoals } from "@/components/training-goals"
import { ConnectedAccounts, GoogleNudge } from "@/components/connected-accounts"
import { FIELD, Row, Section } from "@/components/profile-sections"
import { formatPhone } from "@/lib/phone"
import { Loader2, Mail, Phone, User, Users } from "lucide-react"

export function ProfileForm({
  schools,
  profile,
  isGoogleLinked = false,
  isParentView = false,
  calendarConnected = false,
}: {
  profile: ClientProfile
  isGoogleLinked?: boolean
  isParentView?: boolean
  calendarConnected?: boolean
  schools?: string[]
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const initial = {
    name: profile.name,
    phone: formatPhone(profile.phone ?? ""),
    goals: profile.goals ?? "",
    parentEmail: profile.parentEmail ?? "",
    dreamSchools: profile.dreamSchools ?? [],
  }
  const [saved, setSaved] = useState(initial)
  const [form, setForm] = useState(initial)
  const set = (patch: Partial<typeof initial>) => setForm((f) => ({ ...f, ...patch }))
  const dirty = JSON.stringify(form) !== JSON.stringify(saved)
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const result = await updateProfile({
        recordId: profile.recordId,
        name: form.name,
        phone: form.phone,
        goals: form.goals,
        dreamSchools: form.dreamSchools,
        parentEmail: form.parentEmail.trim() || undefined,
      })
      if (result.ok) {
        setSaved(form)
        toast.success("Profile updated")
        router.refresh()
      } else {
        toast.error("Couldn't update profile", { description: result.error })
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {!isParentView && <GoogleNudge linked={isGoogleLinked} storageKey="member-google-nudge-dismissed" />}
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <Section title="Contact">
          <div className="divide-y overflow-hidden rounded-xl border bg-card">
            <Row icon={User} label="Full name" htmlFor="name">
              <Input id="name" required value={form.name} onChange={(e) => set({ name: e.target.value })} className={FIELD} />
            </Row>
            <Row icon={Mail} label="Email" htmlFor="email">
              <p id="email" className="truncate text-sm">{profile.email}</p>
            </Row>
            <Row icon={Phone} label="Phone" htmlFor="phone">
              <Input id="phone" type="tel" value={form.phone} onChange={(e) => set({ phone: formatPhone(e.target.value) })} placeholder="(555) 555-5555" className={FIELD} />
            </Row>
            <Row icon={Users} label="Parent email" htmlFor="parentEmail">
              <Input id="parentEmail" type="email" value={form.parentEmail} readOnly={isParentView} onChange={(e) => set({ parentEmail: e.target.value })} placeholder="parent@example.com" className={FIELD} />
            </Row>
          </div>
          <p className="text-xs text-muted-foreground">
            {isParentView
              ? "This is the parent email on this account. Contact support to change it."
              : "A parent added here can sign in to view this account."}
          </p>
        </Section>

        <Section title="Training goals">
          <TrainingGoals value={form.goals} onChange={(goals) => set({ goals })} />
        </Section>

        <Section title="Dream schools">
          <DreamSchools schools={schools} value={form.dreamSchools} onChange={(dreamSchools) => set({ dreamSchools })} />
        </Section>

        {dirty && (
          <div className="sticky bottom-4 z-10">
            <Button type="submit" disabled={isPending} size="lg" className="w-full shadow-lg">
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </div>
        )}
      </form>

      <ConnectedAccounts isGoogleLinked={isGoogleLinked} calendarConnected={calendarConnected} />
    </div>
  )
}
