// Reading a receipt from the text recognised on the phone (src/lib/ocr.ts). Used when Claude
// can't be (the day's scans are used up, or the Anthropic account is out of credit). Plain text
// rules can't tell a total from a subtotal as well as Claude can, so anything doubtful is left
// out rather than filled in wrong: no amount is better than the wrong one.

export type TextReading = { amount: string; date: string | null; merchant: string }

// 12.50, 1,234.50, RM12.50; OCR sometimes reads the point as a comma (12,50) or a colon (12:50),
// or adds a space. Not part of a longer number or a date like 12.12.26. Only used on the lines
// that say TOTAL (and the line after), where a time never appears.
const MONEY = /(?<![\d.,:])(\d{1,3}(?:,\d{3})+|\d+)\s?[.,:]\s?(\d{2})(?![\d]|[.,:]\d)/g

// lines that mention a total but aren't the amount paid
const NOT_TOTAL =
  /SUB\s*-?\s*TOTAL|JUMLAH\s+KECIL|TOTAL\s+(QTY|QUANTITY|ITEMS?|DISC\w*|SAV\w*|TAX|SST|GST|POINTS?|EXCL\w*)|ROUNDING|CASH|TUNAI|CHANGE|BAKI|TENDER/
// the amount paid, said outright
const GRAND =
  /GRAND\s*TOTAL|NETT?\s*TOTAL|TOTAL\s*(AMOUNT|DUE|PAYABLE|INCL|\(\s*INCL)|AMOUNT\s*DUE|JUMLAH\s*(BESAR|BERSIH|PERLU|KESELURUHAN)/
const TOTAL = /\bTOTAL\b|\bJUMLAH\b/

const moneyIn = (line: string) => [...line.matchAll(MONEY)].map((m) => Number(`${m[1].replace(/,/g, '')}.${m[2]}`))

function findTotal(lines: string[]): string {
  const upper = lines.map((l) => l.toUpperCase())
  let grand: number | undefined
  let plain: number | undefined
  upper.forEach((line, i) => {
    const kind = NOT_TOTAL.test(line) ? null : GRAND.test(line) ? 'grand' : TOTAL.test(line) ? 'plain' : null
    if (!kind) return
    // the amount on that line, or else on the next one ("TOTAL" with "RM 8.90" below it)
    let value = moneyIn(line).at(-1)
    if (value === undefined && i + 1 < upper.length && !NOT_TOTAL.test(upper[i + 1])) value = moneyIn(upper[i + 1])[0]
    if (value === undefined || !(value > 0) || value >= 1_000_000) return
    // the last one wins: receipts end with the final total
    if (kind === 'grand') grand = value
    else plain = value
  })
  const total = grand ?? plain
  return total === undefined ? '' : total.toFixed(2)
}

const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, MEI: 5, JUN: 6, JUL: 7, AUG: 8, OGO: 8, SEP: 9, OCT: 10, OKT: 10, NOV: 11, DEC: 12, DIS: 12,
}

// A real day, not in the future (a day's grace for time zones) and within 5 years, as YYYY-MM-DD
function validDay(year: number, month: number, day: number, today: string): string | null {
  const y = year < 100 ? 2000 + year : year
  const iso = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null
  const latest = new Date(`${today}T00:00:00Z`)
  latest.setUTCDate(latest.getUTCDate() + 1)
  const earliest = new Date(`${today}T00:00:00Z`)
  earliest.setUTCFullYear(earliest.getUTCFullYear() - 5)
  return date <= latest && date >= earliest ? iso : null
}

// The first date printed, read day first as Malaysian receipts are: 05/12/2026, 05-12-26,
// 05.12.2026, 2026-12-05, 5 Dec 2026, 05-DIS-26
function findDate(text: string, today: string): string | null {
  const upper = text.toUpperCase()
  const found: { at: number; iso: string | null }[] = []
  for (const m of upper.matchAll(/\b(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})\b/g)) found.push({ at: m.index, iso: validDay(+m[1], +m[2], +m[3], today) })
  for (const m of upper.matchAll(/(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![\d/.-])/g))
    found.push({ at: m.index, iso: validDay(+m[3], +m[2], +m[1], today) })
  for (const m of upper.matchAll(/\b(\d{1,2})[\s/-]*(JAN|FEB|MAR|APR|MAY|MEI|JUN|JUL|AUG|OGO|SEP|OCT|OKT|NOV|DEC|DIS)[A-Z]*[\s/,.-]*(\d{4}|\d{2})\b/g))
    found.push({ at: m.index, iso: validDay(+m[3], MONTHS[m[2]], +m[1], today) })
  return found.filter((f) => f.iso).sort((a, b) => a.at - b.at)[0]?.iso ?? null
}

// lines near the top that aren't the shop's name
const NOT_NAME = /INVOICE|RECEIPT|RESIT|WELCOME|SELAMAT|TERIMA\s*KASIH|THANK|\bTEL\b|PHONE|FAX|\bGST\b|\bSST\b|REG\.?\s*NO|CO\.?\s*NO|NO\.?\s*SYARIKAT|CASHIER|DATE|TARIKH|\bTIME\b|\bJALAN\b|\bJLN\b|\bLOT\b|\bNO\.?\s*\d/

// "99 SPEED MART SDN BHD (519537-X)" → "99 Speed Mart"
function findMerchant(lines: string[]): string {
  for (const raw of lines.slice(0, 6)) {
    const line = raw.trim()
    const letters = line.replace(/[^A-Za-z]/g, '').length
    if (letters < 3 || letters < line.replace(/\s/g, '').length / 2 || NOT_NAME.test(line.toUpperCase())) continue
    const name = line
      .replace(/\([^)]*\)?/g, ' ') // (519537-X), (1234567-A
      .replace(/\b\d{6,}(-\w)?\b|\b\d+-[A-Z]\b/gi, ' ') // company numbers
      .replace(/\b(SDN\.?\s*BHD\.?|S\/B|BHD\.?|BERHAD|PLT)\b\.?/gi, ' ')
      .replace(/[^\w&'.\- ]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s.\-&]+|[\s.\-&]+$/g, '')
    if (name.replace(/[^A-Za-z]/g, '').length < 3) continue
    // shouty receipts in normal capitalisation; short words like KFC or MR DIY stay as they are
    const tidy = name === name.toUpperCase() ? name.replace(/[A-Z]{4,}/g, (w) => w[0] + w.slice(1).toLowerCase()) : name
    return tidy.slice(0, 60)
  }
  return ''
}

export function readReceiptText(text: string, today: string): TextReading {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  return { amount: findTotal(lines), date: findDate(text, today), merchant: findMerchant(lines) }
}
