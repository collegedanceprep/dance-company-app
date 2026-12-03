import { getPrepMasters } from "@/lib/airtable"
import { UNIVERSITIES, withPrepMasterSchools } from "@/lib/universities"

/** Schools members can pick as dream schools. Falls back to the built-in list if Airtable fails. */
export async function getDreamSchoolOptions(): Promise<string[]> {
  try {
    return withPrepMasterSchools((await getPrepMasters()).map((pm) => pm.university))
  } catch {
    return UNIVERSITIES
  }
}
