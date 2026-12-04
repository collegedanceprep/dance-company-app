import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { isAdminEmail } from "@/lib/roles"
import {
  adminAddCredits,
  adminAddSingleSessionCredits,
  createMemberPlan,
  getActivePlanForUser,
  setPlanStatus,
  appBase,
  TABLES,
} from "@/lib/airtable"
import { removePlanAndCredits } from "@/lib/remove-plan"
import { PACKAGES } from "@/lib/packages"

const SINGLE_SESSION_PLANS: Record<string, { name: string; price: number; sessionType: string }> = {
  "90 min": { name: "90-Min Single", price: 169, sessionType: "private-90" },
  "60 min": { name: "60-Min Single", price: 119, sessionType: "private-60" },
  "45 min": { name: "45-Min Single", price: 89,  sessionType: "private-45" },
  "30 min": { name: "30-Min Single", price: 65,  sessionType: "private-30" },
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!isAdminEmail(session.user.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const body = await req.json()
  const { memberId, userId, email, packageId, label } = body

  if (typeof memberId !== "string" || !memberId) return NextResponse.json({ error: "Invalid memberId." }, { status: 400 })

  // Verify the memberId points to a real Clients record before any write
  const memberRecords = await appBase.list(TABLES.clients, { filterByFormula: `RECORD_ID() = '${memberId}'`, maxRecords: 1, revalidate: 0 })
  if (!memberRecords[0]) return NextResponse.json({ error: "Member not found." }, { status: 404 })

  if (label) {
    // Add single session — writes to the per-type field, not pack credits
    const sessionPlan = SINGLE_SESSION_PLANS[label]
    if (!sessionPlan) return NextResponse.json({ error: "Invalid session label." }, { status: 400 })
    const plan = await createMemberPlan({
      userId,
      memberEmail: email,
      planName: sessionPlan.name,
      sessions: 1,
      pricePaid: sessionPlan.price,
    })
    await adminAddSingleSessionCredits(memberId, sessionPlan.sessionType)
    return NextResponse.json({ plan })
  }

  if (packageId) {
    // Assign package plan
    const pkg = PACKAGES.find((p) => p.id === packageId)
    if (!pkg) return NextResponse.json({ error: "Invalid package." }, { status: 400 })
    const existingActive = await getActivePlanForUser(userId)
    if (existingActive) await setPlanStatus(existingActive.id, "Inactive")
    const plan = await createMemberPlan({
      userId,
      memberEmail: email,
      planName: pkg.name,
      sessions: pkg.sessions,
      pricePaid: pkg.price,
      expiryDays: pkg.expiryDays,
    })
    await adminAddCredits(memberId, pkg.sessions)
    return NextResponse.json({ plan })
  }

  return NextResponse.json({ error: "Must provide packageId or label." }, { status: 400 })
}

export async function DELETE(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!isAdminEmail(session.user.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { planId, memberId, planSessions } = await req.json()
  if (typeof planId !== "string" || !planId) return NextResponse.json({ error: "Invalid planId." }, { status: 400 })
  if (typeof memberId !== "string" || !memberId) return NextResponse.json({ error: "Invalid memberId." }, { status: 400 })

  // Verify both records exist before writing
  const [planRecords, clientRecords] = await Promise.all([
    appBase.list(TABLES.plans, { filterByFormula: `RECORD_ID() = '${planId}'`, maxRecords: 1, revalidate: 0 }),
    appBase.list(TABLES.clients, { filterByFormula: `RECORD_ID() = '${memberId}'`, maxRecords: 1, revalidate: 0 }),
  ])
  if (!planRecords[0]) return NextResponse.json({ error: "Plan not found." }, { status: 404 })
  if (!clientRecords[0]) return NextResponse.json({ error: "Member not found." }, { status: 404 })

  const { field, balance } = await removePlanAndCredits(planId, memberId)
  return NextResponse.json(field === "Credits Remaining" ? { ok: true, newCredits: balance } : { ok: true })
}
