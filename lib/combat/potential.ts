import type { EquipmentPreset } from '@/lib/gear/score'
import type { GameConfig, User } from '@/lib/warera/api'

import { HOUR_MS, parseIso } from '@/lib/format'
import { deriveEquipmentPresets, deriveGearLookup } from '@/lib/gear/score'

/**
 * `max` has everyone pill whenever they can, `as-is` keeps today's pills.
 */
export const PILL_PLANS = ['max', 'as-is', 'none'] as const
export type PillPlan = typeof PILL_PLANS[number]

/**
 * The fight rules a forecast needs, read from the live game config. Small
 * enough to ship to the browser.
 */
export interface FightRules {
  healthPerHit: number

  /**
   * The attack pill's swing, as a fraction, and how long its buff and the
   * debuff after it last.
   */
  pill: { attack: number, buffHours: number, debuffHours: number }

  /**
   * Share of max health each food restores, by item code.
   */
  foods: Record<string, number>

  /**
   * Attack bonus percent of each ammo, by item code.
   */
  ammo: Record<string, number>
  equipment: Record<string, EquipmentPreset>
  armorCap: number
  dodgeCap: number
  precisionOverflow: number
  critOverflow: number

  /**
   * Where a forecast starts before the viewer changes anything; the owner sets
   * them in the environment.
   */
  defaults: { bonus: number, pill: PillPlan }
}

export const MAX_BONUS = 135

type Env = Record<string, string | undefined>

/**
 * `MU_PREDICTION_BONUS` and `MU_PREDICTION_PILL` set the forecast's starting
 * battle bonus and pill plan. 50 is a typical battle's bonus.
 */
export function predictionDefaults(
  env: Env = process.env,
): FightRules['defaults'] {
  const bonus = Number.parseInt(env.MU_PREDICTION_BONUS ?? '', 10)
  const pill = PILL_PLANS.find(plan => plan === env.MU_PREDICTION_PILL)

  return {
    bonus: Number.isNaN(bonus) ? 50 : Math.min(MAX_BONUS, Math.max(0, bonus)),
    pill: pill ?? 'max',
  }
}

/**
 * Asking the MU for help gives 10 health every 12 hours; the config doesn't
 * carry it.
 */
const HELP_HEALTH = 10
export const HELP_EVERY_HOURS = 12

interface ConfigItem {
  flatStats?: {
    healthRegenPercent?: number
    percentAttack?: number
    buffDurationHours?: number
    debuffDurationHours?: number
  }
}

export function deriveFightRules(config: GameConfig, env: Env = process.env): FightRules {
  const items = Object.entries((config.items ?? {}) as unknown as Record<string, ConfigItem>)
  const pill = items.find(([, item]) => item.flatStats?.buffDurationHours)?.[1].flatStats
  const gear = deriveGearLookup(config)

  return {
    healthPerHit: config.battle?.healthCost ?? 10,
    pill: {
      attack: (pill?.percentAttack ?? 0) / 100,
      buffHours: pill?.buffDurationHours ?? 0,
      debuffHours: pill?.debuffDurationHours ?? 0,
    },
    foods: Object.fromEntries(items.flatMap(([code, item]) => {
      const healPercent = item.flatStats?.healthRegenPercent

      return healPercent ? [[code, healPercent / 100]] : []
    })),
    ammo: gear.ammoBonusByCode,
    equipment: deriveEquipmentPresets(config, gear),
    armorCap: config.skills?.armor?.softCap ?? 40,
    dodgeCap: config.skills?.dodge?.softCap ?? 40,
    precisionOverflow: config.skills?.precision?.skillOverflowValue ?? 4,
    critOverflow: config.skills?.criticalChance?.skillOverflowValue ?? 4,
    defaults: predictionDefaults(env),
  }
}

/**
 * What a member brings to a fight, from their scraped skills. Fractions are
 * 0-1; armor and dodge are the game's effective values (after the soft cap).
 */
export interface Fighter {
  /**
   * Raw points preserve bonuses that would be lost by reversing capped percentages.
   */
  base: {
    attack: number
    rankMultiplier: number
    precision: number
    critChance: number
    critDamage: number
    armor: number
    dodge: number
  }

  /**
   * Skill + weapon + precision overflow, times the military rank bonus: attack
   * before ammo and the pill.
   */
  attack: number
  ammoPercent: number
  precision: number
  critChance: number

  /**
   * Extra damage of a crit, as a fraction (2.0 for +200%).
   */
  critDamage: number
  armor: number
  dodge: number
  health: number
  healthMax: number
  healthRegen: number
  hunger: number
  hungerMax: number
  hungerRegen: number
  buffEndsAt: number | null
  debuffEndsAt: number | null

  /**
   * When the bars were read, so the forecast can add the regen since.
   */
  readAt: number
}

export function fighterFromUser(user: User, fallbackReadAt: number): Fighter | null {
  const skills = user.skills
  if (!skills) {
    return null
  }

  const fraction = (percent: number | undefined) => Math.min(100, percent ?? 0) / 100
  const { attack, health, hunger, precision, criticalChance, criticalDamages, armor, dodge } = skills
  const rankMultiplier = 1 + attack.militaryRankPercent / 100

  return {
    base: {
      attack: attack.value,
      rankMultiplier,
      precision: precision.total - (precision.equipment ?? 0) - (precision.limited ?? 0),
      critChance: criticalChance.total - (criticalChance.weapon ?? 0) - (criticalChance.limited ?? 0),
      critDamage: criticalDamages.total - (criticalDamages.equipment ?? 0) - (criticalDamages.overflow ?? 0),
      armor: armor.total - (armor.equipment ?? 0),
      dodge: dodge.total - (dodge.equipment ?? 0),
    },
    attack: (attack.value + (attack.weapon ?? 0) + (attack.overflow ?? 0)) * rankMultiplier,
    ammoPercent: attack.ammoPercent,
    precision: fraction(precision.total),
    critChance: fraction(criticalChance.total),
    critDamage: criticalDamages.total / 100,
    armor: fraction(armor.totalAfterSoftCap),
    dodge: fraction(dodge.totalAfterSoftCap),
    health: health.currentBarValue,
    healthMax: health.total,
    healthRegen: health.hourlyBarRegen,
    hunger: hunger.currentBarValue,
    hungerMax: hunger.total,
    hungerRegen: hunger.hourlyBarRegen,
    buffEndsAt: parseIso(user.buffs?.buffEndAt),
    debuffEndsAt: parseIso(user.buffs?.debuffEndAt),
    readAt: parseIso(user.lastRefreshedAt) ?? fallbackReadAt,
  }
}

export interface Scenario {
  /**
   * Battle bonus percent: 55 makes every hit 1.55×.
   */
  bonus: number
  food: string
  equipment: string

  /**
   * An ammo item code, or `equipped` for what each member has on.
   */
  ammo: string
  pill: PillPlan

  /**
   * Everyone starts with full health and hunger, to plan ahead.
   */
  full: boolean
}

function equip(fighter: Fighter, set: EquipmentPreset, rules: FightRules): Fighter {
  const { base } = fighter
  const precision = base.precision + set.precision
  const critChance = base.critChance + set.critChance
  const attackBonus = Math.max(0, precision - 100) * rules.precisionOverflow
  const critBonus = Math.max(0, critChance - 100) * rules.critOverflow
  const effective = (points: number, cap: number) => Math.round(100 * points / (points + cap)) / 100

  return {
    ...fighter,
    attack: (base.attack + set.attack + attackBonus) * base.rankMultiplier,
    precision: Math.min(100, precision) / 100,
    critChance: Math.min(100, critChance) / 100,
    critDamage: (base.critDamage + set.critDamage + critBonus) / 100,
    armor: effective(base.armor + set.armor, rules.armorCap),
    dodge: effective(base.dodge + set.dodge, rules.dodgeCap),
  }
}

/**
 * Average damage of one hit before the pill: misses do half and can't crit.
 */
function hitDamage(fighter: Fighter, ammoPercent: number, bonus: number): number {
  const attack = fighter.attack * (1 + ammoPercent / 100) * (1 + bonus / 100)
  const { precision, critChance, critDamage } = fighter

  return attack * (precision * (1 + critChance * critDamage) + (1 - precision) * 0.5)
}

/**
 * Average health one hit costs: armor shrinks it, a dodge skips it.
 */
function hitCost(fighter: Fighter, rules: FightRules): number {
  return rules.healthPerHit * (1 - fighter.armor) * (1 - fighter.dodge)
}

export function pillEffect(fighter: Fighter, plan: PillPlan, pill: FightRules['pill'], start: number, at: number) {
  const { attack, buffHours, debuffHours } = pill
  const buff = (remaining: number) => ({ status: 'buff' as const, remaining, factor: 1 + attack })
  const debuff = (remaining: number) => ({ status: 'debuff' as const, remaining, factor: 1 - attack })

  if (plan === 'none') {
    return { status: null, remaining: 0, factor: 1 }
  }

  if (fighter.buffEndsAt && at < fighter.buffEndsAt) {
    return buff(fighter.buffEndsAt - at)
  }

  const debuffEndsAt = fighter.debuffEndsAt ?? (fighter.buffEndsAt && fighter.buffEndsAt + debuffHours * HOUR_MS)
  if (debuffEndsAt && at < debuffEndsAt) {
    return debuff(debuffEndsAt - at)
  }

  const cycle = (buffHours + debuffHours) * HOUR_MS
  if (plan === 'as-is' || cycle <= 0) {
    return { status: 'neither' as const, remaining: 0, factor: 1 }
  }

  // The next pill starts as soon as the debuff expires.
  const elapsed = (at - Math.max(debuffEndsAt ?? start, start)) % cycle
  const duration = buffHours * HOUR_MS

  return elapsed < duration ? buff(duration - elapsed) : debuff(cycle - elapsed)
}

export const STEP_HOURS = 0.25
export const FORECAST_HOURS = 24
export const LAST_STEP = FORECAST_HOURS / STEP_HOURS

/**
 * The health and hunger a member starts the forecast with: their last-read
 * bars plus the regen since, or full bars when planning ahead.
 */
export function startingBars(fighter: Fighter, scenario: Scenario, start: number): { health: number, hunger: number } {
  if (scenario.full) {
    return { health: fighter.healthMax, hunger: fighter.hungerMax }
  }

  const hoursSinceRead = Math.max(0, (start - fighter.readAt) / HOUR_MS)

  return {
    health: Math.min(fighter.healthMax, fighter.health + fighter.healthRegen * hoursSinceRead),
    hunger: Math.min(fighter.hungerMax, fighter.hunger + fighter.hungerRegen * hoursSinceRead),
  }
}

/**
 * Spend stored bars immediately and regenerated points as they arrive.
 */
export function memberPotential(
  fighter: Fighter,
  scenario: Scenario,
  rules: FightRules,
  start: number,
  hours: number,
) {
  const preset = rules.equipment[scenario.equipment]
  const equipped = preset ? equip(fighter, preset, rules) : fighter
  const ammo = scenario.ammo === 'equipped' ? fighter.ammoPercent : rules.ammo[scenario.ammo] ?? 0
  const gear = preset
    ? { tier: preset.tier, score: preset.scoresByAmmoBonus[ammo] ?? preset.scoresByAmmoBonus[0] }
    : null

  const healthPerFood = (rules.foods[scenario.food] ?? 0) * fighter.healthMax
  const damage = hitDamage(equipped, ammo, scenario.bonus)
  const cost = hitCost(equipped, rules)

  const bars = startingBars(fighter, scenario, start)
  let { health, hunger } = bars
  let total = 0
  const running: number[] = []
  for (let step = 0; step <= hours / STEP_HOURS; step++) {
    // A step's regen is hit as it comes in, so around the step's middle.
    const at = start + Math.max(0, step - 0.5) * STEP_HOURS * HOUR_MS
    const { factor } = pillEffect(fighter, scenario.pill, rules.pill, start, at)
    total += ((health + hunger * healthPerFood) / cost) * damage * factor
    running.push(total)

    const help = step % (HELP_EVERY_HOURS / STEP_HOURS) === 0 ? HELP_HEALTH : 0
    health = Math.min(fighter.healthMax, fighter.healthRegen * STEP_HOURS + help)
    hunger = Math.min(fighter.hungerMax, fighter.hungerRegen * STEP_HOURS)
  }

  return { bars, running, gear }
}

/**
 * A running total's value `hours` from its start; 0 is what can be hit now.
 */
export function totalAfter(running: number[], hours: number): number {
  return running[Math.min(running.length - 1, Math.round(hours / STEP_HOURS))] ?? 0
}

/**
 * A tie only counts as a crossover if the other MU pulls ahead.
 */
export function leadChanges(first: number[], second: number[]) {
  const changes: { hours: number, damage: number, leader: 0 | 1 }[] = []
  let previous = 0
  let lead = 0
  for (let i = 0; i < Math.min(first.length, second.length); i++) {
    const gap = second[i] - first[i]
    if (gap * lead < 0) {
      // Intersect the two straight segments between forecast samples.
      const fraction = previous / (previous - gap)
      changes.push({
        hours: (i - 1 + fraction) * STEP_HOURS,
        damage: first[i - 1] + fraction * (first[i] - first[i - 1]),
        leader: gap > 0 ? 1 : 0,
      })
    }

    lead = gap || lead
    previous = gap
  }

  return changes
}

/**
 * Both rosters share one exclusion list. A checkbox only changes its own members.
 */
export function updateExclusions(out: string[], ids: string[], count: boolean): string[] {
  const others = out.filter(id => !ids.includes(id))

  return count ? others : [...others, ...ids]
}

/**
 * An MU's members through a scenario: each one's starting bars and running
 * total, and the running total of those that count. Inactive members (their
 * full bars would inflate it) and those in `out` are shown but never counted.
 */
export function muPotential<Member extends { fighter: Fighter, user: { id: string }, active: boolean }>(
  members: Member[],
  scenario: Scenario,
  rules: FightRules,
  start: number,
  hours: number,
  out: string[] = [],
) {
  const rows = members.map(member => ({
    ...member,
    ...memberPotential(member.fighter, scenario, rules, start, hours),
    counted: member.active && !out.includes(member.user.id),
  }))

  const counted = rows.filter(row => row.counted)
  const total = rows[0]?.running.map((_, step) => counted.reduce((sum, row) => sum + row.running[step], 0)) ?? []

  return { rows, countedMembers: counted.length, total }
}
