// Reads the text on a receipt photo on the phone itself with Tesseract: free, and the photo never
// leaves the device. Used when Claude can't be (src/lib/receiptScan.ts).
//
// Everything it needs is served by Monetra at /ocr/ (see vite.config.ts), not from a CDN: the
// worker, the recognition engine (about 3.7 MB, one of three builds depending on what the phone
// supports) and the English language data (2.8 MB, kept on the phone after the first time).

export async function readTextOnPhone(photo: string, onProgress?: (fraction: number) => void): Promise<string> {
  // loaded only when needed, so nobody downloads it unless they use it
  const { createWorker, OEM } = await import('tesseract.js')
  // loading counts as the first 30%, recognising as the rest
  let shown = 0
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr',
    langPath: '/ocr',
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      const fraction = m.status === 'recognizing text' ? 0.3 + 0.7 * m.progress : 0.3 * m.progress
      if (fraction > shown) onProgress?.((shown = fraction)) // never goes backwards
    },
  })
  try {
    const { data } = await worker.recognize(`data:image/jpeg;base64,${photo}`)
    return data.text
  } finally {
    await worker.terminate()
  }
}
