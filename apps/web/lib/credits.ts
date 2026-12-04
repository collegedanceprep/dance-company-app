import { TABLES, appBase, type BookingFields, type ClientFields } from "@/lib/airtable"
import { withLock } from "@/lib/lock"

/**
 * Every change to a member's credit balance goes through this file.
 * Airtable has no "add 1 to this number", so each change must read the balance
 * and write the new one. Doing that under a per-record lock stops two changes
 * (a purchase and a booking, two bookings, a refund and an admin edit) from
 * reading the same old balance and overwriting each other.
 */

export type CreditField =
  | "Credits Remaining"
  | "Single Credits 30"
  | "Single Credits 45"
  | "Single Credits 60"
  | "Single Credits 90"

const round = (n: number) => Math.round(n * 100) / 100

async function readBalance(recordId: string, field: CreditField) {
  const record = await appBase.get<ClientFields>(TABLES.clients, recordId, 0)
  return Number(record.fields[field] ?? 0)
}

async function writeBalance(recordId: string, field: CreditField, value: number) {
  await appBase.update<ClientFields>(TABLES.clients, recordId, { [field]: value } as Partial<ClientFields>)
}

/**
 * Adds (or, with a negative delta, takes) credits from the live balance.
 * Returns null, changing nothing, if there aren't enough to take. With
 * `floorAtZero` it takes whatever is there instead.
 */
export function adjustCredits(
  recordId: string,
  field: CreditField,
  delta: number,
  { floorAtZero = false } = {},
): Promise<{ before: number; after: number } | null> {
  return withLock(`credits:${recordId}`, async () => {
    const before = await readBalance(recordId, field)
    let after = round(before + delta)
    if (after < 0) {
      if (!floorAtZero) return null
      after = 0
    }
    await writeBalance(recordId, field, after)
    return { before, after }
  })
}

/**
 * Sets an exact balance (an admin typing a number). If `expected` is given and
 * the live balance no longer matches it, nothing changes: the admin was looking
 * at an out-of-date number.
 */
export function setCredits(
  recordId: string,
  field: CreditField,
  value: number,
  expected?: number,
): Promise<{ ok: boolean; before: number }> {
  return withLock(`credits:${recordId}`, async () => {
    const before = await readBalance(recordId, field)
    if (expected !== undefined && round(expected) !== round(before)) return { ok: false, before }
    await writeBalance(recordId, field, round(value))
    return { ok: true, before }
  })
}

/**
 * Changes a booking only if it is still open (or still has `onlyFrom` status).
 * Returns false if someone else got there first. Anything that refunds a credit
 * must do so only after this returns true, so one booking is refunded once.
 */
export function updateOpenBooking(
  bookingId: string,
  fields: Partial<BookingFields>,
  { onlyFrom }: { onlyFrom?: string } = {},
): Promise<boolean> {
  return withLock(`booking:${bookingId}`, async () => {
    const booking = await appBase.get<BookingFields>(TABLES.bookings, bookingId, 0)
    const status = (booking.fields.Status ?? "").toLowerCase()
    if (status.startsWith("cancelled") || status === "declined") return false
    if (onlyFrom && status !== onlyFrom.toLowerCase()) return false
    await appBase.update<BookingFields>(TABLES.bookings, bookingId, fields)
    return true
  })
}
