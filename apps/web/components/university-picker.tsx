"use client"

import { useState } from "react"
import { ChevronRight, GraduationCap, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { getUniversityColor } from "@/lib/university-colors"
import { getUniversityLogo, UNIVERSITIES, UNIVERSITY_ALIASES } from "@/lib/universities"
import { cn } from "@/lib/utils"

const DISCLAIMER =
  "College Dance Prep is not affiliated with or endorsed by any of these schools. Logos are trademarks of their respective institutions and are shown for identification only."

function Logo({ school }: { school: string }) {
  const logo = getUniversityLogo(school)
  return (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-white">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className="size-10 object-contain" />
      ) : (
        <GraduationCap className="size-6" style={{ color: getUniversityColor(school).bg }} />
      )}
    </span>
  )
}

/** The PrepMaster's own school as a tile in school colors; click to choose another. */
export function UniversityPicker({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const q = query.trim().toLowerCase()
  const filtered = q ? UNIVERSITIES.filter((u) => `${u} ${UNIVERSITY_ALIASES[u] ?? ""}`.toLowerCase().includes(q)) : UNIVERSITIES
  const color = getUniversityColor(value)

  return (
    <>
      {value ? (
        <button type="button" onClick={() => setOpen(true)} aria-label={`University ${value}. Change`} className="flex items-center gap-3 rounded-xl p-3 text-left" style={{ backgroundColor: color.bg, color: color.text }}>
          <Logo school={value} />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold uppercase tracking-wide opacity-80">My university</span>
            <span className="block truncate font-heading text-lg font-bold">{value}</span>
          </span>
          <span className="text-sm font-bold">Change</span>
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-3 rounded-xl border border-dashed p-3 text-left hover:bg-muted/40">
          <span className="flex size-9 items-center justify-center rounded-full bg-accent text-accent-foreground"><GraduationCap className="size-4" /></span>
          <span className="flex-1 text-sm font-bold text-accent-foreground">Select your university</span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </button>
      )}
      <p className="text-[11px] leading-4 text-muted-foreground">{DISCLAIMER}</p>

      <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }}>
        <SheetContent side="right" className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          <SheetHeader className="border-b p-4"><SheetTitle>Select University</SheetTitle></SheetHeader>
          <div className="relative p-4 pb-0">
            <Search className="absolute left-7 top-1/2 mt-2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search schools" aria-label="Search schools" className="pl-9" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {filtered.length === 0 && <p className="pt-8 text-center text-muted-foreground">No schools match &quot;{query.trim()}&quot;</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((u) => (
                <button key={u} type="button" aria-pressed={value === u} onClick={() => { onChange(u); setOpen(false); setQuery("") }}
                  className={cn("flex flex-col items-center gap-2 rounded-xl border bg-card p-3 hover:bg-muted/40", value === u && "border-accent-foreground ring-1 ring-accent-foreground")}>
                  <span className="rounded-full border-2" style={{ borderColor: getUniversityColor(u).bg }}><Logo school={u} /></span>
                  <span className="line-clamp-2 h-9 text-center text-sm font-bold leading-[18px]">{u}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="border-t px-4 py-3 text-center text-[11px] leading-4 text-muted-foreground">{DISCLAIMER}</p>
        </SheetContent>
      </Sheet>
    </>
  )
}
