import type { Forecast } from './damage-potential'
import type { FightRules, PillPlan } from '@/lib/combat/potential'

import { pillEffect, STEP_HOURS } from '@/lib/combat/potential'
import { formatDuration, HOUR_MS, percentOf } from '@/lib/format'

export function forecastLabel(hours: number) {
  if (!hours) {
    return 'Now'
  }

  return Number.isInteger(hours) ? `+${hours}h` : `+${formatDuration(hours * HOUR_MS)}`
}

export function forecastTime(pinned: number | null) {
  const step = pinned ?? 0

  return { step, label: forecastLabel(step * STEP_HOURS) }
}

export function rosterAtStep(
  forecast: Forecast,
  step: number,
  start: number,
  plan: PillPlan,
  pill: FightRules['pill'],
) {
  const { unit, color, rows, total } = forecast
  const at = start + step * STEP_HOURS * HOUR_MS
  const damage = total[step] ?? 0
  const members = rows.map((row) => {
    const { user, fighter, bars, running, active, counted, skillResetReadyAt } = row
    const effect = pillEffect(fighter, plan, pill, start, at)
    const now = running[0]
    const projected = running[step]

    return {
      unit,
      color,
      user,
      active,
      counted,
      presetTier: row.gear?.tier,
      now,
      gain: projected - now,
      share: counted && damage > 0 ? projected / damage : null,
      effect,
      endsAt: effect.remaining > 0 ? new Date(at + effect.remaining).toISOString() : null,
      values: {
        member: user.username,
        damage: projected,
        health: percentOf(bars.health, fighter.healthMax),
        hunger: percentOf(bars.hunger, fighter.hungerMax),
        gear: row.gear?.score ?? user.gearScore,
        buff: effect.status === 'debuff' ? -effect.remaining : effect.remaining,
        skills: user.warShare,
        stockpile: user.stockpileWealth,
        build: user.combatMode,
        skillReset: skillResetReadyAt == null ? null : Math.max(0, skillResetReadyAt - start),
      },
    }
  })

  const selected = members.filter(member => member.counted)
  function mean(key: 'health' | 'hunger' | 'gear' | 'skills') {
    const values = selected.map(member => member.values[key]).filter(value => value != null)

    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
  }

  return {
    unit,
    color,
    members,
    damage,
    health: mean('health'),
    hunger: mean('hunger'),
    gear: mean('gear'),
    skills: mean('skills'),
    buffs: selected.filter(member => member.effect.status === 'buff').length,
    debuffs: selected.filter(member => member.effect.status === 'debuff').length,
    stockpile: selected.every(member => member.values.stockpile != null)
      ? selected.reduce((sum, member) => sum + (member.values.stockpile ?? 0), 0)
      : null,
    selected: forecast.countedMembers,
    active: members.filter(member => member.active),
  }
}

export type Roster = ReturnType<typeof rosterAtStep>
export type Member = Roster['members'][number]
export interface Sort {
  key: keyof Member['values']
  descending: boolean
}

export function compareMembers(left: Member, right: Member, { key, descending }: Sort) {
  if (left.active !== right.active) {
    return left.active ? -1 : 1
  }

  const a = left.values[key]
  const b = right.values[key]
  if (a == null || b == null) {
    return Number(a == null) - Number(b == null)
  }

  const order = typeof a === 'string' ? a.localeCompare(String(b), 'en') : a - Number(b)

  return descending ? -order : order
}
