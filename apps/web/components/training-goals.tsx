"use client"

import { useState } from "react"
import { Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

// Same format as the app: one goal per line, optionally starting with one of these icons.
const ICONS = ["🎯", "🌀", "🤸", "🩰", "💃", "🔥", "💪", "🏆", "⭐", "✨", "🎭", "🎵"]
const SUGGESTIONS = ["Improve turns", "Audition prep", "Flexibility", "Technique", "Performance", "Stamina", "Choreography"]

type Goal = { icon: string; text: string }

function parseGoal(line: string): Goal {
  for (const icon of ICONS) if (line.startsWith(icon)) return { icon, text: line.slice(icon.length).trim() || line }
  return { icon: ICONS[0], text: line }
}

export function TrainingGoals({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const goals = value.split("\n").map((g) => g.trim()).filter(Boolean).map(parseGoal)
  // null = closed, -1 = adding, otherwise the index being edited
  const [editing, setEditing] = useState<number | null>(null)
  const [icon, setIcon] = useState(ICONS[0])
  const [text, setText] = useState("")

  const emit = (list: Goal[]) => onChange(list.map((g) => `${g.icon} ${g.text}`).join("\n"))
  const taken = (t: string) => goals.some((g, i) => i !== editing && g.text.toLowerCase() === t.toLowerCase())

  function open(index: number) {
    setEditing(index)
    setIcon(goals[index]?.icon ?? ICONS[0])
    setText(goals[index]?.text ?? "")
  }

  function commit(raw = text) {
    const t = raw.trim()
    if (!t || editing === null || taken(t)) return
    emit(editing === -1 ? [...goals, { icon, text: t }] : goals.map((g, i) => (i === editing ? { icon, text: t } : g)))
    setEditing(null)
  }

  function remove(index: number) {
    if (!window.confirm("Delete this goal?")) return
    emit(goals.filter((_, i) => i !== index))
    setEditing(null)
  }

  const tile = "relative flex min-h-28 flex-col items-start gap-2 rounded-xl border bg-card p-3 text-left"

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {goals.map((g, i) => (
          <div key={`${g.text}-${i}`} className="relative flex">
            <button type="button" onClick={() => open(i)} aria-label={`Edit goal ${g.text}`} className={cn(tile, "w-full hover:bg-muted/40", editing === i && "border-accent-foreground")}>
              <span className="flex size-9 items-center justify-center rounded-full bg-accent text-lg">{g.icon}</span>
              <span className="text-sm font-semibold break-words [overflow-wrap:anywhere]">{g.text}</span>
            </button>
            <button type="button" onClick={() => remove(i)} aria-label={`Remove goal ${g.text}`} className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => open(-1)} className={cn(tile, "border-dashed bg-transparent hover:bg-muted/40")}>
          <span className="flex size-9 items-center justify-center rounded-full bg-accent text-accent-foreground"><Plus className="size-4" /></span>
          <span className="text-sm font-semibold text-accent-foreground">{goals.length === 0 ? "Add your first goal" : "Add goal"}</span>
        </button>
      </div>

      {editing !== null && (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3">
          <p className="text-xs font-semibold text-muted-foreground">{editing === -1 ? "Pick an icon" : "Edit goal"}</p>
          <div className="flex flex-wrap gap-2">
            {ICONS.map((ic) => (
              <button key={ic} type="button" aria-pressed={icon === ic} onClick={() => setIcon(ic)} className={cn("flex size-9 items-center justify-center rounded-lg border text-lg", icon === ic && "border-accent-foreground bg-accent")}>
                {ic}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              key={editing}
              autoFocus
              value={text}
              maxLength={80}
              aria-label="Goal"
              placeholder="e.g. Improve turns"
              onChange={(e) => setText(e.target.value)}
              // Enter finishes the goal rather than submitting the whole profile form.
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); commit() }
                if (e.key === "Escape") setEditing(null)
              }}
            />
            <Button type="button" onClick={() => commit()} disabled={!text.trim() || taken(text.trim())}>
              {editing === -1 ? "Add" : "Done"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
          {editing === -1 && (
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.filter((s) => !taken(s)).map((s) => (
                <button key={s} type="button" onClick={() => commit(s)} className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted/40">
                  + {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}
