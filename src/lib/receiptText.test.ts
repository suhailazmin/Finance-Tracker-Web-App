import { describe, expect, it } from 'vitest'
import { readReceiptText } from './receiptText'

const TODAY = '2026-12-10'
const read = (text: string) => readReceiptText(text, TODAY)

describe('readReceiptText: the total', () => {
  it('takes the final total, not the subtotal, rounding, cash or change', () => {
    const r = read(`99 SPEED MART S/B (519537-X)
LOT 12, JALAN MERDEKA
TEL: 03-1234 5678
DATE: 05/12/2026 14:32
MILO 1KG          1   18.90
ROTI GARDENIA     1    4.57
SUB TOTAL            23.47
ROUNDING ADJ         -0.02
TOTAL                23.45
CASH                 50.00
CHANGE               26.55`)
    expect(r).toEqual({ amount: '23.45', date: '2026-12-05', merchant: '99 Speed Mart' })
  })

  it('prefers GRAND TOTAL over earlier totals and ignores tax and quantity lines', () => {
    const r = read(`RESTORAN NASI KANDAR
SUBTOTAL 40.00
SERVICE CHARGE 10% 4.00
TOTAL SST 6% 2.64
TOTAL QTY: 3
TOTAL 46.64
GRAND TOTAL 46.65
TUNAI 50.00
BAKI 3.35`)
    expect(r.amount).toBe('46.65')
  })

  it('reads Malay receipts, RM prefixes and a comma for the point', () => {
    expect(read('KEDAI RUNCIT AH SENG\nJUMLAH RM 12,50\nTUNAI RM 20,00').amount).toBe('12.50')
    expect(read('SHELL\nTOTAL (INCL. SST) RM50.00').amount).toBe('50.00')
    expect(read('AEON BIG\nTOTAL 1,234.50').amount).toBe('1234.50')
  })

  it('copes with what Tesseract really read from a compressed photo (point as colon, stray marks)', () => {
    // recognised in Chrome from the app's own JPEG of a printed receipt
    const seen =
      '99 SPEED MART S/B (519537-X)\nLOT 12, JALAN MERDEKA\n\nTELy 93-1234 5618\n\nDATE: ‘05/12/2026 14:32\n\nMILO 1KG 18.90\nROTI GARDENIA 4.5%\nSUB TOTAL 23.47\nROUNDING ADJ =0.02\nTOTAL 23:45\nCASH 5000\nCHANGE 26.55\n'
    expect(read(seen)).toEqual({ amount: '23.45', date: '2026-12-05', merchant: '99 Speed Mart' })
  })

  it('finds a total printed on the line below', () => {
    expect(read('GRAB FOOD\nTOTAL\nRM 8.90\nCASH 10.00').amount).toBe('8.90')
  })

  it('leaves the amount empty rather than guess', () => {
    expect(read('MR DIY\nSCREWDRIVER 12.90\nTAPE 3.50\nCASH 20.00').amount).toBe('')
    expect(read('').amount).toBe('')
  })

  it('doesn’t mistake a date for money', () => {
    expect(read('KFC\nDATE 12.12.26\nTOTAL 15.80').amount).toBe('15.80')
  })
})

describe('readReceiptText: the date', () => {
  it('reads day-first dates in the usual forms', () => {
    expect(read('X\n05-12-26 10:01').date).toBe('2026-12-05')
    expect(read('X\n05.12.2026').date).toBe('2026-12-05')
    expect(read('X\n2026-12-01').date).toBe('2026-12-01')
    expect(read('X\n5 Dec 2026').date).toBe('2026-12-05')
    expect(read('X\n09-DIS-2026').date).toBe('2026-12-09')
  })

  it('skips impossible, future and very old dates', () => {
    expect(read('X\n31/02/2026').date).toBeNull()
    expect(read('X\n25/12/2026').date).toBeNull()
    expect(read('X\n01/01/2019').date).toBeNull()
    expect(read('X\n31/02/2026 then 03/12/2026').date).toBe('2026-12-03')
  })
})

describe('readReceiptText: the shop', () => {
  it('skips header lines and tidies the name', () => {
    expect(read('TAX INVOICE\nMYDIN MOHAMED HOLDINGS BHD (123456-A)\nTOTAL 9.90').merchant).toBe('Mydin Mohamed Holdings')
    expect(read('KFC\nTOTAL 9.90').merchant).toBe('KFC')
    expect(read('Kopi Corner Sdn Bhd\nTOTAL 9.90').merchant).toBe('Kopi Corner')
  })

  it('gives up rather than use an address or a number', () => {
    expect(read('12345678\nLOT 5 JALAN AMPANG\nTEL 03-2222 3333').merchant).toBe('')
  })
})
