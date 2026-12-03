// Mirrors apps/mobile/lib/universities.ts and university-logos.ts; logos live in public/universities.
// Schools CDP PrepMasters represent / members can pick as dream schools.
export const UNIVERSITIES = [
  "Alabama","Arizona","ASU","Boise","Cal Baptist","Cal Poly","Cincinnati","Coastal Carolina",
  "CSU","CU Boulder","ECU","FIU","Florida","FSU","GCU","Illinois",
  "Indiana","Iowa State","Kansas State","Kansas University","Kentucky","Louisville","LSU Tiger Girls","Mississippi State",
  "Missouri","NC State","Oklahoma State","Ole Miss","Ohio State Club Team","Oklahoma","Oregon","Penn State",
  "Pitt","Purdue","Samford","Sam Houston State","San Diego","SDSU","South Carolina","TCU",
  "Tennessee","Texas","Texas State","U Miami","UCLA","UCSB","UK","UNC",
  "UNLV","Utah","Vanderbilt","Virginia Tech","Washington","Western Michigan","Wisconsin","WVU",
  "Wichita State",
]

// Extra search words so "arizona state" finds ASU, "colorado state" finds CSU, etc.
export const UNIVERSITY_ALIASES: Record<string, string> = {
  ASU: "arizona state", CSU: "colorado state", ECU: "east carolina", FSU: "florida state", GCU: "grand canyon",
  SDSU: "san diego state", UCSB: "uc santa barbara santa barbara", UK: "kentucky", WVU: "west virginia",
  UNLV: "las vegas nevada", Pitt: "pittsburgh", "U Miami": "miami hurricanes", "LSU Tiger Girls": "louisiana state",
  "Ole Miss": "mississippi", "Kansas University": "kansas ku", "Boise": "boise state", "CU Boulder": "colorado boulder",
  "Ohio State Club Team": "ohio state", "Sam Houston State": "sam houston", "Texas State": "texas state",
  "Cal Baptist": "california baptist cbu", "Cal Poly": "california polytechnic", FIU: "florida international", Illinois: "uiuc", Missouri: "mizzou", "Oklahoma State": "osu cowboys", "San Diego": "usd toreros", Texas: "ut austin longhorns", UNC: "north carolina chapel hill",
}

const BY_NAME: Record<string, string> = {
  "Alabama": "alabama",
  "Arizona": "arizona",
  "ASU": "arizona-state",
  "Boise": "boise-state",
  "Cincinnati": "cincinnati",
  "Coastal Carolina": "coastal-carolina",
  "CSU": "colorado-state",
  "CU Boulder": "cu-boulder",
  "ECU": "east-carolina",
  "Florida": "florida",
  "FSU": "florida-state",
  "GCU": "grand-canyon",
  "Indiana": "indiana",
  "Iowa State": "iowa-state",
  "Kansas State": "kansas-state",
  "Kansas University": "kansas",
  "Kentucky": "kentucky",
  "Louisville": "louisville",
  "LSU Tiger Girls": "lsu",
  "Mississippi State": "mississippi-state",
  "NC State": "nc-state",
  "Ole Miss": "ole-miss",
  "Ohio State Club Team": "ohio-state",
  "Oklahoma": "oklahoma",
  "Oregon": "oregon",
  "Penn State": "penn-state",
  "Pitt": "pitt",
  "Purdue": "purdue",
  "Samford": "samford",
  "Sam Houston State": "sam-houston",
  "SDSU": "san-diego-state",
  "South Carolina": "south-carolina",
  "TCU": "tcu",
  "Tennessee": "tennessee",
  "Texas State": "texas-state",
  "U Miami": "miami",
  "UCLA": "ucla",
  "UCSB": "uc-santa-barbara",
  "UK": "kentucky",
  "UNLV": "unlv",
  "Utah": "utah",
  "Vanderbilt": "vanderbilt",
  "Virginia Tech": "virginia-tech",
  "Washington": "washington",
  "Western Michigan": "western-michigan",
  "Wisconsin": "wisconsin",
  "WVU": "west-virginia",
  "Wichita State": "wichita-state",
  "Cal Baptist": "california-baptist",
  "Cal Poly": "cal-poly",
  "FIU": "fiu",
  "Illinois": "illinois",
  "Missouri": "missouri",
  "Oklahoma State": "oklahoma-state",
  "San Diego": "san-diego",
  "Texas": "texas",
  "UNC": "north-carolina",
  // Airtable also stores Kansas University as "KU".
  "KU": "kansas",
}

/** Logo path for a university name as stored in Airtable; undefined when we have none. */
export function getUniversityLogo(name: string): string | undefined {
  const file = BY_NAME[name]
  return file ? `/universities/${file}.png` : undefined
}

// Other spellings PrepMaster records use for a school already in the list.
const SAME_SCHOOL: Record<string, string> = {
  ku: "Kansas University", cinncinati: "Cincinnati", cincinatti: "Cincinnati", uc: "Cincinnati",
}

/** The built-in list plus any other school a PrepMaster represents, without duplicates. */
export function withPrepMasterSchools(schools: (string | undefined | null)[]): string[] {
  const byKey = new Map(UNIVERSITIES.map((name) => [name.toLowerCase(), name]))
  for (const school of schools) {
    const name = school?.trim()
    if (!name) continue
    const key = (SAME_SCHOOL[name.toLowerCase()] ?? name).toLowerCase()
    if (!byKey.has(key)) byKey.set(key, name)
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b))
}
