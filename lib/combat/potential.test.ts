import type { Fighter, Scenario } from './potential'
import type { GameConfig, User } from '@/lib/warera/api'

import { fc, it } from '@fast-check/vitest'
import { describe, expect } from 'vitest'

import { HOUR_MS } from '@/lib/format'

import {
  deriveFightRules,
  fighterFromUser,
  leadChanges,
  memberPotential,
  muPotential,
  pillEffect,
  predictionDefaults,
  startingBars,
  totalAfter,
  updateExclusions,
} from './potential'

const START = Date.UTC(2026, 11, 2, 20)

const CONFIG = {
  battle: { healthCost: 10 },
  items: {
    cocain: { flatStats: { percentAttack: 60, buffDurationHours: 8, debuffDurationHours: 15.5 } },
    bread: { flatStats: { healthRegenPercent: 10 } },
    steak: { flatStats: { healthRegenPercent: 15 } },
    cookedFish: { flatStats: { healthRegenPercent: 20 } },
    lightAmmo: { usage: 'ammo', rarity: 'uncommon', flatStats: { percentAttack: 10 } },
    ammo: { usage: 'ammo', rarity: 'rare', flatStats: { percentAttack: 20 } },
    heavyAmmo: { usage: 'ammo', rarity: 'epic', flatStats: { percentAttack: 40 } },
    knife: { usage: 'weapon', rarity: 'common', dynamicStats: { attack: [21, 40], criticalChance: [1, 5] } },
    sniper: { usage: 'weapon', rarity: 'epic', dynamicStats: { attack: [101, 130], criticalChance: [16, 20] } },
    chest4: { rarity: 'epic', dynamicStats: { armor: [21, 30] } },
    pants4: { rarity: 'epic', dynamicStats: { armor: [21, 30] } },
    helmet4: { rarity: 'epic', dynamicStats: { criticalDamages: [71, 90] } },
    gloves4: { rarity: 'epic', dynamicStats: { precision: [21, 25] } },
    boots4: { rarity: 'epic', dynamicStats: { dodge: [21, 25] } },
  },
} as unknown as GameConfig

const RULES = deriveFightRules(CONFIG, {})

/**
 * realxation's worked example: level 38 in purple gear, eating fish, on a pill
 * with full bars, at +70% battle bonus.
 */
const REALXATION: Fighter = {
  base: {
    attack: 275,
    rankMultiplier: 1.27,
    precision: 80,
    critChance: 40,
    critDamage: 200,
    armor: 30,
    dodge: 20,
  },
  attack: (275 + 120) * 1.27,
  ammoPercent: 10,
  precision: 1,
  critChance: 0.57,
  critDamage: 2.74,
  armor: 0.67,
  dodge: 0.53,
  health: 140,
  healthMax: 140,
  healthRegen: 14,
  hunger: 7,
  hungerMax: 7,
  hungerRegen: 0.7,
  buffEndsAt: START + 8 * HOUR_MS,
  debuffEndsAt: null,
  readAt: START,
}

const SCENARIO: Scenario = {
  bonus: 70,
  food: 'cookedFish',
  equipment: 'equipped',
  ammo: 'equipped',
  pill: 'as-is',
  full: false,
}

function run(fighter: Fighter, scenario: Partial<Scenario> = {}): number[] {
  return memberPotential(fighter, { ...SCENARIO, ...scenario }, RULES, START, 24).running
}

function day(fighter: Fighter, scenario: Partial<Scenario>): number {
  return totalAfter(run(fighter, scenario), 24)
}

/**
 * Damage dealt in each 15-minute step.
 */
function perStep(running: number[]): number[] {
  return running.map((total, step) => total - (running[step - 1] ?? 0))
}

describe('deriveFightRules', () => {
  it('reads health per hit, the pill, foods and ammo from the config', () => {
    expect(RULES).toMatchObject({
      healthPerHit: 10,
      pill: { attack: 0.6, buffHours: 8, debuffHours: 15.5 },
      foods: { bread: 0.1, steak: 0.15, cookedFish: 0.2 },
      ammo: { lightAmmo: 10, ammo: 20, heavyAmmo: 40 },
      defaults: { bonus: 50, pill: 'max' },
    })
  })

  it('only offers complete sets and takes each roll at the midpoint', () => {
    expect(RULES.equipment).toEqual({
      epic: {
        tier: 4,
        attack: 115.5,
        critChance: 18,
        critDamage: 80.5,
        precision: 23,
        armor: 51,
        dodge: 23,
        scoresByAmmoBonus: { 0: 50, 10: 54, 20: 56, 40: 58 },
      },
    })
  })
})

describe('forecast equipment', () => {
  it('removes equipped bonuses and their overflow while keeping other skill bonuses', () => {
    const user = {
      skills: {
        attack: { value: 275, weapon: 120, overflow: 40, militaryRankPercent: 27, ammoPercent: 10 },
        precision: { value: 75, strategic: 10, equipment: 25, limited: -10, total: 100 },
        criticalChance: { value: 80, weapon: 30, limited: -10, total: 100 },
        criticalDamages: { value: 200, equipment: 100, overflow: 40, total: 340 },
        armor: { total: 81, equipment: 51, totalAfterSoftCap: 67 },
        dodge: { total: 43, equipment: 23, totalAfterSoftCap: 52 },
        health: { currentBarValue: 140, total: 140, hourlyBarRegen: 14 },
        hunger: { currentBarValue: 7, total: 7, hourlyBarRegen: 0.7 },
      },
    } as unknown as User

    expect(fighterFromUser(user, START)).toMatchObject({
      attack: (275 + 120 + 40) * 1.27,
      critDamage: 3.4,
      base: { ...REALXATION.base, precision: 85, critChance: 80 },
    })
  })

  it('replaces gear, recalculates both overflows and caps, and preserves rank and ammo', () => {
    const fighter = { ...REALXATION, base: { ...REALXATION.base, critChance: 86 } }
    const expected = {
      ...fighter,
      attack: (275 + 115.5 + 3 * 4) * 1.27,
      precision: 1,
      critChance: 1,
      critDamage: (200 + 80.5 + 4 * 4) / 100,
      armor: 0.67,
      dodge: 0.52,
    }

    expect(run(fighter, { equipment: 'epic' })).toEqual(run(expected))
    expect(run(fighter, { equipment: 'missing' })).toEqual(run(fighter))
  })

  it('scores the set with each member’s own ammo or the shared ammo selection', () => {
    const members = [{ user: { id: 'one' }, fighter: REALXATION, active: true }]
    const scenario = { ...SCENARIO, equipment: 'epic' }
    const result = muPotential(members, scenario, RULES, START, 24)
    const heavy = muPotential(members, { ...scenario, ammo: 'heavyAmmo' }, RULES, START, 24)
    expect(result.rows[0].gear).toEqual({ tier: 4, score: 54 })
    expect(heavy.rows[0].gear).toEqual({ tier: 4, score: 58 })
    expect(heavy.total[0] / result.total[0]).toBeCloseTo(1.4 / 1.1)
    expect(heavy.rows[0].bars).toEqual(result.rows[0].bars)
    expect(muPotential(members, SCENARIO, RULES, START, 24).rows[0].gear).toBeNull()
  })
})

describe('predictionDefaults', () => {
  it('reads the owner\'s bonus and pill plan', () => {
    const env = { MU_PREDICTION_BONUS: '70', MU_PREDICTION_PILL: 'as-is' }

    expect(predictionDefaults(env)).toEqual({ bonus: 70, pill: 'as-is' })
  })

  it('keeps the bonus in range and ignores nonsense', () => {
    expect(predictionDefaults({ MU_PREDICTION_BONUS: '999' }).bonus).toBe(135)
    expect(predictionDefaults({ MU_PREDICTION_BONUS: '-5' }).bonus).toBe(0)
    const nonsense = { MU_PREDICTION_BONUS: 'lots', MU_PREDICTION_PILL: 'all' }

    expect(predictionDefaults(nonsense)).toEqual({ bonus: 50, pill: 'max' })
  })
})

describe('forecast pill countdown', () => {
  function effect(hours: number, plan: Scenario['pill'] = 'max', fighter = REALXATION) {
    return pillEffect(fighter, plan, RULES.pill, START, START + hours * HOUR_MS)
  }

  it('counts down at the selected instant and changes phase exactly at expiry', () => {
    expect(effect(0)).toEqual({ status: 'buff', remaining: 8 * HOUR_MS, factor: 1.6 })
    expect(effect(0.25).remaining).toBe(7.75 * HOUR_MS)
    expect(effect(7.75).remaining).toBe(0.25 * HOUR_MS)
    expect(effect(8)).toEqual({ status: 'debuff', remaining: 15.5 * HOUR_MS, factor: 0.4 })
    expect(effect(8.25).remaining).toBe(15.25 * HOUR_MS)
    expect(effect(23.5)).toEqual(effect(0))
    expect(effect(24).remaining).toBe(7.5 * HOUR_MS)
  })

  it('applies the selected pill plan to fresh and existing effects', () => {
    const ready = { ...REALXATION, buffEndsAt: null }
    const debuffed = { ...ready, debuffEndsAt: START + 2 * HOUR_MS }
    expect(effect(0, 'max', ready)).toEqual(effect(0))
    expect(effect(0, 'as-is', ready).status).toBe('neither')
    expect(effect(1, 'max', debuffed)).toEqual({ status: 'debuff', remaining: HOUR_MS, factor: 0.4 })
    expect(effect(2, 'max', debuffed)).toEqual(effect(0))
    expect(effect(2, 'as-is', debuffed).status).toBe('neither')
    expect(effect(8, 'as-is').status).toBe('debuff')
    expect(effect(23.5, 'as-is')).toEqual({ status: 'neither', remaining: 0, factor: 1 })
    expect(effect(1, 'none')).toEqual({ status: null, remaining: 0, factor: 1 })
  })
})

describe('memberPotential', () => {
  it('matches realxation\'s hand calculation of 1.52M during a pill', () => {
    // 10h of stored bars plus 8h of regen and one MU help, eating fish.
    const health = 140 * 1.8 + 7 * 1.8 * 0.2 * 140 + 10
    const hits = health / (10 * (1 - 0.67)) / (1 - 0.53)
    const perHit = (275 + 120) * 1.1 * 1.6 * 1.27 * 1.7 * (1 + 0.57 * 2.74)

    expect(totalAfter(run(REALXATION), 8)).toBeCloseTo(hits * perHit, 0)
  })

  it('hits the stored bars right away', () => {
    const hits = (140 + 7 * 0.2 * 140) / (10 * (1 - 0.67) * (1 - 0.53))
    const perHit = (275 + 120) * 1.1 * 1.6 * 1.27 * 1.7 * (1 + 0.57 * 2.74)

    expect(totalAfter(run(REALXATION), 0)).toBeCloseTo(hits * perHit, 0)
  })

  it('drops to the debuff\'s strength when the buff runs out', () => {
    const steps = perStep(run({ ...REALXATION, buffEndsAt: START + 2 * HOUR_MS }))

    // Steps 2 and 10 have the same health to spend, at +60% and -60% attack.
    expect(steps[2] / steps[10]).toBeCloseTo(1.6 / 0.4)
  })

  it('takes a new pill when the debuff ends if pilling when ready', () => {
    const debuffEndsIn1h = { ...REALXATION, buffEndsAt: START - 14.5 * HOUR_MS }
    const ready = perStep(run(debuffEndsIn1h, { pill: 'max' }))
    const asIs = perStep(run(debuffEndsIn1h))

    expect(ready[2]).toBeCloseTo(asIs[2])
    expect(ready[8] / asIs[8]).toBeCloseTo(1.6)
  })

  it('ignores the pill when planning without pills', () => {
    expect(run(REALXATION, { pill: 'none' })).toEqual(run({ ...REALXATION, buffEndsAt: null }))
  })

  it('starts from the bars as read plus the regen since', () => {
    const readEmpty2hAgo = { ...REALXATION, health: 0, hunger: 0, readAt: START - 2 * HOUR_MS }

    expect(startingBars(readEmpty2hAgo, SCENARIO, START)).toEqual({ health: 28, hunger: 1.4 })
  })

  it('starts from full bars when planning ahead', () => {
    const empty = { ...REALXATION, health: 0, hunger: 0 }

    expect(startingBars(empty, { ...SCENARIO, full: true }, START)).toEqual({ health: 140, hunger: 7 })
  })
})

/**
 * Any fighter the game can produce.
 */
const fighterArb = fc.record({
  base: fc.constant(REALXATION.base),
  attack: fc.double({ min: 50, max: 1000, noNaN: true }),
  ammoPercent: fc.constantFrom(0, 10, 20, 40),
  precision: fc.double({ min: 0, max: 1, noNaN: true }),
  critChance: fc.double({ min: 0, max: 1, noNaN: true }),
  critDamage: fc.double({ min: 0, max: 4, noNaN: true }),

  // The soft cap keeps both under 100%, where a hit would cost no health.
  armor: fc.double({ min: 0, max: 0.9, noNaN: true }),
  dodge: fc.double({ min: 0, max: 0.9, noNaN: true }),
  healthMax: fc.integer({ min: 50, max: 300 }),
  healthFill: fc.double({ min: 0, max: 1, noNaN: true }),
  hungerMax: fc.integer({ min: 3, max: 15 }),
  hungerFill: fc.double({ min: 0, max: 1, noNaN: true }),
  buffEndsInHours: fc.option(fc.double({ min: -24, max: 8, noNaN: true })),
  readHoursAgo: fc.double({ min: 0, max: 12, noNaN: true }),
}).map(({ healthFill, hungerFill, buffEndsInHours, readHoursAgo, ...stats }): Fighter => ({
  ...stats,
  health: stats.healthMax * healthFill,
  healthRegen: stats.healthMax / 10,
  hunger: stats.hungerMax * hungerFill,
  hungerRegen: stats.hungerMax / 10,
  buffEndsAt: buffEndsInHours == null ? null : START + buffEndsInHours * HOUR_MS,
  debuffEndsAt: null,
  readAt: START - readHoursAgo * HOUR_MS,
}))

const scenarioArb = fc.record({
  equipment: fc.constantFrom('equipped', 'epic'),
  bonus: fc.integer({ min: 0, max: 135 }),
  food: fc.constantFrom('bread', 'steak', 'cookedFish'),
  ammo: fc.constantFrom('equipped', 'lightAmmo', 'ammo', 'heavyAmmo'),
  pill: fc.constantFrom('as-is', 'max', 'none'),
  full: fc.boolean(),
}) satisfies fc.Arbitrary<Scenario>

describe('memberPotential for any fighter', () => {
  it.prop([fighterArb, scenarioArb])('is finite and never goes down', (fighter, scenario) => {
    for (const step of perStep(run(fighter, scenario))) {
      expect(Number.isFinite(step)).toBe(true)
      expect(step).toBeGreaterThanOrEqual(0)
    }
  })

  it.prop([fighterArb, scenarioArb])('never drops with more battle bonus', (fighter, scenario) => {
    expect(day(fighter, { ...scenario, bonus: scenario.bonus + 1 })).toBeGreaterThanOrEqual(day(fighter, scenario))
  })

  it.prop([fighterArb, scenarioArb])('never drops with full bars', (fighter, scenario) => {
    expect(day(fighter, { ...scenario, full: true })).toBeGreaterThanOrEqual(day(fighter, { ...scenario, full: false }))
  })

  it.prop([fighterArb, scenarioArb, fc.double({ min: 0, max: 24, noNaN: true })])(
    'never beats no pills once the buff is over',
    (fighter, scenario, endedHoursAgo) => {
      const pastBuff = { ...fighter, buffEndsAt: START - endedHoursAgo * HOUR_MS }
      const noNewPills = day(pastBuff, { ...scenario, pill: 'as-is' })

      expect(noNewPills).toBeLessThanOrEqual(day(pastBuff, { ...scenario, pill: 'none' }))
    },
  )
})

describe('leadChanges', () => {
  it('intersects the damage curves between samples in both directions', () => {
    expect(leadChanges([10, 20, 50], [5, 25, 45])).toEqual([
      { hours: 0.125, damage: 15, leader: 1 },
      { hours: 0.375, damage: 35, leader: 0 },
    ])
  })

  it('uses the last tied sample when the lead changes after a tie', () => {
    expect(leadChanges([3, 5, 5, 7], [2, 5, 5, 8])).toEqual([{ hours: 0.5, damage: 5, leader: 1 }])
  })

  it('ignores ties without a change of leader and empty forecasts', () => {
    expect(leadChanges([0, 3, 5, 7], [0, 2, 5, 6])).toEqual([])
    expect(leadChanges([0, 0], [0, 0])).toEqual([])
    expect(leadChanges([], [])).toEqual([])
  })
})

describe('muPotential', () => {
  const members = ['a', 'b', 'c'].map((id, index) => ({
    user: { id },
    fighter: { ...REALXATION, attack: REALXATION.attack * (index + 1) },
    active: true,
  }))

  const ofMu = (list: typeof members, out?: string[]) => muPotential(list, SCENARIO, RULES, START, 24, out)

  it('adds up the running totals of the members that count', () => {
    const { rows, countedMembers, total } = ofMu(members)

    expect(countedMembers).toBe(3)
    expect(rows.map(row => row.running)).toEqual(members.map(member => run(member.fighter)))
    expect(totalAfter(total, 24)).toBeCloseTo(members.reduce((sum, member) => sum + day(member.fighter, {}), 0))
  })

  it('shows inactive and left-out members without counting them', () => {
    const list = members.map(member => ({ ...member, active: member.user.id !== 'a' }))
    const { rows, countedMembers, total } = ofMu(list, ['b'])

    expect(rows).toHaveLength(3)
    expect(rows.map(row => row.counted)).toEqual([false, false, true])
    expect(countedMembers).toBe(1)
    expect(total).toEqual(run(members[2].fighter))
  })

  it('keeps exclusions independent when toggling entire units', () => {
    const first = members.slice(0, 2)
    const second = members.slice(2)
    const out = updateExclusions(['a', 'c'], ['a', 'b'], false)

    expect(out.toSorted()).toEqual(['a', 'b', 'c'])
    expect(ofMu(first, out).countedMembers).toBe(0)

    const restored = updateExclusions(out, ['a', 'b'], true)

    expect(ofMu(first, restored).total).toEqual(ofMu(first).total)
    expect(ofMu(second, restored).countedMembers).toBe(0)
    expect(updateExclusions(restored, ['c'], true)).toEqual([])
  })

  it('keeps the curve\'s length when nobody counts, and is empty without members', () => {
    const none = ofMu(members, ['a', 'b', 'c'])

    expect(none.total).toHaveLength(run(REALXATION).length)
    expect(none.total.every(value => value === 0)).toBe(true)
    expect(ofMu([]).total).toEqual([])
  })
})
