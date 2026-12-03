import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth-form"
import { AuthPage } from "@/components/auth-page"
import { getSessionUserWithRole, homePathForRole } from "@/lib/roles"

export default async function SignUpPage() {
  const user = await getSessionUserWithRole()
  if (user) redirect(homePathForRole(user.role))

  return (
    <AuthPage title="Dancer sign-up" subtitle="Create an account to book sessions.">
      <AuthForm mode="sign-up" />
    </AuthPage>
  )
}
