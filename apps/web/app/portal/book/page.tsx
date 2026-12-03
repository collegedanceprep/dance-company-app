import { redirect } from "next/navigation"
import { getPrepMasterByEmail, isAirtableConfigured } from "@/lib/airtable"
import { getSessionUserWithRole } from "@/lib/roles"
import { getMyAvailability } from "@/app/actions/availability"
import { getPastClients } from "@/app/actions/portal-booking"
import { PortalBookForm } from "@/components/portal-book-form"
import { AirtableSetupNotice } from "@/components/airtable-setup-notice"
import { db } from "@/lib/db"
import { user as userTable } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export default async function PortalBookPage() {
  const user = await getSessionUserWithRole()
  if (!user) redirect("/")

  if (!isAirtableConfigured()) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-heading text-2xl font-bold tracking-tight">Book a session</h1>
        <AirtableSetupNotice />
      </div>
    )
  }

  const prepMaster = user ? await getPrepMasterByEmail(user.email) : null
  if (!prepMaster) redirect("/portal")

  const [clients, availability, tzRows] = await Promise.all([
    getPastClients(),
    getMyAvailability(),
    db.select({ timezone: userTable.timezone }).from(userTable).where(eq(userTable.id, user.id)).limit(1),
  ])
  const timezone = tzRows[0]?.timezone ?? "America/New_York"

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <h1 className="font-heading text-3xl font-bold tracking-tight">Book a session</h1>
        <p className="mt-1 text-muted-foreground">
          Schedule a 60-minute session with a member you&apos;ve previously worked with.
        </p>
      </div>
      <PortalBookForm clients={clients} availability={availability} timezone={timezone} />
    </div>
  )
}
