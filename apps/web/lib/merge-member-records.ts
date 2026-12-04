import { TABLES, appBase, type ClientFields, type PlanFields } from "@/lib/airtable"
import { adjustCredits, type CreditField } from "@/lib/credits"

const FIELDS: CreditField[] = ["Credits Remaining", "Single Credits 30", "Single Credits 45", "Single Credits 60", "Single Credits 90"]

/**
 * Moves the member data of one login onto another when accounts are merged.
 * If both already have a Members record, the credits are added together on the
 * target's record so none are left on a record the app won't read.
 */
export async function mergeMemberRecords(fromId: string, intoId: string, intoEmail: string) {
  const byUser = (id: string) => `{User ID} = '${id.replace(/'/g, "\\'")}'`
  const [from, into] = await Promise.all(
    [fromId, intoId].map((id) => appBase.list<ClientFields>(TABLES.clients, { filterByFormula: byUser(id), revalidate: 0 })),
  )
  let target = into[0]
  for (const record of from) {
    if (!target) {
      target = record
      await appBase.update<ClientFields>(TABLES.clients, record.id, { "User ID": intoId, Email: intoEmail })
      continue
    }
    for (const field of FIELDS) {
      const amount = Number(record.fields[field] ?? 0)
      if (amount <= 0) continue
      // Take it off the old record before adding it, so a retry can't add it twice.
      if (await adjustCredits(record.id, field, -amount)) await adjustCredits(target.id, field, amount)
    }
    await appBase.destroy(TABLES.clients, record.id)
  }
  const plans = await appBase.list<PlanFields>(TABLES.plans, { filterByFormula: byUser(fromId), revalidate: 0 })
  for (const plan of plans) {
    await appBase.update<PlanFields>(TABLES.plans, plan.id, { "User ID": intoId, "Member Email": intoEmail })
  }
}
