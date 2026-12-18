import { PACKAGES, PACK_PROMO, promoActive } from "@cdp/core"
import { db } from "@/lib/db"
import { promoNotice, prepMasterInvite, user as userTable } from "@/lib/db/schema"
import { and, eq, ne, isNotNull } from "drizzle-orm"
import { getAdminEmails } from "@/lib/roles"
import { getPrepMasters, isAirtableConfigured } from "@/lib/airtable"
import { sendPushToUsers } from "@/lib/push"

/** Identifies one promo run: a new label or start date counts as a new announcement. */
export const promoKey = () => `${PACK_PROMO.label}|${PACK_PROMO.startsAt}`

/**
 * Active dancer, parent and admin accounts. PrepMasters are left out, recognised the same way
 * the mass-email lists do it (Workers roster plus invites). Admins are always included.
 */
export async function promoAccounts(): Promise<{ id: string; email: string }[]> {
  const admins = new Set(getAdminEmails())
  const pms = new Set<string>()
  if (isAirtableConfigured()) for (const pm of await getPrepMasters()) if (pm.email) pms.add(pm.email.trim().toLowerCase())
  const invites = await db.select({ email: prepMasterInvite.email }).from(prepMasterInvite).where(ne(prepMasterInvite.status, "revoked"))
  for (const i of invites) pms.add(i.email.trim().toLowerCase())
  const users = await db.select({ id: userTable.id, email: userTable.email }).from(userTable).where(eq(userTable.status, "active"))
  return users.filter((u) => {
    const email = u.email?.trim().toLowerCase()
    return Boolean(email) && (admins.has(email!) || !pms.has(email!))
  })
}

// "Dec 25" -> "Dec 25th"
const withOrdinal = (label: string) => label.replace(/\d+$/, (d) => {
  const n = Number(d)
  return `${d}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`
})

export function promoPushMessage() {
  const packs = PACKAGES.filter((p) => (PACK_PROMO.bonusByPackId[p.id] ?? 0) > 0).map((p) => p.sessions)
  const list = packs.length > 1 ? `${packs.slice(0, -1).join(", ")} or ${packs[packs.length - 1]}` : String(packs[0] ?? "")
  return {
    title: `The ${PACK_PROMO.label} is here 🎄`,
    body: `Buy an ${list}-pack of privates by ${withOrdinal(PACK_PROMO.endLabel)} and get 1, 2 or 3 sessions free! Tap to see the packs.`,
    data: { type: "promo", route: "/member/plans" },
  }
}

/** Scheduled Christmas 2026 reminders, by Eastern calendar date. */
export type PromoWave = "dec20" | "dec22" | "dec24"

export function waveForDate(at: Date = new Date()): PromoWave | null {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(at)
  return ({ "2026-12-20": "dec20", "2026-12-22": "dec22", "2026-12-24": "dec24" } as Record<string, PromoWave>)[day] ?? null
}

function lastCallMessage() {
  return {
    title: "Last call for the Christmas Sale 🎁",
    body: "Free sessions end tomorrow night! Buy an 8, 12 or 16-pack of privates by Dec 25th and get 1, 2 or 3 free. Tap to see the packs.",
    data: { type: "promo", route: "/member/plans" },
  }
}

/**
 * Sends the promo push to dancer, parent and admin accounts that haven't had it yet. Each person is
 * recorded as sent, so running this again never notifies anyone twice. `dryRun` only counts.
 */
export async function sendPromoPush(dryRun: boolean, wave?: PromoWave) {
  if (!promoActive()) throw new Error("The promo isn't running right now")
  // Each scheduled reminder is recorded separately, so one person can get each of them once.
  const key = wave ? `${promoKey()}|${wave}` : promoKey()
  const accounts = await promoAccounts()
  const already = new Set((await db.select({ userId: promoNotice.userId }).from(promoNotice)
    .where(and(eq(promoNotice.promoKey, key), isNotNull(promoNotice.pushSentAt)))).map((r) => r.userId))
  const todo = accounts.filter((a) => !already.has(a.id))
  if (dryRun) return { accounts: accounts.length, alreadySent: accounts.length - todo.length, toSend: todo.length, sent: 0, devices: 0 }

  const message = wave === "dec24" ? lastCallMessage() : promoPushMessage()
  const { usersReached, devices } = await sendPushToUsers(todo.map((a) => a.id), message)
  const now = new Date()
  for (const id of usersReached) {
    await db.insert(promoNotice).values({ id: crypto.randomUUID(), userId: id, promoKey: key, pushSentAt: now })
      .onConflictDoUpdate({ target: [promoNotice.userId, promoNotice.promoKey], set: { pushSentAt: now } })
  }
  return { accounts: accounts.length, alreadySent: already.size, toSend: todo.length, sent: usersReached.length, devices }
}
