import { describe, expect, it } from 'vitest'
import { computeMaxWorkers } from './vitest-workers'

describe('computeMaxWorkers', () => {
  it('keeps the CPU default (threads - 1) on a 20-thread, 32 GB machine', () => {
    expect(computeMaxWorkers({}, 20, 32768)).toBe(19)
  })
  it('is limited by RAM on a small laptop', () => {
    expect(computeMaxWorkers({}, 16, 16384)).toBe(10)
  })
  it('is limited by CPU on a 2-core machine', () => {
    expect(computeMaxWorkers({}, 2, 16384)).toBe(1)
  })
  it('never returns less than 1', () => {
    expect(computeMaxWorkers({}, 1, 1024)).toBe(1)
  })
  it('honours VITEST_MAX_WORKERS', () => {
    expect(computeMaxWorkers({ VITEST_MAX_WORKERS: '6' }, 20, 32768)).toBe(6)
  })
  it('ignores an invalid VITEST_MAX_WORKERS', () => {
    expect(computeMaxWorkers({ VITEST_MAX_WORKERS: 'abc' }, 20, 32768)).toBe(19)
    expect(computeMaxWorkers({ VITEST_MAX_WORKERS: '0' }, 20, 32768)).toBe(19)
  })
})
