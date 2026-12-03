import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth-form"
import { AuthPage } from "@/components/auth-page"
import { getSessionUserWithRole, homePathForRole } from "@/lib/roles"

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await getSessionUserWithRole()
  if (user) redirect(homePathForRole(user.role))

  const { error } = await searchParams

  return (
    <AuthPage title="Sign in" subtitle="Welcome back to College Dance Prep.">
      <AuthForm mode="sign-in" initialError={
        error === "account_not_linked"
          ? "This Google account is already linked to an email/password account. Please sign in with your email and password instead."
          : error === "auth_error"
            ? "Something went wrong during sign-in. Please try again."
            : undefined
      } />
    </AuthPage>
  )
}
