import { describe, expect, it } from 'vitest'
import { bucketCounts, percentChange, sum, trendProps } from '@/lib/trend'

const NOW = Date.parse('2026-10-20T12:00:00Z')
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString()

describe('bucketCounts', () => {
  it('counts the moments in each period, the oldest period first', () => {
    const moments = [day(0), day(1), day(6), day(7), day(13), day(14), day(20)]
    expect(bucketCounts(moments, NOW, 3, 7)).toEqual([2, 2, 3])
  })
  it('leaves out moments in the future, before the first period, and ones that are not dates', () => {
    expect(bucketCounts([day(-1), day(30), 'never'], NOW, 2, 7)).toEqual([0, 0])
  })
  it('puts a moment exactly at the start of a period in the older one', () => {
    expect(bucketCounts([day(7)], NOW, 2, 7)).toEqual([1, 0])
  })
  it('gives zeros for no moments and for no periods', () => {
    expect(bucketCounts([], NOW, 4, 7)).toEqual([0, 0, 0, 0])
    expect(bucketCounts([day(1)], NOW, 0, 7)).toEqual([])
  })
})

describe('percentChange', () => {
  it('works out the change to one decimal', () => {
    expect(percentChange(150, 100)).toBe(50)
    expect(percentChange(60, 100)).toBe(-40)
    expect(percentChange(100, 100)).toBe(0)
    expect(percentChange(1, 3)).toBe(-66.7)
    expect(percentChange(0, 5)).toBe(-100)
  })
  it('has no percent when there is nothing to compare with', () => {
    expect(percentChange(5, 0)).toBeNull()
    expect(percentChange(0, 0)).toBeNull()
    expect(percentChange(Number.NaN, 5)).toBeNull()
    expect(percentChange(5, Number.POSITIVE_INFINITY)).toBeNull()
  })
})

describe('sum', () => {
  it('adds the numbers', () => {
    expect(sum([1, 2, 3])).toBe(6)
    expect(sum([])).toBe(0)
  })
})

describe('trendProps', () => {
  it('gives the weekly chart and the change of the last four weeks against the four before', () => {
    const moments = [day(1), day(2), day(3), day(8), day(40)]
    const t = trendProps(moments, NOW)
    expect(t.spark).toHaveLength(8)
    expect(sum(t.spark ?? [])).toBe(5)
    expect(t.trend).toEqual({ value: 300, label: 'vs the 4 weeks before', lowerIsBetter: undefined })
  })
  it('carries "lower is better" to the change', () => {
    expect(trendProps([day(1), day(40)], NOW, { lowerIsBetter: true }).trend?.lowerIsBetter).toBe(true)
  })
  it('draws nothing when nothing happened in the eight weeks', () => {
    expect(trendProps([], NOW)).toEqual({})
    expect(trendProps([day(100)], NOW)).toEqual({})
  })
  it('draws the chart but shows no change when the four weeks before had nothing', () => {
    const t = trendProps([day(1), day(2)], NOW)
    expect(t.spark).toBeDefined()
    expect(t.trend).toBeUndefined()
  })
})
