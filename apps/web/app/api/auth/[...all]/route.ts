import { auth } from "@/lib/auth"
import { toNextJsHandler } from "better-auth/next-js"

// Room for the delayed new-signup alert (see lib/signup-notify.ts) to finish after the response.
export const maxDuration = 60

export const { GET, POST } = toNextJsHandler(auth.handler)
