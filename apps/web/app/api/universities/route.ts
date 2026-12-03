import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getDreamSchoolOptions } from "@/lib/dream-school-options"

/** Dream school choices for the mobile app. */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  return NextResponse.json({ schools: await getDreamSchoolOptions() })
}
