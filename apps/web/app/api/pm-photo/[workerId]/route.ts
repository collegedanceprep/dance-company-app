import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { memberPhoto } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { pmPhotoKey } from "@/lib/member-photo"

// GET a PrepMaster's uploaded photo. Public, like the website headshots it replaces
// (the booking screens load it without a session). Only "pm:" rows are reachable.
export async function GET(_req: Request, { params }: { params: Promise<{ workerId: string }> }) {
  const { workerId } = await params
  const [row] = await db.select().from(memberPhoto).where(eq(memberPhoto.recordId, pmPhotoKey(workerId)))
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 })

  return new NextResponse(Buffer.from(row.data, "base64"), {
    headers: {
      "Content-Type": row.mime,
      // URLs carry ?v= so a new photo shows up immediately.
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
