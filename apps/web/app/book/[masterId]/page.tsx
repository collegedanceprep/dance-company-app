import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import {
  isAirtableConfigured,
  getPrepMaster,
  getUpcomingBookedSlots,
} from "@/lib/airtable"
import { getAvailabilityForEmail } from "@/app/actions/availability"
import { getOrCreateProfile, getMyPlans } from "@/app/actions/profile"
import { hasAnyAvailability, buildWeekTemplate } from "@/lib/availability"
import { planDisplayStatus } from "@/lib/plan-utils"
import { getCalendarBusyRange } from "@/lib/google-calendar"
import { BookingFlow } from "@/components/booking-flow"
import { MemberShell } from "@/components/dashboard-nav"
import { getSessionUserWithRole } from "@/lib/roles"
import { Toaster } from "@/components/ui/sonner"
import { getUniversityColor } from "@/lib/university-colors"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ArrowLeft, CalendarX, Ticket } from "lucide-react"
import { db } from "@/lib/db"
import { user as userTable } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ masterId: string }>
  searchParams: Promise<{ planId?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/")

  if (!isAirtableConfigured()) redirect("/dashboard")

  const { masterId } = await params
  const { planId } = await searchParams
  const coach = await getPrepMaster(masterId)
  if (!coach) notFound()

  const [savedAvailability, bookedSlots, profile, pmUserRow] = await Promise.all([
    getAvailabilityForEmail(coach.email),
    getUpcomingBookedSlots(coach.name),
    getOrCreateProfile(),
    db.select({ id: userTable.id, timezone: userTable.timezone }).from(userTable).where(eq(userTable.email, coach.email)).limit(1),
  ])
  const effectiveId = profile.effectiveUserId || session.user.id
  const plans = await getMyPlans(effectiveId, profile.email || session.user.email)
  const week = buildWeekTemplate(savedAvailability)
  const prepMasterTimezone = pmUserRow[0]?.timezone ?? "America/New_York"

  // Fetch the PrepMaster's calendar busy slots for the next 8 weeks in one API call
  // and merge them into bookedSlots so the booking grid shows them as unavailable.
  if (pmUserRow[0]?.id) {
    const today = new Date()
    const startIso = today.toISOString().slice(0, 10)
    const end = new Date(today)
    end.setDate(end.getDate() + 56)
    const endIso = end.toISOString().slice(0, 10)
    const calBusy = await getCalendarBusyRange(pmUserRow[0].id, startIso, endIso, 60, prepMasterTimezone).catch(() => ({}))
    for (const [date, slots] of Object.entries(calBusy)) {
      if (!bookedSlots[date]) bookedSlots[date] = []
      for (const slot of slots) {
        if (!bookedSlots[date].includes(slot)) bookedSlots[date].push(slot)
      }
    }
  }
  const credits = profile.creditsRemaining

  const initials = coach.name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

  const isAdmin = (await getSessionUserWithRole())?.role === "admin"

  return (
    <>
      <MemberShell
        user={{ name: profile.name || session.user.name, email: session.user.email, image: session.user.image }}
        isAdmin={isAdmin}
      >
      <main className="mx-auto max-w-2xl px-5 py-6">
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
          <Link href={planId ? `/dashboard/coaches?planId=${encodeURIComponent(planId)}` : "/dashboard/coaches"}>
            <ArrowLeft className="size-4" />
            All PrepMasters
          </Link>
        </Button>

        <div className="mb-6 flex items-center gap-4 border-b pb-6">
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-accent font-heading text-xl font-semibold text-primary">
            {coach.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coach.photoUrl} alt={coach.name} className="size-full object-cover" />
            ) : (
              initials
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Booking a session with</p>
            <h1 className="font-heading text-2xl font-bold tracking-tight">{coach.name}</h1>
            {coach.university ? (
              <span
                className="mt-1 inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none"
                style={{ backgroundColor: getUniversityColor(coach.university).bg, color: getUniversityColor(coach.university).text }}
              >
                {coach.university}
              </span>
            ) : null}
          </div>
        </div>

        {credits < 1 && !plans.some((p) => planDisplayStatus(p) === "Active") ? (
          <NoCreditsNotice />
        ) : !hasAnyAvailability(week) ? (
          <NoAvailabilityNotice name={coach.name} />
        ) : (
          <BookingFlow
            prepMasterId={coach.id}
            prepMasterName={coach.name}
            prepMasterTimezone={prepMasterTimezone}
            week={week}
            bookedSlots={bookedSlots}
            credits={credits}
            plans={plans}
            initialPlanId={planId}
          />
        )}
      </main>
      </MemberShell>
      <Toaster position="top-center" />
    </>
  )
}

function NoCreditsNotice() {
  return (
    <Card className="border-accent/50">
      <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-accent text-primary">
          <Ticket className="size-6" />
        </span>
        <div>
          <p className="font-heading text-lg font-semibold">
            You&apos;re out of session credits
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Booking a private session costs 1 credit. Purchase a package to keep
            training with your PrepMasters.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/packages">View packages</Link>
        </Button>
      </CardContent>
    </Card>
  )
}

function NoAvailabilityNotice({ name }: { name: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-secondary text-muted-foreground">
          <CalendarX className="size-6" />
        </span>
        <div>
          <p className="font-heading text-lg font-semibold">
            No open hours right now
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {name} hasn&apos;t set their weekly availability yet. Check back soon
            or reach out to your admin.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/dashboard/coaches">Browse other PrepMasters</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
