import Link from "next/link"
import { AmbientGlow } from "@/components/ambient-glow"
import { BrandLogo } from "@/components/brand-logo"

/** Centered card used by the sign-in and dancer sign-up pages. */
export function AuthPage({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <AmbientGlow />
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link href="/" aria-label="College Dance Prep home"><BrandLogo /></Link>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <h1 className="font-heading text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex justify-center">{children}</div>
        </div>
      </div>
    </main>
  )
}
