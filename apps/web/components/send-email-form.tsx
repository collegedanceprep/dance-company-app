"use client"

import { useEffect, useState } from "react"
import { Monitor, Smartphone, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RichTextEditor } from "@/components/rich-text-editor"

type Audience = "dancers" | "prepmasters"
type Target = Audience | "people"
const LABEL: Record<Audience, string> = { dancers: "Dancers and parents", prepmasters: "PrepMasters" }
type Person = { email: string; name: string; kind: string }
type Preview = { recipients: number; toAdd: number; toRemove: number; ready: boolean }
type History = { id: string; sentAt: string; sentByName: string; sentByEmail: string; audience: string; subject: string; recipientCount: number; failedCount: number }
type Detail = { html: string; recipients: { email: string; name: string }[] | null; failed: string[] }
const AUDIENCE_NAME: Record<string, string> = { dancers: "Dancers and parents", prepmasters: "PrepMasters", people: "Specific people" }

async function call(payload: object) {
  const res = await fetch("/api/portal/send-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "Something went wrong")
  return data
}

export function SendEmailForm() {
  const [audience, setAudience] = useState<Target>("dancers")
  const [buttonLabel, setButtonLabel] = useState("")
  const [buttonUrl, setButtonUrl] = useState("")
  const [people, setPeople] = useState<Person[] | null>(null)
  const [picked, setPicked] = useState<Person[]>([])
  const [find, setFind] = useState("")
  const [confirming, setConfirming] = useState(false)
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [counts, setCounts] = useState<Record<Audience, number> | null>(null)
  const [history, setHistory] = useState<History[] | null>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [busy, setBusy] = useState<"" | "test" | "review" | "sync" | "send" | "direct">("")
  const [preview, setPreview] = useState<Preview | null>(null)
  const [typed, setTyped] = useState("")
  const [done, setDone] = useState("")
  const [editorKey, setEditorKey] = useState(0)
  const [previewHtml, setPreviewHtml] = useState("")
  const [device, setDevice] = useState<"desktop" | "phone">("desktop")

  // Live preview of the finished email, re-rendered shortly after typing stops.
  useEffect(() => {
    const t = setTimeout(() => {
      call({ action: "render", subject, body, buttonLabel, buttonUrl, direct: audience === "people" }).then((r) => setPreviewHtml(r.html)).catch(() => {})
    }, 400)
    return () => clearTimeout(t)
  }, [subject, body, buttonLabel, buttonUrl, audience])

  const loadInfo = () =>
    fetch("/api/portal/send-email").then((r) => r.json()).then((d) => { setCounts(d.counts); setHistory(d.history ?? null) }).catch(() => {})
  useEffect(() => { loadInfo() }, [])

  // Any edit invalidates a review: the confirmation always matches what will be sent.
  const openHistory = (id: string) => {
    if (openId === id) { setOpenId(null); return }
    setOpenId(id); setDetail(null)
    call({ action: "view", id }).then(setDetail).catch(() => toast.error("Couldn't load that message"))
  }

  const reset = () => { setPreview(null); setTyped(""); setDone(""); setConfirming(false) }
  const filled = subject.trim() && body.trim()

  async function run<T>(kind: typeof busy, fn: () => Promise<T>) {
    setBusy(kind)
    try { return await fn() } catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong") } finally { setBusy("") }
  }

  const sendTest = () => run("test", async () => {
    const r = await call({ action: "test", subject, body, buttonLabel, buttonUrl })
    toast.success(`Test sent to ${r.to}`)
  })

  const loadPeople = () => { if (!people) call({ action: "people" }).then((r) => setPeople(r.people)).catch(() => toast.error("Couldn't load the list of people")) }
  const togglePerson = (p: Person) => { setPicked((cur) => cur.some((x) => x.email === p.email) ? cur.filter((x) => x.email !== p.email) : [...cur, p]); reset() }

  const review = () => run("review", async () => {
    setDone("")
    if (audience === "people") { setConfirming(true); return }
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
    const r = await call({ action: "send", audience, subject, body, buttonLabel, buttonUrl, expectedCount: preview?.recipients })
    setDone(`Sent to ${r.recipients} people (${r.audience}).`)
    setPreview(null); setTyped(""); setSubject(""); setBody(""); setEditorKey((k) => k + 1)
    loadInfo()
  })

  const sendDirect = () => run("direct", async () => {
    const r = await call({ action: "direct", subject, body, buttonLabel, buttonUrl, recipients: picked.map((p) => p.email) })
    if (r.logError) toast.error(`Sent, but it could not be saved to the history: ${r.logError}`)
    setDone(r.failed?.length ? `Sent to ${r.sent}. Couldn't send to: ${r.failed.join(", ")}.` : `Sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}.`)
    setConfirming(false); setPicked([]); setSubject(""); setBody(""); setButtonLabel(""); setButtonUrl(""); setEditorKey((k) => k + 1)
    loadInfo()
  })

  const matches = (people ?? []).filter((p) => {
    const q = find.trim().toLowerCase()
    return q.length >= 2 && (p.name.toLowerCase().includes(q) || p.email.includes(q))
  }).slice(0, 8)

  const outOfDate = preview && (!preview.ready || preview.toAdd > 0 || preview.toRemove > 0)
  const canSend = preview && !outOfDate && preview.recipients > 0 && typed.trim() === String(preview.recipients)

  return (
    <div className="grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)]">
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label>Send to</Label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(LABEL) as Audience[]).map((k) => (
            <Button key={k} type="button" variant={audience === k ? "default" : "outline"} onClick={() => { setAudience(k); reset() }}>
              {LABEL[k]}{counts ? ` (${counts[k]})` : ""}
            </Button>
          ))}
          <Button type="button" variant={audience === "people" ? "default" : "outline"} onClick={() => { setAudience("people"); reset(); loadPeople() }}>
            Specific people{picked.length ? ` (${picked.length})` : ""}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {audience === "people"
            ? "Each person gets their own separate email. Nobody sees who else it went to."
            : "Active accounts only. Anyone who has unsubscribed is skipped automatically."}
        </p>
        {audience === "people" && (
          <div className="flex flex-col gap-2 rounded-lg border p-3">
            <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search by name or email…" aria-label="Search people" />
            {find.trim().length >= 2 && (
              <ul className="flex flex-col divide-y rounded-md border text-sm">
                {!people ? <li className="p-2 text-muted-foreground">Loading…</li> : matches.length === 0 ? <li className="p-2 text-muted-foreground">No one found</li> : matches.map((p) => {
                  const on = picked.some((x) => x.email === p.email)
                  return (
                    <li key={p.email}>
                      <button type="button" onClick={() => togglePerson(p)} className="flex w-full items-center justify-between gap-3 p-2 text-left hover:bg-muted">
                        <span className="min-w-0"><span className="block truncate font-medium">{p.name || p.email}</span><span className="block truncate text-xs text-muted-foreground">{p.email} · {p.kind}</span></span>
                        <span className={`shrink-0 text-xs font-semibold ${on ? "text-primary" : "text-muted-foreground"}`}>{on ? "Added ✓" : "Add"}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {picked.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {picked.map((p) => (
                  <span key={p.email} className="flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1.5 text-xs font-medium">
                    {p.name || p.email}
                    <button type="button" onClick={() => togglePerson(p)} aria-label={`Remove ${p.name || p.email}`} className="rounded-full p-0.5 hover:bg-background"><X className="size-3" /></button>
                  </span>
                ))}
              </div>
            ) : <p className="text-xs text-muted-foreground">Search above and add as many people as you like (up to 50).</p>}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="subject">Subject</Label>
        <Input id="subject" value={subject} maxLength={200} onChange={(e) => { setSubject(e.target.value); reset() }} />
      </div>

      <div className="flex flex-col gap-2">
        <Label>Message</Label>
        <RichTextEditor key={editorKey} value={body} onChange={(h) => { setBody(h); reset() }} />
      </div>

      <div className="flex flex-col gap-2">
        <Label>Button <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <Input value={buttonLabel} maxLength={40} onChange={(e) => { setButtonLabel(e.target.value); reset() }} placeholder="Button text, e.g. Book a session" aria-label="Button text" />
          <Input value={buttonUrl} onChange={(e) => { setButtonUrl(e.target.value); reset() }} placeholder="https://…" aria-label="Button link" />
        </div>
        <p className="text-xs text-muted-foreground">Leave both empty for no button. The link must start with https://</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={!filled || !!busy} onClick={sendTest}>{busy === "test" ? "Sending test…" : "Send me a test"}</Button>
        <Button type="button" disabled={!filled || !!busy || (audience === "people" && picked.length === 0)} onClick={review}>{busy === "review" ? "Checking the list…" : "Review and send"}</Button>
      </div>

      {confirming && audience === "people" && (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          {picked.length === 0 ? <p className="text-sm">Add at least one person first.</p> : (
            <>
              <p className="text-sm font-medium">This will send a separate email to {picked.length} {picked.length === 1 ? "person" : "people"}: {picked.map((p) => p.name || p.email).join(", ")}. It can&apos;t be undone.</p>
              <div><Button type="button" disabled={!!busy} onClick={sendDirect}>{busy === "direct" ? "Sending…" : `Send to ${picked.length}`}</Button></div>
            </>
          )}
        </div>
      )}

      {preview && (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          {outOfDate ? (
            <>
              <p className="text-sm">The {audience !== "people" ? LABEL[audience].toLowerCase() : ""} list needs updating first ({preview.toAdd} to add, {preview.toRemove} to remove).</p>
              <div><Button type="button" disabled={!!busy} onClick={updateLists}>{busy === "sync" ? "Updating…" : "Update lists"}</Button></div>
            </>
          ) : preview.recipients === 0 ? (
            <p className="text-sm">Nobody on this list can receive email right now.</p>
          ) : (
            <>
              <p className="text-sm font-medium">This will email {preview.recipients} {preview.recipients === 1 ? "person" : "people"} ({audience !== "people" ? LABEL[audience] : ""}). It can&apos;t be undone.</p>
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

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Message history</h2>
        {history === null ? (
          <p className="rounded-lg border p-3 text-sm text-muted-foreground">The history isn&apos;t available yet. It will appear here once it&apos;s been set up.</p>
        ) : history.length === 0 ? (
          <p className="rounded-lg border p-3 text-sm text-muted-foreground">Nothing sent yet. Every message sent from this page, by anyone, will be listed here.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border text-sm">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => openHistory(h.id)} className="flex w-full flex-col gap-0.5 p-3 text-left hover:bg-muted/50">
                  <span className="font-medium">{h.subject}</span>
                  <span className="text-xs text-muted-foreground">
                    {AUDIENCE_NAME[h.audience] ?? h.audience} · {h.recipientCount} {h.recipientCount === 1 ? "person" : "people"}{h.failedCount ? ` · ${h.failedCount} failed` : ""} · sent by {h.sentByName || h.sentByEmail} · {new Date(h.sentAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </button>
                {openId === h.id && (
                  <div className="flex flex-col gap-3 border-t bg-muted/20 p-3">
                    {!detail ? <p className="text-xs text-muted-foreground">Loading…</p> : (
                      <>
                        {detail.recipients && (
                          <p className="text-xs"><span className="font-semibold">Sent to:</span> {detail.recipients.map((r) => r.name || r.email).join(", ")}</p>
                        )}
                        {detail.failed.length > 0 && <p className="text-xs text-destructive"><span className="font-semibold">Couldn&apos;t send to:</span> {detail.failed.join(", ")}</p>}
                        <div className="overflow-hidden rounded-lg border bg-[#14121a]">
                          <iframe title="Sent email" srcDoc={detail.html} sandbox="" className="mx-auto block h-[640px] w-full border-0" />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>

    <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Email preview</h2>
        <div className="flex gap-1 rounded-lg border p-1">
          {([["desktop", Monitor, "Desktop"], ["phone", Smartphone, "Phone"]] as const).map(([k, Icon, label]) => (
            <button key={k} type="button" onClick={() => setDevice(k)} className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${device === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
              <Icon className="size-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-hidden rounded-lg border bg-[#14121a]">
        <iframe
          title="Email preview"
          srcDoc={previewHtml}
          sandbox=""
          className="mx-auto block h-[720px] border-0 transition-all"
          style={{ width: device === "phone" ? 375 : "100%", maxWidth: "100%" }}
        />
      </div>
      <p className="text-xs text-muted-foreground">This is how the email will look. Use &ldquo;Send me a test&rdquo; to see it in your own inbox.</p>
    </div>
    </div>
  )
}