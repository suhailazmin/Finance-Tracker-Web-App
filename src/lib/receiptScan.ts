import { format } from 'date-fns'
import type { ScanResult } from '../../api/scan-receipt.ts'
import { readReceiptText } from './receiptText'

export type { ScanResult }
// readOnPhone: why Claude wasn't used, when the receipt was read on the phone instead
export type ScanOutcome = ScanResult & { readOnPhone?: string }

// Claude reads images at up to about 1568 px on the long side, so a bigger photo only costs
// more to upload. This keeps a receipt photo around 0.2–0.6 MB.
export const MAX_EDGE = 1568

// Width and height scaled down (never up) so the longer side is at most `max`
export function fitWithin(width: number, height: number, max = MAX_EDGE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // older Safari: decode through an <img> instead
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

// The photo as a smaller JPEG: base64 for sending, and a data URL to show as a thumbnail
export async function shrinkPhoto(file: Blob): Promise<{ data: string; preview: string }> {
  const image = await decode(file).catch(() => {
    throw new Error('Couldn’t open that photo. Try taking it again.')
  })
  const { width, height } = fitWithin(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Couldn’t open that photo. Try taking it again.')
  ctx.fillStyle = '#fff' // transparent PNGs become white, not black
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(image, 0, 0, width, height)
  if ('close' in image && typeof image.close === 'function') image.close()
  const preview = canvas.toDataURL('image/jpeg', 0.8)
  return { data: preview.slice(preview.indexOf(',') + 1), preview }
}

// Reads the receipt on the phone (free, less accurate) when Claude can't be used
async function readOnPhone(photo: string, reason: string, otherwise: string, onProgress?: (fraction: number) => void): Promise<ScanOutcome> {
  let text: string
  try {
    const { readTextOnPhone } = await import('./ocr')
    text = await readTextOnPhone(photo, onProgress)
  } catch (error) {
    console.error('reading the receipt on the phone failed', error)
    throw new Error(otherwise)
  }
  const reading = readReceiptText(text, format(new Date(), 'yyyy-MM-dd'))
  if (!reading.amount && !reading.merchant) {
    throw new Error(`${reason}, and reading it on your phone didn’t find a total. Enter this one yourself.`)
  }
  return { ...reading, currency: 'MYR', category_id: null, readOnPhone: reason }
}

// Sends the photo to /api/scan-receipt (api/scan-receipt.ts) and returns what was read from it.
// When Claude can't be used (the day's scans are used up, no credit, an outage) the server says
// so and the receipt is read on the phone instead; onProgress follows that.
// Throws an Error with a message that can be shown as it is.
export async function scanReceipt(
  photo: string,
  categories: { id: string; name: string }[],
  onProgress?: (fraction: number) => void,
): Promise<ScanOutcome> {
  if (!navigator.onLine) throw new Error('You’re offline: scanning a receipt needs a connection.')
  // loaded here so the helpers above can be tested without Supabase settings
  const { supabase } = await import('./supabase')
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in again to scan receipts.')

  let response: Response
  try {
    response = await fetch('/api/scan-receipt', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ image: photo, mediaType: 'image/jpeg', categories, today: format(new Date(), 'yyyy-MM-dd') }),
    })
  } catch {
    throw new Error('Couldn’t reach Monetra. Check your connection and try again.')
  }

  const body = (await response.json().catch(() => null)) as (ScanResult & { error?: string; onDevice?: string }) | null
  if (response.ok && body && typeof body.amount === 'string') return body
  // no function behind /api (e.g. `npm run dev`): the app's own page comes back instead
  if (response.status === 404 || response.status === 405 || !body) {
    return readOnPhone(photo, 'Scanning with Claude isn’t available here', 'Receipt scanning isn’t available on this version of Monetra.', onProgress)
  }
  const error = body.error || 'Couldn’t read that photo. Try again, or enter it yourself.'
  if (typeof body.onDevice === 'string' && body.onDevice) return readOnPhone(photo, body.onDevice, error, onProgress)
  throw new Error(error)
}
