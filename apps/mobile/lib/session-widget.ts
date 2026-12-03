import type { Booking } from "@/components/BookingDetailModal"

export type PrepMasterSource = { id: string; date: string; time: string; utcDatetime?: string | null; status: string; dancerName: string }

export type MonthSource = { date?: string | null; time?: string | null; utcDatetime?: string | null; status?: string | null }

export function publishMonthStats(_bookings: MonthSource[], _role: "admin" | "prepMaster") {}
export function publishSessions(_bookings: Booking[]) {}
export function publishPrepMasterSessions(_bookings: PrepMasterSource[]) {}
export function clearSessionWidget() {}
