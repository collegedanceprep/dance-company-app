// Schools CDP PrepMasters represent / members can pick as dream schools.
export const UNIVERSITIES = [
  "Alabama","Arizona","ASU","Boise","Cincinnati","Coastal Carolina","CSU","CU Boulder",
  "ECU","Florida","FSU","GCU","Indiana","Iowa State","Kansas State","Kansas University",
  "Kentucky","Louisville","LSU Tiger Girls","Mississippi State","NC State","Ole Miss",
  "Ohio State Club Team","Oklahoma","Oregon","Penn State","Pitt","Purdue","Samford",
  "Sam Houston State","SDSU","South Carolina","TCU","Tennessee","Texas State","U Miami",
  "UCLA","UCSB","UK","UNLV","Utah","Vanderbilt","Virginia Tech","Washington",
  "Western Michigan","Wisconsin","WVU","Wichita State",
]

// Extra search words so "arizona state" finds ASU, "colorado state" finds CSU, etc.
export const UNIVERSITY_ALIASES: Record<string, string> = {
  ASU: "arizona state", CSU: "colorado state", ECU: "east carolina", FSU: "florida state", GCU: "grand canyon",
  SDSU: "san diego state", UCSB: "uc santa barbara santa barbara", UK: "kentucky", WVU: "west virginia",
  UNLV: "las vegas nevada", Pitt: "pittsburgh", "U Miami": "miami hurricanes", "LSU Tiger Girls": "louisiana state",
  "Ole Miss": "mississippi", "Kansas University": "kansas ku", "Boise": "boise state", "CU Boulder": "colorado boulder",
  "Ohio State Club Team": "ohio state", "Sam Houston State": "sam houston", "Texas State": "texas state",
}
