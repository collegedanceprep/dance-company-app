"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createBookingAsPrepMaster, type PastClient } from "@/app/actions/portal-booking"
import { slotsForDate, type DayAvailability } from "@/lib/availability"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { timezoneAbbrOn } from "@/lib/time"
import { cn } from "@/lib/utils"

function toIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// The seven days of the week `offset` weeks from this one, starting Sunday.
function weekDays(offset: number) {
  const sunday = new Date()
  sunday.setHours(0, 0, 0, 0)
  sunday.setDate(sunday.getDate() - sunday.getDay() + offset * 7)
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(sunday); d.setDate(sunday.getDate() + i); return d })
}

type Props = {
  clients: PastClient[]
  availability: DayAvailability[]
  /** The PrepMaster's own zone, which their availability hours are in. */
  timezone: string
}

export function PortalBookForm({ clients, availability, timezone }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [dancerEmail, setDancerEmail] = useState("")
  const [date, setDate] = useState("")
  const [time, setTime] = useState("")
  const [notes, setNotes] = useState("")
  const [weekOffset, setWeekOffset] = useState(0)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const days = weekDays(weekOffset)
  const tomorrow = new Date().setHours(24, 0, 0, 0)
  const timeSlots = date ? slotsForDate(date, availability) : []
  const zone = date ? timezoneAbbrOn(new Date(`${date}T12:00:00`), timezone) : ""
  const short = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" })

  function handleDateChange(val: string) {
    if (val !== date) setTime("")
    setDate(val)
  }

  function changeWeek(delta: number) {
    setWeekOffset((w) => w + delta)
    setDate("")
    setTime("")
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!dancerEmail || !date || !time) return
    startTransition(async () => {
      const result = await createBookingAsPrepMaster({ dancerEmail, date, time, notes })
      if (result.ok) {
        toast.success("Booking created successfully.")
        setTimeout(() => router.push("/portal"), 1200)
      } else {
        toast.error(result.error)
      }
    })
  }

  if (clients.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-center text-muted-foreground">
          You don&apos;t have any past clients yet. Once members book sessions with you, they&apos;ll appear here.
        </CardContent>
      </Card>
    )
  }

  const selectedClass = "border-primary bg-primary text-primary-foreground"

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <label htmlFor="book-member" className="font-heading text-lg font-bold">Member</label>
        <select
          id="book-member"
          className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          value={dancerEmail}
          onChange={(e) => setDancerEmail(e.target.value)}
          required
        >
          <option value="">Select a member…</option>
          {clients.map((c) => (
            <option key={c.email} value={c.email}>
              {c.name}{c.email && c.name !== c.email ? ` (${c.email})` : ""}
            </option>
          ))}
        </select>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-bold">Date &amp; time</h2>
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:p-4">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => changeWeek(-1)} disabled={weekOffset === 0} aria-label="Previous week" className="grid size-8 place-items-center rounded-full border hover:bg-muted disabled:opacity-30">
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-sm font-semibold">{mounted ? `${short(days[0])} – ${short(days[6])}` : ""}</span>
            <button type="button" onClick={() => changeWeek(1)} aria-label="Next week" className="grid size-8 place-items-center rounded-full border hover:bg-muted">
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="grid min-h-[68px] grid-cols-7 gap-1 sm:gap-2">
            {mounted && days.map((d) => {
              const iso = toIso(d)
              // Bookings start from tomorrow, on days with availability.
              const open = d.getTime() >= tomorrow && slotsForDate(iso, availability).length > 0
              const selected = date === iso
              return (
                <button key={iso} type="button" disabled={!open} aria-pressed={selected} onClick={() => handleDateChange(iso)}
                  aria-label={d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                  className={cn("flex flex-col items-center gap-1 rounded-xl border py-2", selected ? selectedClass : open ? "hover:border-primary" : "border-transparent text-muted-foreground opacity-40")}>
                  <span className="text-[11px] font-semibold uppercase">{d.toLocaleDateString("en-US", { weekday: "short" })}</span>
                  <span className="font-heading text-base font-bold leading-none">{d.getDate()}</span>
                </button>
              )
            })}
          </div>
          <div className="border-t pt-3">
            {!date ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Select a date to see available times.</p>
            ) : (
              <>
                <p className="mb-3 text-xs text-muted-foreground">Times shown in your availability time zone ({zone}).</p>
                <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
                  {timeSlots.map((t) => (
                    <button key={t} type="button" aria-pressed={time === t} onClick={() => setTime(t)}
                      className={cn("rounded-lg border py-2 text-sm font-semibold", time === t ? selectedClass : "hover:border-primary")}>
                      {t}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <label htmlFor="book-notes" className="font-heading text-lg font-bold">Notes <span className="text-sm font-normal text-muted-foreground">(optional)</span></label>
        <Textarea id="book-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any details for the member…" rows={3} />
      </section>

      <Button type="submit" size="lg" disabled={isPending || !dancerEmail || !date || !time}>
        {isPending ? "Creating…" : "Create booking"}
      </Button>
    </form>
  )
}
