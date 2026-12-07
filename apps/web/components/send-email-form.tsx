"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RichTextEditor } from "@/components/rich-text-editor"

type Audience = "dancers" | "prepmasters"
const LABEL: Record<Audience, string> = { dancers: "Dancers and parents", prepmasters: "PrepMasters" }
type Preview = { recipients: number; toAdd: number; toRemove: number; ready: boolean }
type History = { id: string; name: string; status: string; at: string }

async function call(payload: object) {
  const res = await fetch("/api/portal/send-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "Something went wrong")
  return data
}

export function SendEmailForm() {
  const [audience, setAudience] = useState<Audience>("dancers")
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [counts, setCounts] = useState<Record<Audience, number> | null>(null)
  const [history, setHistory] = useState<History[]>([])
  const [busy, setBusy] = useState<"" | "test" | "review" | "sync" | "send">("")
  const [preview, setPreview] = useState<Preview | null>(null)
  const [typed, setTyped] = useState("")
  const [done, setDone] = useState("")
  const [editorKey, setEditorKey] = useState(0)

  const loadInfo = () =>
    fetch("/api/portal/send-email").then((r) => r.json()).then((d) => { setCounts(d.counts); setHistory(d.history ?? []) }).catch(() => {})
  useEffect(() => { loadInfo() }, [])

  // Any edit invalidates a review: the confirmation always matches what will be sent.
  const reset = () => { setPreview(null); setTyped(""); setDone("") }
  const filled = subject.trim() && body.trim()

  async function run<T>(kind: typeof busy, fn: () => Promise<T>) {
    setBusy(kind)
    try { return await fn() } catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong") } finally { setBusy("") }
  }

  const sendTest = () => run("test", async () => {
    const r = await call({ action: "test", audience, subject, body })
    toast.success(`Test sent to ${r.to}`)
  })

  const review = () => run("review", async () => {
    setDone("")
    setPreview(await call({ action: "preview", audience }))
    setTyped("")
  })

  const updateLists = () => run("sync", async () => {
    for (let i = 0; i < 60; i++) {
      const r = await call({ action: "sync" })
      if (!r.remaining) break
      toast.message(`Updating lists… ${r.remaining} to go`, { id: "sync" })
    }
    toast.dismiss("sync")
    setPreview(await call({ action: "preview", audience }))
  })

  const send = () => run("send", async () => {
    const r = await call({ action: "send", audience, subject, body, expectedCount: preview?.recipients })
    setDone(`Sent to ${r.recipients} people (${r.audience}).`)
    setPreview(null); setTyped(""); setSubject(""); setBody(""); setEditorKey((k) => k + 1)
    loadInfo()
  })

  const outOfDate = preview && (!preview.ready || preview.toAdd > 0 || preview.toRemove > 0)
  const canSend = preview && !outOfDate && preview.recipients > 0 && typed.trim() === String(preview.recipients)

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label>Send to</Label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(LABEL) as Audience[]).map((k) => (
            <Button key={k} type="button" variant={audience === k ? "default" : "outline"} onClick={() => { setAudience(k); reset() }}>
              {LABEL[k]}{counts ? ` (${counts[k]})` : ""}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Active accounts only. Anyone who has unsubscribed is skipped automatically.</p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="subject">Subject</Label>
        <Input id="subject" value={subject} maxLength={200} onChange={(e) => { setSubject(e.target.value); reset() }} />
      </div>

      <div className="flex flex-col gap-2">
        <Label>Message</Label>
        <RichTextEditor key={editorKey} value={body} onChange={(h) => { setBody(h); reset() }} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={!filled || !!busy} onClick={sendTest}>{busy === "test" ? "Sending test…" : "Send me a test"}</Button>
        <Button type="button" disabled={!filled || !!busy} onClick={review}>{busy === "review" ? "Checking the list…" : "Review and send"}</Button>
      </div>

      {preview && (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          {outOfDate ? (
            <>
              <p className="text-sm">The {LABEL[audience].toLowerCase()} list needs updating first ({preview.toAdd} to add, {preview.toRemove} to remove).</p>
              <div><Button type="button" disabled={!!busy} onClick={updateLists}>{busy === "sync" ? "Updating…" : "Update lists"}</Button></div>
            </>
          ) : preview.recipients === 0 ? (
            <p className="text-sm">Nobody on this list can receive email right now.</p>
          ) : (
            <>
              <p className="text-sm font-medium">This will email {preview.recipients} {preview.recipients === 1 ? "person" : "people"} ({LABEL[audience]}). It can&apos;t be undone.</p>
              <div className="flex flex-col gap-2">
                <Label htmlFor="confirm">Type {preview.recipients} to confirm</Label>
                <Input id="confirm" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} className="max-w-32" />
              </div>
              <div><Button type="button" disabled={!canSend || !!busy} onClick={send}>{busy === "send" ? "Sending…" : `Send to ${preview.recipients}`}</Button></div>
            </>
          )}
        </div>
      )}

      {done && <p className="rounded-lg border border-green-600/40 bg-green-600/10 p-3 text-sm">{done}</p>}

      {history.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Recent sends</h2>
          <ul className="flex flex-col divide-y rounded-lg border text-sm">
            {history.map((h) => {
              const [subj, who, by, day] = h.name.split(" | ")
              return (
                <li key={h.id} className="flex flex-col gap-0.5 p-3">
                  <span className="font-medium">{subj}</span>
                  <span className="text-xs text-muted-foreground">{who} · sent by {by} · {day} · {h.status}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
