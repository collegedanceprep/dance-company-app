import { NextResponse } from "next/server"
import { sendPromoPush, waveForDate } from "@/lib/promo"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Christmas Sale reminders (Dec 20 and 22 at noon ET, last call Dec 24 at 6 PM ET; see vercel.json).
 * Does nothing on any other date, so it can't fire again next year. `?dry=1` only counts.
 */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const wave = waveForDate()
  if (!wave) return NextResponse.json({ ok: true, skipped: "no reminder scheduled today" })
  const result = await sendPromoPush(new URL(req.url).searchParams.get("dry") === "1", wave)
  console.log("[promo-push]", wave, result)
  return NextResponse.json({ ok: true, wave, ...result })
}
