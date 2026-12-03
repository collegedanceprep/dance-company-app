// Official brand colors for each university in the CDP roster.
// bg: background hex, text: foreground color for legibility.
export type UniversityColor = { bg: string; text: string }

const COLORS: Record<string, UniversityColor> = {
  "Alabama":             { bg: "#9E1B32", text: "#ffffff" },
  "Arizona":             { bg: "#AB0520", text: "#ffffff" },
  "ASU":                 { bg: "#8C1D40", text: "#FFC627" },
  "Boise":               { bg: "#0033A0", text: "#ffffff" },
  "Cincinnati":          { bg: "#E00122", text: "#ffffff" },
  "Cinncinati":          { bg: "#E00122", text: "#ffffff" },
  "Cincinatti":          { bg: "#E00122", text: "#ffffff" },
  "UC":                  { bg: "#E00122", text: "#ffffff" },
  "Florida":             { bg: "#0021A5", text: "#FA4616" },
  "Iowa State":          { bg: "#C8102E", text: "#F1BE48" },
  "Kentucky":            { bg: "#0033A0", text: "#ffffff" },
  "Oklahoma":            { bg: "#841617", text: "#FDF9D8" },
  "TCU":                 { bg: "#4D1979", text: "#ffffff" },
  "Coastal Carolina":    { bg: "#006F71", text: "#ffffff" },
  "CSU":                 { bg: "#1E4D2B", text: "#C8C372" },
  "CU Boulder":          { bg: "#CFB87C", text: "#000000" },
  "ECU":                 { bg: "#592A8A", text: "#FDC82F" },
  "FSU":                 { bg: "#782F40", text: "#CEB888" },
  "GCU":                 { bg: "#522398", text: "#ffffff" },
  "Indiana":             { bg: "#990000", text: "#ffffff" },
  "Kansas State":        { bg: "#512888", text: "#ffffff" },
  "Kansas University":   { bg: "#0051A5", text: "#E8000D" },
  "Louisville":          { bg: "#AD0000", text: "#ffffff" },
  "LSU Tiger Girls":     { bg: "#461D7C", text: "#FDD023" },
  "Mississippi State":   { bg: "#660000", text: "#ffffff" },
  "NC State":            { bg: "#CC0000", text: "#ffffff" },
  "Ole Miss":            { bg: "#14213D", text: "#CE1126" },
  "Ohio State Club Team":{ bg: "#BB0000", text: "#ffffff" },
  "Oregon":              { bg: "#154733", text: "#FEE123" },
  "Penn State":          { bg: "#041E42", text: "#ffffff" },
  "Pitt":                { bg: "#003594", text: "#FFB81C" },
  "Purdue":              { bg: "#CEB888", text: "#000000" },
  "Samford":             { bg: "#00205B", text: "#ffffff" },
  "Sam Houston State":   { bg: "#F26522", text: "#ffffff" },
  "SDSU":                { bg: "#A6192E", text: "#ffffff" },
  "South Carolina":      { bg: "#73000A", text: "#ffffff" },
  "Tennessee":           { bg: "#FF8200", text: "#ffffff" },
  "Texas State":         { bg: "#501214", text: "#ffffff" },
  "U Miami":             { bg: "#005030", text: "#F47321" },
  "UCLA":                { bg: "#2774AE", text: "#FFD100" },
  "UCSB":                { bg: "#003660", text: "#FEBC11" },
  "UK":                  { bg: "#0033A0", text: "#ffffff" },
  "UNLV":                { bg: "#CE1126", text: "#ffffff" },
  "Utah":                { bg: "#CC0000", text: "#ffffff" },
  "Vanderbilt":          { bg: "#000000", text: "#C5A900" },
  "Virginia Tech":       { bg: "#861F41", text: "#E5751F" },
  "Washington":          { bg: "#4B2E83", text: "#E8D3A2" },
  "Western Michigan":    { bg: "#6C3D2E", text: "#D4A634" },
  "Wisconsin":           { bg: "#C5050C", text: "#ffffff" },
  "WVU":                 { bg: "#002855", text: "#EAAA00" },
  "Wichita State":       { bg: "#000000", text: "#F2A900" },
  "Cal Baptist": { bg: "#002554", text: "#A28D5B" },
  "Cal Poly": { bg: "#154734", text: "#BD8B13" },
  "FIU": { bg: "#081E3F", text: "#B6862C" },
  "Illinois": { bg: "#13294B", text: "#FF5F05" },
  "Missouri": { bg: "#000000", text: "#F1B82D" },
  "Oklahoma State": { bg: "#FF7300", text: "#000000" },
  "San Diego": { bg: "#002868", text: "#84BCE8" },
  "Texas": { bg: "#BF5700", text: "#ffffff" },
  "UNC": { bg: "#4B9CD3", text: "#ffffff" },
  "KU": { bg: "#0051A5", text: "#E8000D" },
}

const FALLBACK: UniversityColor = { bg: "#6b7280", text: "#ffffff" }

export function getUniversityColor(university: string): UniversityColor {
  return COLORS[university] ?? FALLBACK
}

export function getAllUniversities(): string[] {
  return Object.keys(COLORS).sort((a, b) => a.localeCompare(b))
}
