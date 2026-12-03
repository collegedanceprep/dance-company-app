"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createBooking } from "@/app/actions/booking"
import { slotsForDate, type DayAvailability } from "@/lib/availability"
import { planDisplayStatus } from "@/lib/plan-utils"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { Check, ChevronLeft, ChevronRight, Loader2, Package, Ticket } from "lucide-react"
import { slotToLocalTime, slotToInstant, localTimezoneAbbr, COMPANY_TIMEZONE } from "@/lib/time"
import type { MemberPlan } from "@/lib/airtable"

type CreditOption = { plan: MemberPlan }

// Same colors as the home credit tiles and the app.
const SINGLE_COLORS: Record<string, string> = { "30": "#0891b2", "45": "#8b5cf6", "60": "#ec4899", "90": "#ea580c" }
const PACK_COLOR = "#059669"

function toIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// Returns the Sunday that starts the week containing `date`.
function weekStart(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - d.getDay())
  return d
}

// Builds the 7 calendar days for a week starting on `sunday`.
function buildWeekDays(sunday: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday)
    d.setDate(sunday.getDate() + i)
    return d
  })
}

export function BookingFlow({
  prepMasterId,
  prepMasterName,
  prepMasterTimezone,
  week,
  bookedSlots,
  credits,
  plans,
  initialPlanId,
}: {
  prepMasterId: string
  prepMasterName: string
  prepMasterTimezone: string
  week: DayAvailability[]
  bookedSlots: Record<string, string[]>
  credits: number
  plans: MemberPlan[]
  initialPlanId?: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }, [])
  // Dates and time zone come from the viewer's device, so render them only after mount.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const tzAbbr = mounted ? localTimezoneAbbr() : ""
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [notes, setNotes] = useState("")
  const [selectedOption, setSelectedOption] = useState<CreditOption | null>(() => {
    const plan = plans.find((p) => p.id === initialPlanId && planDisplayStatus(p) === "Active")
    return plan ? { plan } : null
  })
  const [selectedDuration, setSelectedDuration] = useState<"private-30" | "private-45" | "private-60" | "private-90" | null>(null)

  const DURATIONS: { value: "private-30" | "private-45" | "private-60" | "private-90"; label: string }[] = [
    { value: "private-30", label: "30 min" },
    { value: "private-45", label: "45 min" },
    { value: "private-60", label: "60 min" },
    { value: "private-90", label: "90 min" },
  ]

  // Build credit options — every active plan is a selectable option
  const creditOptions = useMemo<CreditOption[]>(() => {
    return plans
      .filter((p) => planDisplayStatus(p) === "Active")
      .map((plan) => ({ plan }))
  }, [plans])

  const effectiveOption = selectedOption ?? (creditOptions.length === 1 ? creditOptions[0] : null)
  const showCreditStep = creditOptions.length > 1
  const noStructuredCredits = creditOptions.length === 0 && credits > 0

  // Week navigation
  const currentSunday = useMemo(() => {
    const s = weekStart(today)
    s.setDate(s.getDate() + weekOffset * 7)
    return s
  }, [today, weekOffset])

  const weekDays = useMemo(() => buildWeekDays(currentSunday), [currentSunday])

  const weekLabel = useMemo(() => {
    const start = weekDays[0]
    const end = weekDays[6]
    const sameMonth = start.getMonth() === end.getMonth()
    const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", opts)
    if (sameMonth) {
      return `${fmt(start, { month: "long" })} ${start.getDate()}–${end.getDate()}, ${start.getFullYear()}`
    }
    return `${fmt(start, { month: "short", day: "numeric" })} – ${fmt(end, { month: "short", day: "numeric", year: "numeric" })}`
  }, [weekDays])

  // Slots per day in the current week
  const weekSlots = useMemo(() => {
    return weekDays.map((d) => {
      const iso = toIso(d)
      const isPast = d < today
      // Drop times that have already started (compared as real moments, so any time zone works).
      const slots = isPast ? [] : slotsForDate(iso, week).filter((slot) => slotToInstant(slot, iso, prepMasterTimezone).getTime() > Date.now())
      const taken = new Set(bookedSlots[iso] ?? [])
      return { date: d, iso, slots, taken, isPast }
    })
  }, [weekDays, week, bookedSlots, today, prepMasterTimezone])

  const canGoBack = weekOffset > 0

  function planSessionType(planName: string): import("@/lib/session-types").SessionType {
    if (planName.includes("30")) return "private-30"
    if (planName.includes("45")) return "private-45"
    if (planName.includes("60")) return "private-60"
    if (planName.includes("90")) return "private-90"
    return "private-60"
  }

  // If the active plan is a single per-private session, lock duration to that length
  const lockedDuration = useMemo<"private-30" | "private-45" | "private-60" | "private-90" | null>(() => {
    const plan = effectiveOption?.plan
    if (!plan) return null
    const st = planSessionType(plan.planName)
    if (st === "private-60") return null
    return st as "private-30" | "private-45" | "private-60" | "private-90"
  }, [effectiveOption])

  const activeDuration = lockedDuration ?? selectedDuration

  const canSubmit = selectedDate && selectedTime && activeDuration && (effectiveOption || noStructuredCredits) && !isPending

  function selectDate(iso: string) {
    if (iso !== selectedDate) setSelectedTime(null)
    setSelectedDate(iso)
  }

  const selectedDay = weekSlots.find((d) => d.iso === selectedDate)
  const openSlots = selectedDay?.slots.filter((slot) => !selectedDay.taken.has(slot)) ?? []
  const dateLabel = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
    : ""

  function changeWeek(delta: number) {
    setWeekOffset((w) => w + delta)
    setSelectedDate(null)
    setSelectedTime(null)
  }

  function handleConfirm() {
    if (!selectedDate || !selectedTime) return
    startTransition(async () => {
      const plan = effectiveOption?.plan
      const result = await createBooking({
        prepMasterId,
        prepMasterName,
        date: selectedDate,
        time: selectedTime,
        notes,
        planId: plan?.id,
        planSessions: plan?.sessions,
        sessionType: activeDuration ?? (plan ? planSessionType(plan.planName) : "private-60"),
      })
      if (result.ok) {
        toast.success("Session booked!", {
          description: `Your request with ${prepMasterName} has been sent. 1 credit used.`,
        })
        // Give the toast a moment to actually render before navigating away —
        // an immediate push/refresh can unmount it before it's ever visible,
        // especially on mobile web, making a successful booking look like it
        // silently failed.
        setTimeout(() => {
          router.push("/dashboard")
          router.refresh()
        }, 1200)
      } else if (result.error === "NO_CREDITS") {
        toast.error("Out of credits", { description: "Purchase a package to book more sessions." })
        setTimeout(() => router.push("/dashboard/packages"), 1200)
      } else {
        toast.error("Couldn't book session", { description: result.error })
        router.refresh()
      }
    })
  }

  let stepOffset = showCreditStep ? 1 : 0

  return (
    <div className="flex flex-col gap-6">
      {/* Credit selector — only shown when member has multiple active plans to choose from */}
      {showCreditStep && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <StepBadge n={1} done={!!effectiveOption} />
            <h2 className="font-heading text-lg font-bold tracking-tight">Choose your credit</h2>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {creditOptions.map((opt) => {
              const active = effectiveOption?.plan.id === opt.plan.id
              const single = opt.plan.sessions === 1
              const color = single ? SINGLE_COLORS[opt.plan.planName.match(/30|45|60|90/)?.[0] ?? "60"] : PACK_COLOR
              const Icon = single ? Ticket : Package
              const count = single ? 1 : Math.max(0, credits)
              const expiry = opt.plan.expiresAt
                ? new Date(opt.plan.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                : null
              return (
                <button
                  key={opt.plan.id}
                  type="button"
                  aria-pressed={active}
                  // Tap again to unselect.
                  onClick={() => setSelectedOption(active ? null : opt)}
                  className={cn("flex flex-col gap-0.5 rounded-xl border-2 p-3 text-left transition-colors", !active && "border-border bg-card text-muted-foreground hover:border-muted-foreground/50")}
                  style={active ? { borderColor: color, backgroundColor: `${color}33` } : undefined}
                >
                  <span className="flex h-4 items-center justify-between" style={active ? { color } : undefined}>
                    <Icon className="size-4" />
                    {active && <Check className="size-4" strokeWidth={3} />}
                  </span>
                  <span className="truncate font-heading text-sm font-bold leading-6" style={active ? { color } : undefined} title={opt.plan.planName}>{opt.plan.planName}</span>
                  <span className={cn("text-xs font-semibold", active && "text-foreground")}>{count} {count === 1 ? "credit" : "credits"} left</span>
                  {expiry && <span className="text-[11px] text-muted-foreground">Expires {expiry}</span>}
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Single-option banner */}
      {noStructuredCredits && (
        <div className="flex items-center gap-2 rounded-lg bg-accent/40 px-4 py-2.5 text-sm">
          <Ticket className="size-4 text-primary" />
          <span>
            You have <span className="font-semibold">{credits}</span>{" "}
            {credits === 1 ? "credit" : "credits"}. This booking uses 1.
          </span>
        </div>
      )}

      {!showCreditStep && !noStructuredCredits && effectiveOption && (
        <div className="flex items-center gap-2 rounded-lg bg-accent/40 px-4 py-2.5 text-sm">
          <Package className="size-4 text-primary" />
          <span>
            Using <span className="font-semibold">{effectiveOption.plan.planName}</span>. This booking uses 1 credit.
          </span>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <StepBadge n={1 + stepOffset} done={!!(selectedDate && selectedTime)} />
          <h2 className="font-heading text-lg font-bold tracking-tight">Pick a date &amp; time</h2>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => changeWeek(-1)}
              disabled={!canGoBack}
              className="grid size-8 place-items-center rounded-full border transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-30"
              aria-label="Previous week"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-sm font-semibold">{mounted ? weekLabel : ""}</span>
            <button
              type="button"
              onClick={() => changeWeek(1)}
              className="grid size-8 place-items-center rounded-full border transition-colors hover:bg-muted"
              aria-label="Next week"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="grid min-h-[68px] grid-cols-7 gap-1 sm:gap-2">
            {mounted && weekSlots.map(({ date, iso, slots, taken, isPast }) => {
              const isSelected = selectedDate === iso
              const available = !isPast && slots.some((slot) => !taken.has(slot))
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={!available}
                  aria-pressed={isSelected}
                  aria-label={date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                  onClick={() => selectDate(iso)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl border py-2 transition-colors",
                    isSelected ? "border-primary bg-primary text-primary-foreground" : available ? "hover:border-primary" : "border-transparent text-muted-foreground opacity-40",
                  )}
                >
                  <span className="text-[11px] font-semibold uppercase">{date.toLocaleDateString("en-US", { weekday: "short" })}</span>
                  <span className="font-heading text-base font-bold leading-none">{date.getDate()}</span>
                  <span className={cn("size-1 rounded-full", available && !isSelected ? "bg-primary" : "bg-transparent")} />
                </button>
              )
            })}
          </div>

          <div className="border-t pt-3">
            {!selectedDate ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Select a date to see available times.</p>
            ) : openSlots.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No available times this day.</p>
            ) : (
              <>
                <p className="text-sm font-semibold">{dateLabel}</p>
                <p className="mb-3 text-xs text-muted-foreground">Times shown in your local time zone ({tzAbbr}).</p>
                <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
                  {openSlots.map((slot) => {
                    const isSelected = selectedTime === slot
                    return (
                      <button
                        key={slot}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedTime(slot)}
                        className={cn("rounded-lg border py-2 text-sm font-semibold transition-colors", isSelected ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary")}
                      >
                        {slotToLocalTime(slot, selectedDate, prepMasterTimezone)}
                      </button>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Session duration */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <StepBadge n={2 + stepOffset} done={!!activeDuration} />
          <h2 className="font-heading text-lg font-bold tracking-tight">Session length</h2>
        </div>
        <div className="flex gap-2">
          {DURATIONS.map((d) => {
            const isLocked = !!lockedDuration
            const isSelected = activeDuration === d.value
            const isDisabled = isLocked && d.value !== lockedDuration
            return (
              <button
                key={d.value}
                type="button"
                onClick={() => !isLocked && setSelectedDuration(d.value)}
                disabled={isDisabled}
                className={cn(
                  "flex flex-1 flex-col items-center rounded-lg border px-3 py-3 text-sm transition-colors",
                  isSelected ? "border-accent-foreground bg-accent" : "bg-card hover:border-accent-foreground/50",
                  isDisabled && "opacity-25 cursor-not-allowed pointer-events-none hover:border-border",
                )}
              >
                <span className={cn("font-bold text-base", isSelected ? "text-accent-foreground" : isDisabled ? "line-through text-muted-foreground" : "text-foreground")}>{d.label}</span>
              </button>
            )
          })}
        </div>
        {lockedDuration && (
          <p className="text-xs text-muted-foreground">Duration is fixed for this session type.</p>
        )}
      </section>

      {/* Notes */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <StepBadge n={3 + stepOffset} done={false} />
          <h2 className="font-heading text-lg font-bold tracking-tight">Anything we should know?</h2>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="notes" className="sr-only">Session notes</Label>
          <Textarea
            id="notes"
            placeholder="Goals for the session, focus areas, choreography you're working on…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
          />
        </div>
      </section>

      <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-xl border bg-popover p-3 shadow-lg sm:bottom-4 sm:p-4">
        <div className="min-w-0 text-xs sm:text-sm">
          {selectedDate && selectedTime ? (
            <>
              <p className="font-semibold">
                {dateLabel} · {slotToLocalTime(selectedTime, selectedDate, prepMasterTimezone)} {tzAbbr}
                {activeDuration && ` · ${DURATIONS.find((d) => d.value === activeDuration)?.label}`}
              </p>
              <p className="text-muted-foreground">with {prepMasterName}</p>
            </>
          ) : (
            <p className="text-muted-foreground">Select a date, time, and length to continue.</p>
          )}
        </div>
        <Button size="lg" disabled={!canSubmit} onClick={handleConfirm} className="shrink-0">
          {isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Confirm<span className="hidden sm:inline"> booking</span>
        </Button>
      </div>
    </div>
  )
}

function StepBadge({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      className={cn(
        "grid size-6 place-items-center rounded-full text-xs font-bold",
        done ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground",
      )}
      aria-hidden="true"
    >
      {done ? <Check className="size-3.5" /> : n}
    </span>
  )
}
