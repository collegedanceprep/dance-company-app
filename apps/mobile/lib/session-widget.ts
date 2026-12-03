import type { Booking } from "@/components/BookingDetailModal"

export type PrepMasterSource = { id: string; date: string; time: string; utcDatetime?: string | null; status: string; dancerName: string }

export type MonthSource = { date?: string | null; time?: string | null; utcDatetime?: string | null; status?: string | null }

export function publishMonthStats(_bookings: MonthSource[]) {}
export function publishSessions(_bookings: Booking[]) {}
export function publishPrepMasterSessions(_bookings: PrepMasterSource[]) {}
export function clearSessionWidget() {}
export function setWidgetView(_view: WidgetView) {}
export async function refreshWidgets() {}
export type WidgetView = "admin" | "portal" | "member" | null
