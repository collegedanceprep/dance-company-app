"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Camera, Loader2 } from "lucide-react"
import { toast } from "sonner"

// Center-crop to a 512px square JPEG so uploads stay small.
async function toSquareJpeg(file: File): Promise<string> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" })
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = Math.min(side, 512)
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1]
}

export function ProfilePhoto({ name, initialUrl, canEdit, endpoint = "/api/member/photo" }: {
  name: string; initialUrl: string | null; canEdit: boolean; endpoint?: string
}) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState(initialUrl)
  const [busy, setBusy] = useState(false)
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "?"

  async function upload(file: File) {
    setBusy(true)
    try {
      const base64 = await toSquareJpeg(file)
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mime: "image/jpeg", base64 }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Please try again.")
      setUrl(data.photoUrl)
      router.refresh()
    } catch (err) {
      toast.error("Couldn't update photo", { description: err instanceof Error ? err.message : "Please try again." })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm("Remove profile photo?")) return
    setBusy(true)
    const res = await fetch(endpoint, { method: "DELETE" }).catch(() => null)
    if (res?.ok) {
      // PrepMasters fall back to their website headshot, if they have one.
      const data = await res.json().catch(() => ({}))
      setUrl(data.photoUrl ?? null)
      router.refresh()
    } else {
      toast.error("Couldn't remove photo", { description: "Please try again." })
    }
    setBusy(false)
  }

  const avatar = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={`${name}'s photo`} className="size-24 rounded-full object-cover" />
  ) : (
    <span className="flex size-24 items-center justify-center rounded-full bg-primary/15 font-heading text-2xl font-bold text-primary">{initials}</span>
  )

  if (!canEdit) return avatar

  return (
    <div className="flex flex-col items-center gap-1">
      <button type="button" onClick={() => input.current?.click()} disabled={busy} aria-label="Change profile photo" className="relative rounded-full">
        {avatar}
        <span className="absolute bottom-0 right-0 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file) upload(file)
        }}
      />
      {url && (endpoint === "/api/member/photo" || url.startsWith("/api/pm-photo/")) && (
        <button type="button" onClick={remove} disabled={busy} className="text-xs text-muted-foreground underline-offset-2 hover:underline">
          Remove photo
        </button>
      )}
    </div>
  )
}
