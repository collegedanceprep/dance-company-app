
import { brandedEmail, type EmailButton } from "@/lib/broadcast-template"
import { sendEmail } from "@/lib/email"
import { Resend } from "resend"
import sanitizeHtml from "sanitize-html"
import { db } from "@/lib/db"
import { user as userTable, prepMasterInvite, emailSendLog } from "@/lib/db/schema"
import { desc, eq, ne } from "drizzle-orm"
import { getPrepMasters, isAirtableConfigured } from "@/lib/airtable"
import { getAdminEmails } from "@/lib/roles"

/**
 * Mass email for the ops manager. Our app is the writing screen and the permission check;
 * Resend does the sending (batching, per-person unsubscribe links, skipping anyone who has
 * unsubscribed). Two Resend segments hold the recipients, kept in step with the app:
 *   dancers      active dancer and parent accounts
 *   prepmasters  active PrepMasters (Airtable Workers roster + invited, not revoked)
 * Admins are in neither. Removing someone from a segment never changes their unsubscribe status.
 */

export type Audience = "dancers" | "prepmasters"
export const AUDIENCES: Audience[] = ["dancers", "prepmasters"]
export const AUDIENCE_LABEL: Record<Audience, string> = {
  dancers: "Dancers and parents",
  prepmasters: "PrepMasters",
}
const SEGMENT_NAME: Record<Audience, string> = {
  dancers: "App: Dancers and parents",
  prepmasters: "App: PrepMasters",
}

const FROM = process.env.BROADCAST_FROM ?? "College Dance Prep <news@collegedanceprep.com>"
const REPLY_TO = "collegedanceprep@gmail.com"
const GAP_MS = 600 // stay under Resend's request rate limit
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Lists and broadcasts need a full-access Resend key. The everyday sending key is send-only,
// so this is a separate one (RESEND_FULL_ACCESS_KEY) that only this feature uses.
export function resendClient() {
  // Ignore spaces, line breaks or quotes that can come along when a key is pasted
  const key = process.env.RESEND_FULL_ACCESS_KEY?.trim().replace(/^["']|["']$/g, "")
  return key ? new Resend(key) : null
}

// Apple relay addresses can't take mass email. Resend rejects a whole send if the list holds a
// made-up test address (example.com and friends), so those never go on a list.
const isDeliverable = (email: string) => !/@(privaterelay\.appleid\.com|example\.(com|org|net))$/i.test(email)

type Person = { email: string; name: string }

/** Who should be on each list right now, according to the app. */
export async function desiredPeople(): Promise<Record<Audience, Map<string, Person>>> {
  const admins = new Set(getAdminEmails())

  const pmEmails = new Set<string>()
  if (isAirtableConfigured()) for (const pm of await getPrepMasters()) if (pm.email) pmEmails.add(pm.email.trim().toLowerCase())
  const invites = await db.select({ email: prepMasterInvite.email }).from(prepMasterInvite).where(ne(prepMasterInvite.status, "revoked"))
  for (const i of invites) pmEmails.add(i.email.trim().toLowerCase())

  const users = await db.select({ email: userTable.email, name: userTable.name }).from(userTable).where(eq(userTable.status, "active"))
  const result = { dancers: new Map<string, Person>(), prepmasters: new Map<string, Person>() }
  for (const u of users) {
    const email = u.email?.trim().toLowerCase()
    if (!email || !isDeliverable(email) || admins.has(email)) continue
    ;(pmEmails.has(email) ? result.prepmasters : result.dancers).set(email, { email, name: u.name })
  }
  return result
}

function splitName(name: string, email: string) {
  const n = name.trim()
  if (!n || n.includes("@") || n.toLowerCase() === email.split("@")[0].toLowerCase()) return {}
  const [first, ...rest] = n.split(/\s+/)
  return { firstName: first, ...(rest.length ? { lastName: rest.join(" ") } : {}) }
}

/** Finds a segment by name; creates it only when `create` is true. */
export async function findSegmentId(resend: Resend, audience: Audience, create = false): Promise<string | null> {
  let after: string | undefined
  for (let page = 0; page < 20; page++) {
    const { data, error } = await resend.segments.list({ limit: 100, ...(after ? { after } : {}) })
    if (error || !data) throw new Error(`Resend segments: ${error?.message ?? "no data"}`)
    const hit = data.data.find((s) => s.name === SEGMENT_NAME[audience])
    if (hit) return hit.id
    if (!data.has_more || !data.data.length) break
    after = data.data[data.data.length - 1].id
    await sleep(GAP_MS)
  }
  if (!create) return null
  const { data, error } = await resend.segments.create({ name: SEGMENT_NAME[audience] })
  if (error || !data) throw new Error(`Resend segment create: ${error?.message ?? "no data"}`)
  return data.id
}

type Member = { id: string; email: string; unsubscribed: boolean }

async function listContacts(resend: Resend, segmentId?: string): Promise<Member[]> {
  const out: Member[] = []
  let after: string | undefined
  for (let page = 0; page < 200; page++) {
    const { data, error } = await resend.contacts.list({ limit: 100, ...(segmentId ? { segmentId } : {}), ...(after ? { after } : {}) })
    if (error || !data) throw new Error(`Resend contacts: ${error?.message ?? "no data"}`)
    for (const c of data.data) out.push({ id: c.id, email: c.email.toLowerCase(), unsubscribed: !!c.unsubscribed })
    if (!data.has_more || !data.data.length) break
    after = data.data[data.data.length - 1].id
    await sleep(GAP_MS)
  }
  return out
}

export type ListState = {
  audience: Audience
  segmentId: string | null
  shouldHave: number // people the app says belong on this list
  recipients: number // people in the segment who would actually get an email
  toAdd: number
  toRemove: number
}

/** Compares what the app says with what is in Resend. Reads only. */
export async function listState(resend: Resend, audience: Audience, desired: Map<string, Person>): Promise<ListState & { addEmails: Person[]; removeMembers: Member[]; members: Member[] }> {
  const segmentId = await findSegmentId(resend, audience)
  const members = segmentId ? await listContacts(resend, segmentId) : []
  const have = new Set(members.map((m) => m.email))
  const addEmails = [...desired.values()].filter((p) => !have.has(p.email))
  const removeMembers = members.filter((m) => !desired.has(m.email))
  return {
    audience, segmentId, members, addEmails, removeMembers,
    shouldHave: desired.size,
    recipients: members.filter((m) => desired.has(m.email) && !m.unsubscribed).length,
    toAdd: addEmails.length,
    toRemove: removeMembers.length,
  }
}

/**
 * Brings both segments in line with the app, at most `max` Resend writes per call.
 * Only creates missing contacts and adds/removes segment membership: it never edits an
 * existing contact, so nobody who unsubscribed can be re-subscribed.
 */
export async function syncSegments(max = 40) {
  const resend = resendClient()
  if (!resend) return { ok: false as const, error: "Resend API key not configured" }
  const desired = await desiredPeople()
  const known = new Map((await listContacts(resend)).map((c) => [c.email, c]))
  let budget = max
  let remaining = 0
  const failures: string[] = []

  for (const audience of AUDIENCES) {
    const segmentId = await findSegmentId(resend, audience, true)
    if (!segmentId) continue
    const state = await listState(resend, audience, desired[audience])
    for (const p of state.addEmails) {
      if (budget <= 0) { remaining++; continue }
      budget--
      const exists = known.has(p.email)
      const { error } = exists
        ? await resend.contacts.segments.add({ email: p.email, segmentId })
        : await resend.contacts.create({ email: p.email, ...splitName(p.name, p.email), segments: [{ id: segmentId }] })
      if (error) failures.push(`${p.email}: ${error.message}`)
      await sleep(GAP_MS)
    }
    for (const m of state.removeMembers) {
      if (budget <= 0) { remaining++; continue }
      budget--
      const { error } = await resend.contacts.segments.remove({ contactId: m.id, segmentId })
      if (error) failures.push(`${m.email}: ${error.message}`)
      await sleep(GAP_MS)
    }
  }
  return { ok: true as const, remaining, failed: failures.length, failures: failures.slice(0, 5) }
}

const STYLE = {
  p: "margin:0 0 16px;color:#14121a;font-size:15px;line-height:1.6",
  h2: "margin:28px 0 12px;color:#14121a;font-family:Anton,Impact,'Arial Narrow Bold',sans-serif;font-size:26px;line-height:1.1;font-weight:400;text-transform:uppercase",
  h3: "margin:22px 0 10px;color:#14121a;font-size:17px;line-height:1.3;font-weight:700",
  ul: "margin:0 0 16px;padding-left:24px;color:#14121a;font-size:15px;line-height:1.6",
  ol: "margin:0 0 16px;padding-left:24px;color:#14121a;font-size:15px;line-height:1.6",
  li: "margin:0 0 6px",
  blockquote: "margin:0 0 16px;padding-left:14px;border-left:4px solid #f21890;color:#4b5563;font-size:15px;line-height:1.6",
  a: "color:#f21890;font-weight:600",
  hr: "border:none;border-top:1px solid #e4e4e7;margin:24px 0",
}
const styled = (tag: keyof typeof STYLE, extra: Record<string, string> = {}) =>
  (_t: string, attribs: Record<string, string>) => ({ tagName: tag, attribs: { ...extra, ...(attribs.href ? { href: attribs.href } : {}), style: STYLE[tag] } })

/**
 * The editor sends HTML. Never trust it: keep only the formats the editor offers, drop
 * everything else (scripts, images, colors, fonts, pasted junk), allow only web/mail links,
 * and give each tag its email-safe inline style.
 */
export function cleanBody(html: string) {
  const clean = sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "em", "u", "s", "h2", "h3", "ul", "ol", "li", "blockquote", "hr", "a"],
    allowedAttributes: { a: ["href", "style", "target", "rel"], "*": ["style"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      b: "strong", i: "em", h1: styled("h2"), h4: styled("h3"), h5: styled("h3"), h6: styled("h3"),
      p: styled("p"), h2: styled("h2"), h3: styled("h3"), ul: styled("ul"), ol: styled("ol"),
      li: styled("li"), blockquote: styled("blockquote"), hr: styled("hr"),
      a: styled("a", { target: "_blank", rel: "noopener noreferrer" }),
    },
    allowedStyles: {
      "*": {
        margin: [/^[\d\s.pxe;:-]+$/], padding: [/^[\d\s.pxe-]+$/], color: [/^#[0-9a-f]{3,6}$/i],
        "font-size": [/^\d+px$/], "font-family": [/^[\w\s,'"-]+$/], "text-transform": [/^uppercase$/], "line-height": [/^[\d.]+$/], "font-weight": [/^\d+$/],
        "border-left": [/^[\w\s#]+$/], "border": [/^none$/], "border-top": [/^[\w\s#]+$/], "padding-left": [/^\d+px$/],
      },
    },
  })
  return clean
    .replace(/<li([^>]*)><p[^>]*>([\s\S]*?)<\/p><\/li>/g, "<li$1>$2</li>") // list items need no inner paragraph
    .replace(/(<p[^>]*>\s*<\/p>\s*)+$/, "") // the editor's empty trailing line
    .trim()
}

export const plainText = (html: string) =>
  sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/&nbsp;/g, " ").trim()

/** Cleaned message -> full email HTML in the website's branding, with an unsubscribe footer. */
export function messageHtml(subject: string, body: string, unsubscribeUrl: string | null, button?: EmailButton | null) {
  return brandedEmail({ subject, body, unsubscribeUrl, replyTo: REPLY_TO, button })
}

export const UNSUBSCRIBE_PLACEHOLDER = "{{{RESEND_UNSUBSCRIBE_URL}}}"

export async function sendTest(to: string, subject: string, body: string, button?: EmailButton | null) {
  await sendEmail({ to, subject: `[TEST] ${subject}`, html: messageHtml(subject, body, "#", button) })
}

export type DirectPerson = { email: string; name: string; kind: "Dancer or parent" | "PrepMaster" }

/** Everyone an admin can message one-to-one: active dancer, parent and PrepMaster accounts. */
export async function directoryPeople(): Promise<DirectPerson[]> {
  const d = await desiredPeople()
  return [
    ...[...d.dancers.values()].map((p) => ({ ...p, kind: "Dancer or parent" as const })),
    ...[...d.prepmasters.values()].map((p) => ({ ...p, kind: "PrepMaster" as const })),
  ].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email))
}

/** One separate email per person (nobody sees anyone else), no unsubscribe line: these are direct messages. */
export async function sendDirect(emails: string[], subject: string, body: string, button?: EmailButton | null) {
  const html = messageHtml(subject, body, null, button)
  let sent = 0
  const failed: string[] = []
  for (const to of emails) {
    try { await sendEmail({ to, subject, html }); sent++ } catch { failed.push(to) }
    await sleep(250)
  }
  return { sent, failed }
}

export async function sendBroadcast(resend: Resend, opts: { audience: Audience; segmentId: string; subject: string; body: string; sentBy: string; idempotencyKey: string; button?: EmailButton | null }) {
  const stamp = new Date().toISOString().slice(0, 10)
  const { data, error } = await resend.broadcasts.create({
    segmentId: opts.segmentId,
    from: FROM,
    replyTo: REPLY_TO,
    subject: opts.subject,
    name: `${opts.subject} | ${AUDIENCE_LABEL[opts.audience]} | ${opts.sentBy} | ${stamp}`,
    html: messageHtml(opts.subject, opts.body, UNSUBSCRIBE_PLACEHOLDER, opts.button),
    send: true,
  }, { headers: { "Idempotency-Key": opts.idempotencyKey } })
  if (error || !data) throw new Error(error?.message ?? "Resend did not accept the broadcast")
  return data.id
}

export type SendLogEntry = {
  sentBy: { name: string; email: string }
  audience: "dancers" | "prepmasters" | "people"
  subject: string
  bodyHtml: string
  button: EmailButton | null
  recipientCount: number
  recipients?: { email: string; name: string }[]
  failed?: string[]
  resendId?: string
}

/** Records a send. Never throws: a logging problem must not make a sent email look failed. */
export async function logSend(e: SendLogEntry): Promise<string | null> {
  try {
    await db.insert(emailSendLog).values({
      id: crypto.randomUUID(),
      sentByName: e.sentBy.name, sentByEmail: e.sentBy.email,
      audience: e.audience, subject: e.subject, bodyHtml: e.bodyHtml,
      buttonLabel: e.button?.label ?? null, buttonUrl: e.button?.url ?? null,
      recipientCount: e.recipientCount,
      recipients: e.recipients ? JSON.stringify(e.recipients) : null,
      failed: e.failed?.length ? JSON.stringify(e.failed) : null,
      resendId: e.resendId ?? null,
    })
    return null
  } catch (err) {
    console.error("send log write failed", err)
    return err instanceof Error ? err.message : String(err)
  }
}

/** Newest first, from everyone. Returns null if the log table isn't there yet. */
export async function sendLog(limit = 100) {
  try {
    const rows = await db.select({
      id: emailSendLog.id, sentAt: emailSendLog.sentAt, sentByName: emailSendLog.sentByName, sentByEmail: emailSendLog.sentByEmail,
      audience: emailSendLog.audience, subject: emailSendLog.subject, recipientCount: emailSendLog.recipientCount, failed: emailSendLog.failed,
    }).from(emailSendLog).orderBy(desc(emailSendLog.sentAt)).limit(limit)
    return rows.map(({ failed, sentAt, ...r }) => ({ ...r, sentAt: sentAt.toISOString(), failedCount: failed ? (JSON.parse(failed) as string[]).length : 0 }))
  } catch (err) {
    console.error("send log read failed", err)
    return null
  }
}

/** The full email as it was sent, plus who got it. */
export async function sendLogEntry(id: string) {
  const [r] = await db.select().from(emailSendLog).where(eq(emailSendLog.id, id)).limit(1)
  if (!r) return null
  const button = r.buttonLabel && r.buttonUrl ? { label: r.buttonLabel, url: r.buttonUrl } : null
  return {
    html: messageHtml(r.subject, r.bodyHtml, r.audience === "people" ? null : "#", button),
    recipients: r.recipients ? (JSON.parse(r.recipients) as { email: string; name: string }[]) : null,
    failed: r.failed ? (JSON.parse(r.failed) as string[]) : [],
  }
}
