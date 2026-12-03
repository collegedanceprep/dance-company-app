"use client"

import { useState } from "react"
import { Check, GraduationCap, Plus, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { getUniversityColor } from "@/lib/university-colors"
import { getUniversityLogo, UNIVERSITIES, UNIVERSITY_ALIASES } from "@/lib/universities"
import { cn } from "@/lib/utils"

const DISCLAIMER =
  "College Dance Prep is not affiliated with or endorsed by any of these schools. Logos are trademarks of their respective institutions and are shown for identification only."

function Logo({ school, large }: { school: string; large?: boolean }) {
  const logo = getUniversityLogo(school)
  const color = getUniversityColor(school).bg
  return (
    <span
      className={cn("flex shrink-0 items-center justify-center rounded-full border-2 bg-white", large ? "size-20" : "size-16")}
      style={{ borderColor: color }}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className={cn("object-contain", large ? "size-14" : "size-11")} />
      ) : (
        <GraduationCap className="size-6" style={{ color }} />
      )}
    </span>
  )
}

// Two lines tall even for short names, so logos and names line up across tiles.
const NAME = "flex h-9 items-start justify-center text-center text-sm font-bold leading-[18px] line-clamp-2"
const TILE = "relative flex flex-col items-center gap-2 rounded-xl border bg-card px-3 pt-6 pb-2"

export function DreamSchools({ value, onChange, schools = UNIVERSITIES }: { value: string[]; onChange: (next: string[]) => void; schools?: string[] }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  const q = query.trim().toLowerCase()
  const filtered = q
    ? schools.filter((u) => `${u} ${UNIVERSITY_ALIASES[u] ?? ""}`.toLowerCase().includes(q))
    : schools

  const toggle = (u: string) => onChange(value.includes(u) ? value.filter((x) => x !== u) : [...value, u])

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {value.map((u) => (
          <div key={u} className={TILE}>
            <button type="button" onClick={() => toggle(u)} aria-label={`Remove ${u}`} className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
            <Logo school={u} />
            <span className={NAME}>{u}</span>
          </div>
        ))}
        <button type="button" onClick={() => setOpen(true)} className={cn(TILE, "border-dashed bg-transparent hover:bg-muted/40")}>
          <span className="flex size-16 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Plus className="size-5" />
          </span>
          <span className={cn(NAME, "text-accent-foreground")}>{value.length === 0 ? "Add your dream schools" : "Add school"}</span>
        </button>
      </div>

      <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }}>
        <SheetContent side="right" className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          <SheetHeader className="border-b p-4">
            <SheetTitle>Dream Schools{value.length ? ` (${value.length})` : ""}</SheetTitle>
          </SheetHeader>
          <div className="relative p-4 pb-0">
            <Search className="absolute left-7 top-1/2 mt-2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search schools" aria-label="Search schools" className="pl-9" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {filtered.length === 0 ? (
              <p className="pt-8 text-center text-muted-foreground">No schools match &quot;{query.trim()}&quot;</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {filtered.map((u) => {
                  const selected = value.includes(u)
                  return (
                    <button key={u} type="button" aria-pressed={selected} onClick={() => toggle(u)} className={cn(TILE, "hover:bg-muted/40", selected && "border-accent-foreground ring-1 ring-accent-foreground")}>
                      <Logo school={u} large />
                      <span className={NAME}>{u}</span>
                      {selected && (
                        <span className="absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-accent-foreground text-background">
                          <Check className="size-3" />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <p className="border-t px-4 py-3 text-center text-[11px] leading-4 text-muted-foreground">{DISCLAIMER}</p>
        </SheetContent>
      </Sheet>

      <p className="text-[11px] leading-4 text-muted-foreground">{DISCLAIMER}</p>
    </>
  )
}
