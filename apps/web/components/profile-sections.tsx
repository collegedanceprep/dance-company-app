"use client"

import type { ElementType, ReactNode } from "react"

export const FIELD = "h-auto rounded-none border-0 bg-transparent p-0 shadow-none focus-visible:ring-0 dark:bg-transparent"

export function Row({ icon: Icon, label, htmlFor, children }: { icon: ElementType; label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 focus-within:bg-muted/40">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-chart-2/10 text-chart-2">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <label htmlFor={htmlFor} className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
        {children}
      </div>
    </div>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-6">
      <h2 className="text-sm font-bold uppercase tracking-wide text-foreground">{title}</h2>
      {children}
    </section>
  )
}

