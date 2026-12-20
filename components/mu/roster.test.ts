import type { Forecast } from './damage-potential'

import { describe, expect, it } from 'vitest'

import { COLOR } from '@/components/colors'
import { LAST_STEP } from '@/lib/combat/potential'
import { HOUR_MS } from '@/lib/format'

import { compareMembers, forecastTime, rosterAtStep } from './roster'

const pill = { attack: 0.6, buffHours: 8, debuffHours: 15.5 }
const running = Array.from({ length: LAST_STEP + 1 }, (_, step) => 100 + 10 * step)
const row: Forecast['rows'][number] = {
  user: {
    id: 'a',
    username: 'Alice',
    avatarUrl: null,
    lastConnectionAt: null,
    combatMode: 'war',
    gearScore: 80,
    stockpileWealth: 200,
    warPoints: 80,
    ecoPoints: 20,
    warShare: 0.8,
  },
  fighter: {
    base: { attack: 100, rankMultiplier: 1, precision: 100, critChance: 0, critDamage: 100, armor: 0, dodge: 0 },
    health: 70,
    healthMax: 140,
    healthRegen: 14,
    hunger: 3,
    hungerMax: 10,
    hungerRegen: 1,
    attack: 100,
    ammoPercent: 0,
    precision: 1,
    critChance: 0,
    critDamage: 1,
    armor: 0,
    dodge: 0,
    buffEndsAt: 8 * HOUR_MS,
    debuffEndsAt: null,
    readAt: 0,
  },
  skillResetReadyAt: null,
  active: true,
  counted: true,
  gear: null,
  bars: { health: 70, hunger: 3 },
  running,
}

const other = { ...row, user: { ...row.user, id: 'b', username: 'Bob', gearScore: null }, counted: false }
const forecast: Forecast = {
  unit: { id: 'mu', name: 'Unit', countryCode: null, members: [row, other], inactiveDays: 3 },
  color: COLOR.red,
  rows: [row, other],
  total: running,
  countedMembers: 1,
}

describe('potential roster', () => {
  it('uses the selected equipment for scores, sorting and the MU average', () => {
    const rows = [
      { ...row, gear: { score: 54, tier: 4 } },
      { ...other, gear: { score: 58, tier: 4 }, counted: true },
    ]

    const group = rosterAtStep({ ...forecast, rows, countedMembers: 2 }, 24, 0, 'as-is', pill)
    const [a, b] = group.members
    expect(group.gear).toBe(56)
    expect(a.presetTier).toBe(4)
    expect(compareMembers(a, b, { key: 'gear', descending: true })).toBeGreaterThan(0)
    expect(rosterAtStep(forecast, 24, 0, 'as-is', pill).gear).toBe(80)
  })

  it('keeps starting bars fixed while damage and the pill countdown follow the pin', () => {
    for (const [step, damage] of running.entries()) {
      const group = rosterAtStep(forecast, step, 0, 'as-is', pill)
      const [member, excluded] = group.members
      expect(member.values).toMatchObject({ damage, health: 50, hunger: 30 })
      expect(member.now + member.gain).toBe(damage)
      expect(member.share).toBe(1)
      expect(excluded.share).toBeNull()
      expect(group.stockpile).toBe(200)
      expect(group.buffs).toBe(step < 32 ? 1 : 0)
    }
  })

  it('keeps shares and averages empty without a selection', () => {
    const empty = { ...forecast, countedMembers: 0, rows: [other], total: running.map(() => 0) }
    const group = rosterAtStep(empty, 0, 0, 'none', pill)
    expect(group.members[0].share).toBeNull()
    expect(group.health).toBeNull()
    expect(group.damage).toBe(0)
  })

  it('keeps missing values and inactive players last when sorting in either direction', () => {
    const [a, b] = rosterAtStep(forecast, 0, 0, 'max', pill).members
    for (const descending of [false, true]) {
      expect(compareMembers(a, b, { key: 'gear', descending })).toBeLessThan(0)
      expect(compareMembers({ ...a, active: false }, b, { key: 'member', descending })).toBeGreaterThan(0)
    }
  })

  it('defaults the slider and roster to Now when the pin is missing or cleared', () => {
    expect(forecastTime(null)).toEqual({ step: 0, label: 'Now' })
  })

  it('preserves explicit pins in 15-minute increments', () => {
    expect([0, 1, 24, 47, LAST_STEP].map(step => forecastTime(step).label))
      .toEqual(['Now', '+15m', '+6h', '+11h45m', '+24h'])
  })
})
