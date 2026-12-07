"use client"

import { useEditor, EditorContent, useEditorState } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { Bold, Italic, Underline, Link as LinkIcon, List, ListOrdered, Heading2, Quote, Undo2, Redo2 } from "lucide-react"
import { cn } from "@/lib/utils"

type Props = { value: string; onChange: (html: string) => void; placeholder?: string }

function Btn({ on, label, onClick, children }: { on?: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={!!on} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={cn("flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground", on && "bg-muted text-foreground")}>
      {children}
    </button>
  )
}

// Offers only what the email layout supports. The server cleans the result again before sending.
export function RichTextEditor({ value, onChange, placeholder }: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ heading: { levels: [2] }, link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } } })],
    content: value,
    editorProps: {
      attributes: {
        class: "min-h-64 px-3 py-2 text-sm leading-relaxed outline-none [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:mb-3 [&_blockquote]:border-l-4 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_a]:text-primary [&_a]:underline",
        "aria-label": "Message",
        "data-placeholder": placeholder ?? "",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  })

  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: !!editor?.isActive("bold"), italic: !!editor?.isActive("italic"), underline: !!editor?.isActive("underline"),
      link: !!editor?.isActive("link"), h2: !!editor?.isActive("heading", { level: 2 }), ul: !!editor?.isActive("bulletList"),
      ol: !!editor?.isActive("orderedList"), quote: !!editor?.isActive("blockquote"),
    }),
  })

  if (!editor) return <div className="min-h-64 rounded-lg border" />
  // Built on demand: creating a focus chain during render would pull focus into the editor on every re-render
  const chain = () => editor.chain().focus()

  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined
    const url = window.prompt("Link address (starting with https://)", prev ?? "https://")
    if (url === null) return
    if (url.trim() === "") return void chain().unsetLink().run()
    if (!/^(https?:\/\/|mailto:)/i.test(url.trim())) return void window.alert("Links must start with https:// (or mailto:)")
    chain().extendMarkRange("link").setLink({ href: url.trim() }).run()
  }

  return (
    <div className="rounded-lg border border-input focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <div className="flex flex-wrap gap-0.5 border-b p-1">
        <Btn label="Bold" on={active?.bold} onClick={() => chain().toggleBold().run()}><Bold className="size-4" /></Btn>
        <Btn label="Italic" on={active?.italic} onClick={() => chain().toggleItalic().run()}><Italic className="size-4" /></Btn>
        <Btn label="Underline" on={active?.underline} onClick={() => chain().toggleUnderline().run()}><Underline className="size-4" /></Btn>
        <Btn label="Link" on={active?.link} onClick={setLink}><LinkIcon className="size-4" /></Btn>
        <Btn label="Heading" on={active?.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></Btn>
        <Btn label="Bulleted list" on={active?.ul} onClick={() => chain().toggleBulletList().run()}><List className="size-4" /></Btn>
        <Btn label="Numbered list" on={active?.ol} onClick={() => chain().toggleOrderedList().run()}><ListOrdered className="size-4" /></Btn>
        <Btn label="Quote" on={active?.quote} onClick={() => chain().toggleBlockquote().run()}><Quote className="size-4" /></Btn>
        <Btn label="Undo" onClick={() => chain().undo().run()}><Undo2 className="size-4" /></Btn>
        <Btn label="Redo" onClick={() => chain().redo().run()}><Redo2 className="size-4" /></Btn>
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}
