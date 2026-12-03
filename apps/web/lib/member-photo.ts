import { db } from "@/lib/db"
import { memberPhoto } from "@/lib/db/schema"
import { inArray } from "drizzle-orm"

export const PHOTO_MIME = new Set(["image/jpeg", "image/png", "image/webp"])
export const PHOTO_MAX_BYTES = 1_500_000

/** Relative URL for a dancer photo. `v` busts caches after a change. */
export function memberPhotoUrl(recordId: string, updatedAt: Date): string {
  return `/api/member-photo/${encodeURIComponent(recordId)}?v=${updatedAt.getTime()}`
}

/** Map of recordId → photo URL for the given members (only those with a photo). */
export async function getMemberPhotoUrls(recordIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(recordIds.filter(Boolean))]
  if (ids.length === 0) return {}
  const rows = await db
    .select({ recordId: memberPhoto.recordId, updatedAt: memberPhoto.updatedAt })
    .from(memberPhoto)
    .where(inArray(memberPhoto.recordId, ids))
  return Object.fromEntries(rows.map((r) => [r.recordId, memberPhotoUrl(r.recordId, r.updatedAt)]))
}

// PrepMaster uploads share the table under a "pm:" key, so the public PrepMaster
// photo route can never return a dancer's photo.
export const pmPhotoKey = (workerId: string) => `pm:${workerId}`

export function pmPhotoUrl(workerId: string, updatedAt: Date): string {
  return `/api/pm-photo/${encodeURIComponent(workerId)}?v=${updatedAt.getTime()}`
}

/** Replace the website headshot with the PrepMaster's own upload, where there is one. */
export async function withPmPhotos<T extends { id: string; photoUrl?: string | null }>(workers: T[]): Promise<T[]> {
  if (workers.length === 0) return workers
  try {
    const rows = await db
      .select({ recordId: memberPhoto.recordId, updatedAt: memberPhoto.updatedAt })
      .from(memberPhoto)
      .where(inArray(memberPhoto.recordId, workers.map((w) => pmPhotoKey(w.id))))
    const uploaded = new Map(rows.map((r) => [r.recordId, r.updatedAt]))
    return workers.map((w) => {
      const at = uploaded.get(pmPhotoKey(w.id))
      return at ? { ...w, photoUrl: pmPhotoUrl(w.id, at) } : w
    })
  } catch (err) {
    // A photo lookup problem must never take down the PrepMaster lists.
    console.error("[pm-photo] lookup failed", err)
    return workers
  }
}
