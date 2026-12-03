import { getMyAvailability } from "@/app/actions/availability"
import { getSessionUserWithRole } from "@/lib/roles"
import { isCalendarConnected } from "@/lib/google-calendar"
import { AvailabilityEditor } from "@/components/availability-editor"
import { GoogleCalendarButton } from "@/components/google-calendar-button"
import { Card, CardContent } from "@/components/ui/card"
import { Calendar } from "lucide-react"
import { timezoneAbbrOn } from "@/lib/time"
import { db } from "@/lib/db"
import { user as userTable } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export default async function AvailabilityPage() {
  const [week, user] = await Promise.all([getMyAvailability(), getSessionUserWithRole()])
  const calendarConnected = user ? await isCalendarConnected(user.id) : false
  const tzRows = user ? await db.select({ timezone: userTable.timezone }).from(userTable).where(eq(userTable.id, user.id)).limit(1) : []
  const zone = timezoneAbbrOn(new Date(), tzRows[0]?.timezone ?? "America/New_York")

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          Your availability
        </h1>
        <p className="mt-1 text-muted-foreground">
          Set the weekly hours you&apos;re open for private sessions. Dancers can
          only book within these windows.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold text-muted-foreground">Hours are in your time zone ({zone}).</p>
        <AvailabilityEditor initialWeek={week} />
      </div>

      {!calendarConnected && (
      <Card className="border-dashed bg-muted/30">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
              <Calendar className="size-5" />
            </span>
            <div>
              <p className="font-medium">Connect your Google Calendar</p>
              <p className="text-sm text-muted-foreground">
                New bookings will automatically appear as events on your Google Calendar.
              </p>
            </div>
          </div>
          <GoogleCalendarButton connected={false} />
        </CardContent>
      </Card>
      )}
    </div>
  )
}
