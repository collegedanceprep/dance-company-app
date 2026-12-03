export function formatPhone(raw: string): string {
  // Leave international numbers alone rather than cutting them to 10 digits.
  const digits = raw.replace(/\D/g, "")
  if (raw.trim().startsWith("+") || digits.length > 10) return raw
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}
