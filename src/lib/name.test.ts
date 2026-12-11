import { describe, expect, it } from 'vitest'
import { firstNameFromEmail } from './name'

describe('firstNameFromEmail', () => {
  it('capitalises a lowercase name', () => {
    expect(firstNameFromEmail('aisyah@example.com')).toBe('Aisyah')
  })

  it('takes the first part of a dotted, dashed or underscored name', () => {
    expect(firstNameFromEmail('nur.aisyah@example.com')).toBe('Nur')
    expect(firstNameFromEmail('ahmad_faiz@example.com')).toBe('Ahmad')
    expect(firstNameFromEmail('wei-ling@example.com')).toBe('Wei')
  })

  it('drops numbers and +tags', () => {
    expect(firstNameFromEmail('aisyah92@example.com')).toBe('Aisyah')
    expect(firstNameFromEmail('92aisyah@example.com')).toBe('Aisyah')
    expect(firstNameFromEmail('aisyah+money@example.com')).toBe('Aisyah')
  })

  it('evens out an all-capitals name but keeps mixed case as typed', () => {
    expect(firstNameFromEmail('AISYAH@example.com')).toBe('Aisyah')
    expect(firstNameFromEmail('McDonald@example.com')).toBe('McDonald')
  })

  it('keeps apostrophes and letters beyond English', () => {
    expect(firstNameFromEmail("o'brien@example.com")).toBe("O'brien")
    expect(firstNameFromEmail('zoë@example.com')).toBe('Zoë')
  })

  it('gives nothing when there is no name to use', () => {
    expect(firstNameFromEmail('')).toBe('')
    expect(firstNameFromEmail('12345@example.com')).toBe('')
    expect(firstNameFromEmail('a.b@example.com')).toBe('')
  })
})
