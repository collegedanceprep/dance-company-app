import { NextResponse } from "next/server"
import { syncAudience } from "@/lib/audience-sync"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Daily: add active members to the Resend contact list (for Broadcasts).
 * Create-only — never touches existing contacts, so unsubscribes are respected.
 * Protected by CRON_SECRET. `?dry=1` reports what it would add without writing.
 */
export async function GET(req: Request) {
  if (process.env.CRON_SECRET && req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const result = await syncAudience({ dry: new URL(req.url).searchParams.get("dry") === "1" })
  return NextResponse.json(result, { status: result.ok ? 200 : 500 })
}
