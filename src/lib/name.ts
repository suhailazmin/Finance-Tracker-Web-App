// A first name to greet you by, taken from your email: "nur.aisyah92@…" → "Nur".
// The first run of two or more letters before the "@" (and any "+tag"), capitalised.
// Returns '' when there's nothing name-like, so the greeting can go without one.
export function firstNameFromEmail(email: string): string {
  const local = email.split('@')[0].split('+')[0]
  const word = local.match(/\p{L}[\p{L}'’]+/u)?.[0]
  if (!word) return ''
  // all one case ("aisyah", "AISYAH") → "Aisyah"; mixed case is kept as typed ("McDonald")
  const oneCase = word === word.toLowerCase() || word === word.toUpperCase()
  const rest = oneCase ? word.slice(1).toLowerCase() : word.slice(1)
  return word.charAt(0).toUpperCase() + rest
}
