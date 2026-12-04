import { TABLES, appBase, type PlanFields } from "@/lib/airtable"
import { adjustCredits, type CreditField } from "@/lib/credits"

/**
 * Deletes a plan and takes its credits back from the right balance: a single
 * session from that length's balance, a pack from pack credits.
 */
export async function removePlanAndCredits(planId: string, memberId: string) {
  // Read everything from the stored plan, never from what the screen sent.
  const plan = await appBase.get<PlanFields>(TABLES.plans, planId, 0)
  const sessions = plan.fields.Sessions ?? 0
  const minutes = sessions === 1 ? plan.fields["Plan Name"]?.match(/(30|45|60|90)\s*-?\s*min/i)?.[1] : undefined
  const field = (minutes ? `Single Credits ${minutes}` : "Credits Remaining") as CreditField
  // Deleting first means a double click can only take the credits once.
  await appBase.destroy(TABLES.plans, planId)
  const result = await adjustCredits(memberId, field, minutes ? -1 : -sessions, { floorAtZero: true })
  return { field, balance: result?.after ?? 0 }
}
