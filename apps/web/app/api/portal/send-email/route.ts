import { NextResponse } from "next/server"
import { createHash } from "crypto"
import { getSessionUserWithRole, isOpsManagementEmail } from "@/lib/roles"
import {
  AUDIENCES, AUDIENCE_LABEL, type Audience, desiredPeople, findSegmentId, listState,
  cleanBody, plainText, recentBroadcasts, resendClient, sendBroadcast, sendTest, syncSegments,
} from "@/lib/broadcast"

export const dynamic = "force-dynamic"
export const maxDuration = 60

// Only admins and the ops manager. PrepMasters and members never reach this.
async function allowed() {
  const user = await getSessionUserWithRole()
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (user.role !== "admin" && !isOpsManagementEmail(user.email)) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  }
  return { user }
}

let sending = false

export async function GET() {
  const a = await allowed()
  if (a.error) return a.error
  const people = await desiredPeople()
  return NextResponse.json({
    counts: Object.fromEntries(AUDIENCES.map((k) => [k, people[k].size])),
    history: await recentBroadcasts().catch(() => []),
  })
}

export async function POST(req: Request) {
  const a = await allowed()
  if (a.error) return a.error
  const user = a.user!
  const resend = resendClient()
  if (!resend) return NextResponse.json({ error: "Mass email isn't set up yet: the full-access Resend key is missing" }, { status: 503 })

  const b = (await req.json().catch(() => ({}))) as {
    action?: string; audience?: Audience; subject?: string; body?: string; expectedCount?: number
  }
  const audience = b.audience
  const subject = (b.subject ?? "").trim()
  const body = cleanBody(b.body ?? "")

  try {
    if (b.action === "sync") {
      const r = await syncSegments(40)
      return NextResponse.json(r, { status: r.ok ? 200 : 500 })
    }

    if (!audience || !AUDIENCES.includes(audience)) return NextResponse.json({ error: "Choose who it goes to" }, { status: 400 })

    if (b.action === "preview") {
      const s = await listState(resend, audience, (await desiredPeople())[audience])
      return NextResponse.json({ recipients: s.recipients, toAdd: s.toAdd, toRemove: s.toRemove, ready: !!s.segmentId })
    }

    if (!subject || !plainText(body)) return NextResponse.json({ error: "Add a subject and a message" }, { status: 400 })
    if (subject.length > 200 || body.length > 60000) return NextResponse.json({ error: "That is too long" }, { status: 400 })

    if (b.action === "test") {
      await sendTest(resend, user.email, subject, body)
      return NextResponse.json({ ok: true, to: user.email })
    }

    if (b.action === "send") {
      if (sending) return NextResponse.json({ error: "A send is already in progress" }, { status: 409 })
      sending = true
      try {
        const s = await listState(resend, audience, (await desiredPeople())[audience])
        if (!s.segmentId || s.toAdd > 0 || s.toRemove > 0) {
          return NextResponse.json({ error: "The list is out of date. Update the lists, then review again." }, { status: 409 })
        }
        if (s.recipients < 1 || s.recipients !== b.expectedCount) {
          return NextResponse.json({ error: `The recipient count changed to ${s.recipients}. Review again before sending.` }, { status: 409 })
        }
        // The same message to the same list is only ever sent once, even on a double click or retry.
        const key = createHash("sha256").update([audience, subject, body, s.recipients].join("\n")).digest("hex")
        const id = await sendBroadcast(resend, { audience, segmentId: s.segmentId, subject, body, sentBy: user.name || user.email, idempotencyKey: key })
        return NextResponse.json({ ok: true, id, recipients: s.recipients, audience: AUDIENCE_LABEL[audience] })
      } finally {
        sending = false
      }
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 })
  } catch (e) {
    console.error("send-email failed", e)
    return NextResponse.json({ error: e instanceof Error ? e.message : "Something went wrong" }, { status: 500 })
  }
}
