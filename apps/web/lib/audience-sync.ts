import "server-only"
import { Resend } from "resend"
import { db } from "@/lib/db"
import { user as userTable } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

/**
 * One-way sync: active app accounts -> Resend contacts, so the ops manager can
 * send Broadcasts from the Resend dashboard. Only ever CREATES missing contacts;
 * existing contacts (including anyone who unsubscribed) are left untouched, so
 * this can never re-subscribe someone who opted out.
 *
 * Optional env RESEND_SEGMENT_ID: newly created contacts are added to that segment.
 */

const SEND_GAP_MS = 600 // stay under Resend's request rate limit
const MAX_CREATES_PER_RUN = 80 // keeps a run inside the function timeout; re-run to continue

function client() {
  const key = process.env.Resend_Key ?? process.env.RESEND_API_KEY
  return key ? new Resend(key) : null
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Apple "Hide My Email" relays can't receive mail from us unless the domain is registered with Apple. */
function isDeliverable(email: string) {
  return !email.toLowerCase().endsWith("@privaterelay.appleid.com")
}

function splitName(name: string, email: string) {
  const n = name.trim()
  if (!n || n.includes("@") || n.toLowerCase() === email.split("@")[0].toLowerCase()) return {}
  const [first, ...rest] = n.split(/\s+/)
  return { firstName: first, ...(rest.length ? { lastName: rest.join(" ") } : {}) }
}

async function existingEmails(resend: Resend): Promise<Set<string>> {
  const have = new Set<string>()
  let after: string | undefined
  for (let page = 0; page < 200; page++) {
    const { data, error } = await resend.contacts.list({ limit: 100, ...(after ? { after } : {}) })
    if (error || !data) throw new Error(`Resend list contacts failed: ${error?.message ?? "no data"}`)
    for (const c of data.data) have.add(c.email.toLowerCase())
    if (!data.has_more || data.data.length === 0) break
    after = data.data[data.data.length - 1].id
    await sleep(SEND_GAP_MS)
  }
  return have
}

export async function syncAudience(opts: { dry?: boolean } = {}) {
  const resend = client()
  if (!resend) return { ok: false as const, error: "Resend API key not configured" }

  const users = await db
    .select({ email: userTable.email, name: userTable.name })
    .from(userTable)
    .where(eq(userTable.status, "active"))

  const have = await existingEmails(resend)
  const missing = users.filter((u) => u.email && isDeliverable(u.email) && !have.has(u.email.toLowerCase()))
  const batch = missing.slice(0, MAX_CREATES_PER_RUN)

  if (opts.dry) {
    return { ok: true as const, dry: true, activeUsers: users.length, inResend: have.size, toCreate: missing.length, sample: batch.slice(0, 5).map((u) => u.email) }
  }

  const segmentId = process.env.RESEND_SEGMENT_ID
  let created = 0
  const failures: string[] = []
  for (const u of batch) {
    const { error } = await resend.contacts.create({
      email: u.email,
      ...splitName(u.name, u.email),
      ...(segmentId ? { segments: [{ id: segmentId }] } : {}),
    })
    if (error) failures.push(`${u.email}: ${error.message}`)
    else created++
    await sleep(SEND_GAP_MS)
  }
  return { ok: true as const, created, remaining: missing.length - batch.length, failed: failures.length, failures: failures.slice(0, 5) }
}
