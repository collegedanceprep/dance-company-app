import { revalidateTag } from "next/cache"
import { eq } from "drizzle-orm"
import type Stripe from "stripe"
import {
  TABLES,
  appBase,
  createMemberPlan,
  type ClientFields,
} from "@/lib/airtable"
import { PACKAGES, PACK_PROMO, promoBonusCredits } from "@cdp/core"
import { createNotification } from "@/app/actions/notifications"
import { sendEmail, purchaseReceiptEmail } from "@/lib/email"
import { db } from "@/lib/db"
import { adjustCredits, type CreditField } from "@/lib/credits"
import { createMemberRecordOnce } from "@/lib/member-record"
import { stripeWebhookProcessed } from "@/lib/db/schema"

/**
 * Grants credits/plan for a completed Stripe Checkout session. Idempotent —
 * safe to call from both the Stripe webhook AND synchronously from the
 * /purchase/success page (whichever gets there first wins; the Postgres
 * unique insert on stripeSessionId makes the second call a no-op). This
 * lets the success page guarantee credits exist before ever telling the
 * member "purchase complete," instead of racing the async webhook delivery.
 */
export async function fulfillCheckoutSession(
  session: Stripe.Checkout.Session,
): Promise<{ fulfilled: boolean; alreadyProcessed: boolean }> {
  const { userId, userEmail, itemId, itemType, sessions, sessionType } = session.metadata ?? {}

  if (!userId || !sessions) {
    console.error("[fulfillCheckoutSession] Missing metadata", session.metadata)
    return { fulfilled: false, alreadyProcessed: false }
  }

  // Idempotency — Stripe may retry delivery, and the success page may race the
  // webhook. A Postgres unique insert atomically claims this session; whichever
  // caller loses the race just returns early.
  const stripeSessionId = session.id
  // A database error here must throw (so Stripe retries). Only a real "already
  // claimed" may be treated as done, otherwise a paid purchase is dropped.
  const claimed = await db.insert(stripeWebhookProcessed).values({ stripeSessionId, userId })
    .onConflictDoNothing()
    .returning({ id: stripeWebhookProcessed.stripeSessionId })
  if (claimed.length === 0) return { fulfilled: true, alreadyProcessed: true }

  // The claim row above only proves no one ELSE is fulfilling this session —
  // it must not also mean "fulfillment is guaranteed to finish." If anything
  // below throws (a transient Airtable error, etc.), the claim has to be
  // released so a Stripe retry can actually redo the work, instead of seeing
  // the claim, assuming success, and permanently skipping a paid purchase.
  try {
    return await doFulfill()
  } catch (err) {
    await db.delete(stripeWebhookProcessed).where(eq(stripeWebhookProcessed.stripeSessionId, stripeSessionId)).catch(() => {})
    throw err
  }

  async function doFulfill(): Promise<{ fulfilled: boolean; alreadyProcessed: boolean }> {

  const SINGLE_CREDIT_FIELD_MAP: Record<string, keyof ClientFields> = {
    "private-30": "Single Credits 30",
    "private-45": "Single Credits 45",
    "private-60": "Single Credits 60",
    "private-90": "Single Credits 90",
  }
  const rawCount = parseInt(sessions, 10)

  const matchedPackage = itemType === "pack"
    ? PACKAGES.find((p) => p.id === itemId) ?? PACKAGES.find((p) => p.sessions === rawCount)
    : undefined
  // Promo bonus is judged by when checkout started (what the buyer was shown),
  // not when this webhook runs, so a slow webhook can't cost them the offer.
  const bonusCredits = matchedPackage ? promoBonusCredits(matchedPackage.id, session.created * 1000) : 0

  // For packs: creditAmount is the paid pack credits plus any promo bonus.
  // For single sessions: creditAmount is always 1 (one session of that type).
  const creditAmount = itemType === "pack" ? rawCount + bonusCredits : 1
  const pricePaid = (session.amount_total ?? 0) / 100

  // Find the member's Airtable record by User ID.
  // For parent accounts, the parent has no dancer record — look up their active child instead
  // so the credit lands on the child's record (which is what the booking flow checks).
  const safeId = userId.replace(/'/g, "\\'")
  let client = (await appBase.list<ClientFields>(TABLES.clients, {
    filterByFormula: `{User ID} = '${safeId}'`,
    maxRecords: 1,
    revalidate: 0,
  }))[0]

  if (!client && userEmail) {
    // Check if this is a parent purchasing on behalf of their child
    const safeEmail = userEmail.trim().toLowerCase().replace(/'/g, "\\'")
    const childRecords = await appBase.list<ClientFields>(TABLES.clients, {
      filterByFormula: `LOWER({Parent Email}) = '${safeEmail}'`,
      maxRecords: 1,
    })
    if (childRecords[0]) {
      client = childRecords[0]
    }
  }

  // Also check isParentAccount flag in DB — catches parents who signed up via the parent flow
  if (!client) {
    const { db: dbInst } = await import("@/lib/db")
    const { user: userTable } = await import("@/lib/db/schema")
    const { eq: eqOp } = await import("drizzle-orm")
    const [userRow] = await dbInst.select({ isParentAccount: userTable.isParentAccount, email: userTable.email })
      .from(userTable).where(eqOp(userTable.id, userId)).limit(1)
    if (userRow?.isParentAccount) {
      const safeEmail = (userRow.email ?? "").trim().toLowerCase().replace(/'/g, "\\'")
      const childRecords = await appBase.list<ClientFields>(TABLES.clients, {
        filterByFormula: `LOWER({Parent Email}) = '${safeEmail}'`,
        maxRecords: 1,
      })
      if (childRecords[0]) client = childRecords[0]
    }
  }

  // Non-parent new member: create a record so credits land.
  // Re-check by email first to avoid duplicate records from concurrent webhooks.
  if (!client && userEmail) {
    const safeEmail2 = userEmail.trim().toLowerCase().replace(/'/g, "\\'")
    const byEmail = (await appBase.list<ClientFields>(TABLES.clients, {
      filterByFormula: `LOWER({Email}) = '${safeEmail2}'`,
      maxRecords: 1,
    }))[0]
    if (byEmail) {
      client = byEmail
    } else {
      client = (await createMemberRecordOnce(userId, {
        Name: userEmail.split("@")[0],
        Email: userEmail,
        "Credits Remaining": 0,
      })).record
    }
  }

  // Use the child's User ID for plan/credit records when the purchaser is a parent
  const effectiveUserId = client?.fields["User ID"] || userId
  const effectiveEmail = client?.fields.Email || userEmail || ""

  // Never report success without somewhere to put the credits.
  if (!client) throw new Error(`No member record to credit for checkout ${stripeSessionId}`)

  const planName =
    itemType === "pack"
      ? `${rawCount}-Pack${bonusCredits > 0 ? ` + ${bonusCredits} free (${PACK_PROMO.label})` : ""}`
      : `Single ${sessionType?.replace("private-", "")}min`

  // Plan first, credits second: if either step fails, nothing is left granted
  // and Stripe's retry can safely start over.
  const plan = await createMemberPlan({
    userId: effectiveUserId,
    memberEmail: effectiveEmail,
    planName,
    sessions: creditAmount,
    pricePaid,
    source: "stripe",
    stripeSessionId,
    ...(matchedPackage?.expiryDays != null ? { expiryDays: matchedPackage.expiryDays } : {}),
  })

  // Single sessions go to their own length's balance; packs to pack credits.
  const singleField = itemType !== "pack" && sessionType ? SINGLE_CREDIT_FIELD_MAP[sessionType] : undefined
  let newBalance: number
  try {
    const result = await adjustCredits(client.id, (singleField ?? "Credits Remaining") as CreditField, singleField ? 1 : creditAmount)
    newBalance = result!.after
  } catch (err) {
    await appBase.destroy(TABLES.plans, plan.id).catch((e) => console.error("[fulfillCheckoutSession] orphan plan", plan.id, e))
    throw err
  }

  // The credits are granted. Nothing below may throw, or the claim would be
  // released and a retry would grant them a second time.
  try {
  // Bust the member's cached dashboard/profile data so the new credits show immediately
  revalidateTag(`member-${effectiveUserId}`, { expire: 0 })
  if (effectiveUserId !== userId) revalidateTag(`member-${userId}`, { expire: 0 })

  // In-app + push notification — send to the purchasing user (parent or dancer)
  createNotification({
    userId,
    type: "purchase_complete",
    title: "Purchase complete!",
    body: `Your ${planName} is ready. You have ${newBalance} credit${newBalance !== 1 ? "s" : ""} available.`,
    pushData: { route: "/member/plans" },
  }).catch(() => {})

  // Purchase receipt email — dancer is `to:`, parent CC'd if one exists
  if (userEmail) {
    // Airtable's Name can be blank for an Apple-relay sign-in whose name
    // wasn't saved yet when their Clients record was created — fall back
    // to the Postgres name (now reliably correct) before the raw email.
    let memberName = (client?.fields?.Name as string | undefined)?.trim() || undefined
    if (!memberName) {
      const { user: userTable } = await import("@/lib/db/schema")
      const [userRow] = await db.select({ name: userTable.name }).from(userTable).where(eq(userTable.id, userId)).limit(1)
      memberName = userRow?.name?.trim() || userEmail
    }
    const parentCC = (client?.fields?.["Parent Email"] as string | undefined) ?? undefined
    const { subject, html } = purchaseReceiptEmail({ memberName, planName, creditAmount, bonusCredits, pricePaid, newBalance })
    sendEmail({ to: userEmail, cc: parentCC, subject, html }).catch(() => {})
  }

  } catch (err) {
    console.error("[fulfillCheckoutSession] credits granted, but a follow-up step failed", stripeSessionId, err)
  }

  return { fulfilled: true, alreadyProcessed: false }
  }
}
