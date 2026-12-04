import { TABLES, appBase, type ClientFields } from "@/lib/airtable"
import { withLock } from "@/lib/lock"

/**
 * The one way to create a Members record for a signed-in user. Several requests
 * can arrive at once (dashboard, profile, approval, Stripe webhook), and a plain
 * "look, then create" let each of them make its own record. A lock makes them
 * take turns, and each looks again before creating.
 */
export async function createMemberRecordOnce(userId: string, fields: Partial<ClientFields> & { Email: string }) {
  return withLock(`member-record:${userId}`, async () => {

    const find = async (filterByFormula: string) =>
      (await appBase.list<ClientFields>(TABLES.clients, { filterByFormula, maxRecords: 1, revalidate: 0 }))[0]

    const byId = await find(`{User ID} = '${userId.replace(/'/g, "\\'")}'`)
    if (byId) return { record: byId, created: false }

    const email = fields.Email.trim().toLowerCase().replace(/'/g, "\\'")
    const byEmail = email ? await find(`LOWER({Email}) = '${email}'`) : undefined
    if (byEmail) {
      const claimed = await appBase.update<ClientFields>(TABLES.clients, byEmail.id, { "User ID": userId })
      return { record: claimed, created: false }
    }

    const record = await appBase.create<ClientFields>(TABLES.clients, { ...fields, "User ID": userId })
    return { record, created: true }
  })
}
