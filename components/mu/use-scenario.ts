import type { FightRules } from '@/lib/combat/potential'

import {
  parseAsBoolean,
  parseAsInteger,
  parseAsStringLiteral,
  useQueryStates,
} from 'nuqs'

import { PILL_PLANS } from '@/lib/combat/potential'

/**
 * A shared link restores the same forecast.
 */
export function useScenario(rules: FightRules) {
  const foods = Object.keys(rules.foods).sort((a, b) => rules.foods[b] - rules.foods[a])

  return useQueryStates({
    bonus: parseAsInteger.withDefault(rules.defaults.bonus),
    food: parseAsStringLiteral(foods).withDefault(foods[0] ?? ''),
    equipment: parseAsStringLiteral(['equipped', ...Object.keys(rules.equipment)]).withDefault('equipped'),
    ammo: parseAsStringLiteral(['equipped', ...Object.keys(rules.ammo)]).withDefault('equipped'),
    pill: parseAsStringLiteral(PILL_PLANS).withDefault(rules.defaults.pill),
    full: parseAsBoolean.withDefault(false),
  })
}
