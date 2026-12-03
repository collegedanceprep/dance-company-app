import { isAirtableConfigured } from "@/lib/airtable"
import { getOrCreateProfile, type ClientProfile } from "@/app/actions/profile"
import { ProfileForm } from "@/components/profile-form"
import { AirtableSetupNotice } from "@/components/airtable-setup-notice"
import { ProfilePhoto } from "@/components/profile-photo"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { AlertTriangle, Sparkles, Users } from "lucide-react"
import { getSessionUserWithRole, resolveRole } from "@/lib/roles"
import { getMemberPhotoUrls } from "@/lib/member-photo"
import { isCalendarConnected } from "@/lib/google-calendar"
import { getDreamSchoolOptions } from "@/lib/dream-school-options"
import { db } from "@/lib/db"
import { account } from "@/lib/db/schema"
import { eq, and } from "drizzle-orm"

export default async function ProfilePage() {
  const user = await getSessionUserWithRole()

  if (!isAirtableConfigured()) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-heading text-3xl font-bold tracking-tight">Profile</h1>
        <AirtableSetupNotice />
      </div>
    )
  }

  let profile: ClientProfile | null = null
  let error: string | null = null
  let calendarConnected = false
  let isGoogleLinked = false
  let photoUrl: string | null = null
  let canEditPhoto = false
  const schools = await getDreamSchoolOptions()

  try {
    const [p, cal, googleAccounts] = await Promise.all([
      getOrCreateProfile(),
      user ? isCalendarConnected(user.id) : Promise.resolve(false),
      user
        ? db.select({ id: account.id }).from(account).where(and(eq(account.userId, user.id), eq(account.providerId, "google"))).limit(1)
        : Promise.resolve([]),
    ])
    profile = p
    calendarConnected = cal
    isGoogleLinked = googleAccounts.length > 0
    // Only dancers (and parents, who resolve as dancers) can set a photo; admins previewing can't.
    canEditPhoto = !!user && (await resolveRole(user.email)) === "dancer"
    if (profile) {
      // A photo lookup problem shouldn't take down the profile page.
      const urls: Record<string, string> = await getMemberPhotoUrls([profile.recordId]).catch(() => ({}))
      photoUrl = urls[profile.recordId] ?? null
    }
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load your profile."
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Profile</h1>

      {error ? (
        <Card className="border-destructive/40">
          <CardContent className="flex items-start gap-3 py-5 text-sm">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
            <p className="text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      ) : profile ? (
        <>
          <div className="flex flex-col items-center gap-2 text-center">
            <ProfilePhoto key={profile.recordId} name={profile.name} initialUrl={photoUrl} canEdit={canEditPhoto} />
            <p className="font-heading text-xl font-bold">{profile.name}</p>
            <Badge variant="secondary" className="gap-1 bg-accent text-accent-foreground">
              {profile.isParentView ? <Users className="size-3 text-chart-2" /> : <Sparkles className="size-3 text-chart-2" />}
              {profile.isParentView ? "Parent" : "Dancer"}
            </Badge>
          </div>
          <ProfileForm
            key={profile.recordId}
            schools={schools}
            profile={profile}
            isGoogleLinked={isGoogleLinked}
            isParentView={profile.isParentView}
            calendarConnected={calendarConnected}
          />
        </>
      ) : null}
    </div>
  )
}
