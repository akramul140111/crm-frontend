import { describe, expect, it } from 'vitest'
import { csvCell, toCsv } from '@/lib/csv'

describe('csvCell', () => {
  it('leaves plain text and numbers alone', () => {
    expect(csvCell('Gold plan')).toBe('Gold plan')
    expect(csvCell(12.5)).toBe('12.5')
    expect(csvCell(0)).toBe('0')
    expect(csvCell(false)).toBe('false')
  })

  it('is empty for null and undefined', () => {
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
  })

  it('quotes text with a comma, a quote or a line break, doubling quotes', () => {
    expect(csvCell('Smith, Jones')).toBe('"Smith, Jones"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('a\nb')).toBe('"a\nb"')
  })
})

describe('toCsv', () => {
  const columns = [
    { header: 'Name', value: (row: { name: string; total: number }) => row.name },
    { header: 'Total, USD', value: (row: { name: string; total: number }) => row.total },
  ]

  it('writes a header and one line per row', () => {
    expect(
      toCsv(
        [
          { name: 'A', total: 1 },
          { name: 'B, Inc', total: 2.5 },
        ],
        columns,
      ),
    ).toBe('Name,"Total, USD"\r\nA,1\r\n"B, Inc",2.5')
  })

  it('writes only the header for no rows', () => {
    expect(toCsv([], columns)).toBe('Name,"Total, USD"')
  })
})
