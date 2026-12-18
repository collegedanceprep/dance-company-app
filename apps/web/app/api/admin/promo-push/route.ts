import { NextResponse } from "next/server"
import { getSessionUserWithRole } from "@/lib/roles"
import { sendPromoPush } from "@/lib/promo"

export const dynamic = "force-dynamic"
export const maxDuration = 60

async function adminOnly() {
  const user = await getSessionUserWithRole()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  return null
}

// GET: counts only, sends nothing.
export async function GET() {
  const denied = await adminOnly()
  if (denied) return denied
  try { return NextResponse.json(await sendPromoPush(true)) }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 }) }
}

// POST: sends the promo push to dancer, parent and admin accounts that haven't had it. Safe to re-run.
export async function POST() {
  const denied = await adminOnly()
  if (denied) return denied
  try { return NextResponse.json(await sendPromoPush(false)) }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 }) }
}
