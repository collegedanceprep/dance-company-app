import { NextResponse } from "next/server"
import { createHash } from "crypto"
import { getSessionUserWithRole, isOpsManagementEmail } from "@/lib/roles"
import {
  AUDIENCES, AUDIENCE_LABEL, type Audience, desiredPeople, findSegmentId, listState,
  cleanBody, directoryPeople, logSend, messageHtml, plainText, resendClient, sendBroadcast, sendDirect, sendLog, sendLogEntry, sendTest, syncSegments,
} from "@/lib/broadcast"
import { cleanButton } from "@/lib/broadcast-template"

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
    history: await sendLog(),
  })
}

export async function POST(req: Request) {
  const a = await allowed()
  if (a.error) return a.error
  const user = a.user!
  const b = (await req.json().catch(() => ({}))) as {
    action?: string; id?: string; audience?: Audience; subject?: string; body?: string; expectedCount?: number
    buttonLabel?: string; buttonUrl?: string; recipients?: string[]; direct?: boolean
  }
  const audience = b.audience
  const subject = (b.subject ?? "").trim()
  const body = cleanBody(b.body ?? "")
  const button = cleanButton(b.buttonLabel, b.buttonUrl)

  // Live preview of the finished email. Sends nothing and needs no Resend key.
  if (b.action === "render") {
    if (subject.length > 200 || (b.body ?? "").length > 60000) return NextResponse.json({ error: "That is too long" }, { status: 400 })
    const placeholder = `<p style="margin:0 0 16px;color:#9ca3af;font-size:15px;line-height:1.6">Your message will appear here as you type.</p>`
    return NextResponse.json({ html: messageHtml(subject || "Your subject", plainText(body) ? body : placeholder, b.direct ? null : "#", button) })
  }

  if (b.action === "view") {
    const id = typeof b.id === "string" ? b.id : ""
    const entry = id ? await sendLogEntry(id) : null
    return entry ? NextResponse.json(entry) : NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  if (b.action === "people") return NextResponse.json({ people: await directoryPeople() })

  // Individual messages go out through the everyday sender, so they don't need the mass-email key.
  if (b.action === "direct") {
    if (!subject || !plainText(body)) return NextResponse.json({ error: "Add a subject and a message" }, { status: 400 })
    if (subject.length > 200 || body.length > 60000) return NextResponse.json({ error: "That is too long" }, { status: 400 })
    const wanted = Array.from(new Set((b.recipients ?? []).map((e) => String(e).trim().toLowerCase()).filter(Boolean)))
    if (wanted.length < 1) return NextResponse.json({ error: "Choose at least one person" }, { status: 400 })
    if (wanted.length > 50) return NextResponse.json({ error: "Choose 50 people or fewer at a time" }, { status: 400 })
    const known = new Set((await directoryPeople()).map((p) => p.email))
    const unknown = wanted.filter((e) => !known.has(e))
    if (unknown.length) return NextResponse.json({ error: `Not an active account: ${unknown.join(", ")}` }, { status: 400 })
    const r = await sendDirect(wanted, subject, body, button)
    const names = new Map((await directoryPeople()).map((p) => [p.email, p.name]))
    const logError = await logSend({
      sentBy: { name: user.name || "", email: user.email }, audience: "people", subject, bodyHtml: body, button,
      recipientCount: r.sent, recipients: wanted.filter((e) => !r.failed.includes(e)).map((e) => ({ email: e, name: names.get(e) ?? "" })), failed: r.failed,
    })
    return NextResponse.json({ ok: true, ...r, logError })
  }

  if (b.action === "test") {
    if (!subject || !plainText(body)) return NextResponse.json({ error: "Add a subject and a message" }, { status: 400 })
    await sendTest(user.email, subject, body, button)
    return NextResponse.json({ ok: true, to: user.email })
  }

  const resend = resendClient()
  if (!resend) return NextResponse.json({ error: "Mass email isn't set up yet: the full-access Resend key is missing" }, { status: 503 })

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
        const key = createHash("sha256").update([audience, subject, body, button?.label ?? "", button?.url ?? "", s.recipients].join("\n")).digest("hex")
        const id = await sendBroadcast(resend, { audience, segmentId: s.segmentId, subject, body, sentBy: user.name || user.email, idempotencyKey: key, button })
        const logError = await logSend({ sentBy: { name: user.name || "", email: user.email }, audience, subject, bodyHtml: body, button, recipientCount: s.recipients, resendId: id })
        return NextResponse.json({ ok: true, id, recipients: s.recipients, audience: AUDIENCE_LABEL[audience], logError })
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
