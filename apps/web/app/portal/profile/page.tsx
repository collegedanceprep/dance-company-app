import { getSessionUserWithRole } from "@/lib/roles"
import { isCalendarConnected } from "@/lib/google-calendar"
import { getPrepMasterByEmail } from "@/lib/airtable"
import { PortalProfileForm } from "@/components/portal-profile-form"
import { Card, CardContent } from "@/components/ui/card"
import { AlertTriangle } from "lucide-react"
import { ProfilePhoto } from "@/components/profile-photo"
import { Badge } from "@/components/ui/badge"
import { withPmPhotos } from "@/lib/member-photo"
import { teamPhotoUrl } from "@/lib/team-photos"
import { db } from "@/lib/db"
import { account } from "@/lib/db/schema"
import { and, eq } from "drizzle-orm"

export const dynamic = "force-dynamic"

export default async function PortalProfilePage() {
  const user = await getSessionUserWithRole()
  if (!user) return null

  let phone = ""
  let address = ""
  let university = ""
  let calendarConnected = false
  let name = user.name
  let photoUrl: string | null = null
  let canEditPhoto = false
  let reportsTo: string | null = null
  let workerRole = ""
  let error: string | null = null

  try {
    const [pm, cal] = await Promise.all([
      getPrepMasterByEmail(user.email),
      isCalendarConnected(user.id),
    ])
    phone = pm?.phone ?? ""
    address = pm?.address ?? ""
    university = pm?.university ?? ""
    calendarConnected = cal
    if (pm) {
      name = pm.name
      workerRole = pm.workerRole
      reportsTo = pm.reportsTo
      canEditPhoto = pm.active
      const [withPhoto] = await withPmPhotos([{ id: pm.id, photoUrl: teamPhotoUrl(pm.name) as string | null }])
      photoUrl = withPhoto.photoUrl ?? null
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
      ) : (
        <>
          <div className="flex flex-col items-center gap-2 text-center">
            <ProfilePhoto name={name} initialUrl={photoUrl} canEdit={canEditPhoto} endpoint="/api/portal/photo" />
            <p className="font-heading text-xl font-bold">{name}</p>
            {workerRole && <Badge variant="secondary" className="bg-accent text-accent-foreground">{workerRole}</Badge>}
          </div>
          <PortalProfileForm
            email={user.email}
            initialPhone={phone}
            initialAddress={address}
            initialUniversity={university}
            reportsTo={reportsTo}
            workerRole={workerRole}
            calendarConnected={calendarConnected}
            isGoogleLinked={await db.select({ id: account.id }).from(account).where(and(eq(account.userId, user.id), eq(account.providerId, "google"))).limit(1).then((rows) => rows.length > 0)}
          />
        </>
      )}
    </div>
  )
}
