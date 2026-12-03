import Image from "next/image"
import Link from "next/link"
import { redirect } from "next/navigation"
import { CalendarCheck, ChevronRight, Sparkles, Trophy, Users } from "lucide-react"
import { AmbientGlow } from "@/components/ambient-glow"
import { BrandLogo } from "@/components/brand-logo"
import { getSessionUserWithRole, homePathForRole } from "@/lib/roles"

// Mirrors the app's welcome screen (apps/mobile/app/(auth)/landing.tsx).
const SIGN_UP_CHOICES = [
  { href: "/sign-up", icon: Sparkles, title: "Sign up as a Dancer", sub: "New account to book sessions" },
  { href: "/parent-signup", icon: Users, title: "Sign up as a Parent / Guardian", sub: "New account to book for your dancer" },
]

const SECTION_LABEL = "text-sm font-extrabold uppercase tracking-[0.06em]"

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const user = await getSessionUserWithRole()
  if (user) redirect(homePathForRole(user.role))

  // Failed Google / Apple sign-ins come back here; the message is shown on the sign-in page.
  const { error } = await searchParams
  if (error) redirect(`/sign-in?error=${encodeURIComponent(error)}`)

  return (
    <main className="relative isolate min-h-screen">
      <AmbientGlow />
      <header className="mx-auto flex max-w-6xl justify-center px-5 pt-8 lg:justify-start">
        <BrandLogo size="lg" />
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-8 lg:grid-cols-2 lg:gap-12 lg:pt-10">
        <div className="mx-auto flex w-full max-w-md flex-col gap-6 lg:mx-0">
          <div className="flex flex-col gap-3 text-center lg:text-left">
            <h1 className="font-heading text-[2rem] font-bold leading-[1.18] tracking-tight sm:text-5xl">
              Get Prepared.
              <br />
              <span className="shimmer-text">Make The Team.</span>
            </h1>
            <p className="text-pretty leading-relaxed text-muted-foreground">
              College Dance Prep is the #1 trusted choice for dancers serious
              about making their team. Pick your PrepMaster, choose a date, and
              join the 1,000+ dancers who have{" "}
              <span className="font-medium text-foreground">#MadeTheTeam</span>
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className={SECTION_LABEL}>Create a new account</h2>
            {SIGN_UP_CHOICES.map(({ href, icon: Icon, title, sub }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15">
                  <Icon className="size-6 text-primary" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{sub}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-3 text-sm font-semibold text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>

          <div className="flex flex-col gap-2">
            <h2 className={SECTION_LABEL}>Already have an account?</h2>
            <Link
              href="/sign-in"
              className="rounded-xl bg-primary p-4 text-center font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Sign In
            </Link>
          </div>

          <ul className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm lg:justify-start">
            <li className="flex items-center gap-2">
              <CalendarCheck className="size-4 text-primary" />
              Flexible scheduling
            </li>
            <li className="flex items-center gap-2">
              <Trophy className="size-4 text-primary" />
              Vetted PrepMasters
            </li>
            <li className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              Session packages
            </li>
          </ul>
        </div>

        <div className="relative mx-auto aspect-[4/5] w-full max-w-md overflow-hidden rounded-3xl border bg-muted shadow-sm lg:max-w-none">
          <Image
            src="/images/hero-dancer.png"
            alt="Three college dancers in uniform holding pom-poms on a stadium sideline"
            fill
            priority
            className="object-cover"
            sizes="(min-width: 1024px) 40vw, 100vw"
          />
        </div>
      </section>
    </main>
  )
}
