import type { Equipment, GameConfig } from '@/lib/warera/api'

import { rarityTier } from '@/lib/gear/rarity'

/**
 * The combat weapon for each rarity. Armor follows `{slot}{tier}` naming.
 */
const WEAPON_CODES = ['knife', 'gun', 'rifle', 'sniper', 'tank', 'jet'] as const

/**
 * Each item's rarity tier and each ammo's attack bonus. A few hundred bytes,
 * so it ships to the browser instead of the whole config.
 */
export interface GearLookup {
  tierByCode: Record<string, number>
  ammoBonusByCode: Record<string, number>
}

/**
 * Builds the {@link GearLookup} from the live config.
 */
export function deriveGearLookup(config: GameConfig): GearLookup {
  const items = (config.items ?? {}) as unknown as Record<string, {
    rarity?: string
    usage?: string
    flatStats?: { percentAttack?: number }
  } | undefined>

  const tierByCode: Record<string, number> = {}
  const ammoBonusByCode: Record<string, number> = {}
  for (const [code, item] of Object.entries(items)) {
    if (!item) {
      continue
    }

    const tier = rarityTier(item.rarity)
    if (tier) {
      tierByCode[code] = tier
    }

    // The attack pill carries percentAttack too, so match on usage.
    if (item.usage === 'ammo') {
      ammoBonusByCode[code] = item.flatStats?.percentAttack ?? 0
    }
  }

  return { tierByCode, ammoBonusByCode }
}

/**
 * Rarity tier (1..6) for an equipped item code, via the {@link GearLookup}.
 * Falls back to 1 for an unknown code (e.g. an item added since the last scrape).
 */
export function tierOfCode(code: string, lookup: GearLookup): number {
  return lookup.tierByCode[code] ?? 1
}

/**
 * Each gear slot's dominant rolled stat. The [min, max] roll range per rarity
 * tier is read from the live game config (see {@link deriveSlotSpecs}); this map
 * only fixes which stat each slot rolls (weapon → attack, helmet → crit dmg, …).
 */
type Bounds = Record<number, [number, number]>
export interface SlotSpec { stat: string, bounds: Bounds }
const SLOT_STATS: Record<string, string> = {
  weapon: 'attack',
  helmet: 'criticalDamages',
  chest: 'armor',
  gloves: 'precision',
  pants: 'armor',
  boots: 'dodge',
}

/**
 * Per-tier roll bounds from the live config, so they follow every rebalance.
 */
export function deriveSlotSpecs(config: GameConfig): Record<string, SlotSpec> {
  const items = config.items
  const out: Record<string, SlotSpec> = {}
  for (const [slot, stat] of Object.entries(SLOT_STATS)) {
    const bounds: Bounds = {}
    if (slot === 'weapon') {
      for (const code of WEAPON_CODES) {
        const tier = itemRarityTier(items, code)
        const range = itemStatRange(items, code, stat)
        if (tier && range) {
          bounds[tier] = range
        }
      }
    } else {
      for (let tier = 1; tier <= 6; tier++) {
        const range = itemStatRange(items, `${slot}${tier}`, stat)
        if (range) {
          bounds[tier] = range
        }
      }
    }

    out[slot] = { stat, bounds }
  }

  return out
}

/**
 * Reads an item's rarity tier (1..6, or 0 when unknown) out of gameConfig.items.
 */
function itemRarityTier(items: unknown, code: string): number {
  if (!items || typeof items !== 'object') {
    return 0
  }

  const item = (items as Record<string, { rarity?: string } | undefined>)[code]

  return rarityTier(item?.rarity)
}

/**
 * Reads an item's [min, max] roll range for a stat out of gameConfig.items. The
 * config types each item key specifically (no string index), so we narrow
 * through `unknown`; a missing or malformed entry yields null.
 */
function itemStatRange(items: unknown, code: string, stat: string): [number, number] | null {
  if (!items || typeof items !== 'object') {
    return null
  }

  const item = (items as Record<string, { dynamicStats?: Record<string, unknown> } | undefined>)[code]
  const arr = item?.dynamicStats?.[stat]
  if (Array.isArray(arr) && typeof arr[0] === 'number' && typeof arr[1] === 'number') {
    return [arr[0], arr[1]]
  }

  return null
}

/**
 * The seven slots that carry a rarity tier (weapon, ammo, five armor pieces).
 * Fixed denominator so an empty slot scores 0 rather than shrinking the divisor.
 */
const SCORE_SLOTS = ['weapon', 'ammo', 'helmet', 'chest', 'gloves', 'pants', 'boots'] as const

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x))
}

/**
 * A slot's contribution in [0, 1]: its tier (0-indexed) plus where the roll sits
 * within that tier, all over 6. Tier 1 at min-roll ≈ 0; tier 6 at max-roll = 1.
 * Empty slots contribute 0; ammo has no roll so it sits at its tier's center.
 */
function slotScore(
  slot: string,
  piece: Equipment[keyof Equipment],
  specs: Record<string, SlotSpec>,
  lookup: GearLookup,
): number {
  if (!piece) {
    return 0
  }

  // Ammo and simulated gear have a code but no roll, so score at mid-tier.
  if (typeof piece === 'string') {
    return (tierOfCode(piece, lookup) - 0.5) / 6
  }

  const spec = specs[slot]
  const tier = tierOfCode(piece.code, lookup)
  const stat = (piece.skills as Record<string, number> | undefined)?.[spec.stat]
  let frac = 0.5
  if (stat != null) {
    const [lo, hi] = spec.bounds[tier] ?? [0, 1]
    frac = hi > lo ? clamp01((stat - lo) / (hi - lo)) : 0.5
  }

  return (tier - 1 + frac) / 6
}

/**
 * Gear score in 0-100: the mean of each tier-bearing slot's tier-plus-roll
 * contribution. Empty slots count as 0, so a half-equipped loadout reads lower.
 * Nothing equipped → 0; perfectly-rolled mythic in every slot → ~100.
 *
 * `specs` come from {@link deriveSlotSpecs} and `lookup` from {@link deriveGearLookup}
 * (both off the live config).
 */
export function computeGearScore(
  equipment: Equipment | Partial<Record<keyof Equipment, string>> | undefined,
  specs: Record<string, SlotSpec>,
  lookup: GearLookup,
): number {
  if (!equipment) {
    return 0
  }

  let sum = 0
  for (const slot of SCORE_SLOTS) {
    sum += slotScore(slot, equipment[slot], specs, lookup)
  }

  return Math.round((sum / SCORE_SLOTS.length) * 100)
}

export interface EquipmentPreset {
  tier: number
  attack: number
  critChance: number
  critDamage: number
  precision: number
  armor: number
  dodge: number
  scoresByAmmoBonus: Record<number, number>
}

export function deriveEquipmentPresets(config: GameConfig, lookup: GearLookup) {
  const presets: Record<string, EquipmentPreset> = {}
  const specs = deriveSlotSpecs(config)
  const midpoint = ([min, max]: [number, number]) => (min + max) / 2
  for (const weapon of WEAPON_CODES) {
    const rarity = config.items?.[weapon]?.rarity
    const tier = lookup.tierByCode[weapon]
    const criticalChance = itemStatRange(config.items, weapon, 'criticalChance')
    if (!rarity || !tier || !criticalChance || Object.values(specs).some(spec => !spec.bounds[tier])) {
      continue
    }

    const set = Object.fromEntries(Object.keys(specs).map(slot => [slot, slot === 'weapon' ? weapon : slot + tier]))
    // The member's attack skill identifies equipped ammo by its bonus.
    const scoresByAmmoBonus: Record<number, number> = { 0: computeGearScore(set, specs, lookup) }
    for (const [ammo, bonus] of Object.entries(lookup.ammoBonusByCode)) {
      scoresByAmmoBonus[bonus] = computeGearScore({ ...set, ammo }, specs, lookup)
    }

    presets[rarity] = {
      tier,
      attack: midpoint(specs.weapon.bounds[tier]),
      critChance: midpoint(criticalChance),
      critDamage: midpoint(specs.helmet.bounds[tier]),
      precision: midpoint(specs.gloves.bounds[tier]),
      armor: midpoint(specs.chest.bounds[tier]) + midpoint(specs.pants.bounds[tier]),
      dodge: midpoint(specs.boots.bounds[tier]),
      scoresByAmmoBonus,
    }
  }

  return presets
}

/**
 * Bucket a 0-100 gear score into a rarity tier (1-6). Because the score is
 * tier-anchored (see {@link computeGearScore}), the band lands on the loadout's
 * actual rarity: a full-Epic loadout scores ~45-64 and buckets as Epic (4).
 */
export function gearScoreTier(score: number | null | undefined): number {
  if (!score || score <= 0) {
    return 1
  }

  return Math.max(1, Math.min(6, Math.ceil((score / 100) * 6)))
}

/**
 * The loadout's tier: the rounded mean of the weapon and five armor tiers, an
 * empty slot counting 0. Null when nothing tier-bearing is equipped.
 */
export function computeGearTier(equipment: Equipment | undefined, lookup: GearLookup): number | null {
  if (!equipment) {
    return null
  }

  const slots = ['weapon', 'helmet', 'chest', 'gloves', 'pants', 'boots'] as const
  let sum = 0
  let present = 0
  for (const slot of slots) {
    const v = equipment[slot]
    if (!v) {
      continue
    }

    const code = typeof v === 'string' ? v : v.code
    sum += tierOfCode(code, lookup)
    present += 1
  }

  if (present === 0) {
    return null
  }

  return Math.max(1, Math.min(6, Math.round(sum / slots.length)))
}
