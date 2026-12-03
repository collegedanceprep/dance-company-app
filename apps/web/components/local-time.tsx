"use client"

import { useEffect, useState } from "react"
import { timezoneAbbrOn, COMPANY_TIMEZONE } from "@/lib/time"

/**
 * Renders a booking time in the viewer's local timezone.
 * Prefers utcDatetime (ISO string) for accuracy; falls back to raw slot string.
 */
export function LocalTime({
  slot,
  dateIso,
  utcDatetime,
  className,
}: {
  slot: string
  dateIso: string
  utcDatetime?: string | null
  className?: string
}) {
  const [localSlot, setLocalSlot] = useState(slot)
  const [abbr, setAbbr] = useState("")

  useEffect(() => {
    try {
      if (utcDatetime) {
        const d = new Date(utcDatetime)
        const formatted = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
        setLocalSlot(formatted)
        setAbbr(timezoneAbbrOn(d))
      } else {
        // No UTC value: the stored time is in company time, so label it as such rather than convert it.
        setLocalSlot(slot)
        setAbbr(timezoneAbbrOn(new Date(`${dateIso}T12:00:00`), COMPANY_TIMEZONE))
      }
    } catch {
      setLocalSlot(slot)
    }
  }, [slot, dateIso, utcDatetime])

  return (
    <span className={className}>
      {localSlot}
      {abbr && <span className="ml-1 text-xs opacity-60">{abbr}</span>}
    </span>
  )
}
