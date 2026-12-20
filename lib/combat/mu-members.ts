import type { Snapshot } from '@/lib/cache/memory'
import type { MURow, UserRow } from '@/lib/rows'

import { DAY_MS, isOlderThan, parseIso } from '@/lib/format'

export type PotentialUnit = ReturnType<typeof buildPotentialUnit>

export function buildPotentialUnit(mu: MURow, rows: UserRow[], { fighters, gameConfig }: Snapshot) {
  const inactiveDays = gameConfig.user?.isInactiveAfterDays ?? 3
  const resetCooldownDays = gameConfig.user?.resetSkillDaysCooldown
  const members = rows.flatMap((member) => {
    const fighter = fighters.get(member.id)
    if (!fighter) {
      return []
    }

    const { id, username, avatarUrl, lastConnectionAt, combatMode, gearScore, stockpileWealth } = member
    const { warPoints, ecoPoints, warShare } = member
    const user = {
      id,
      username,
      avatarUrl,
      lastConnectionAt,
      combatMode,
      gearScore,
      stockpileWealth,
      warPoints,
      ecoPoints,
      warShare,
    }

    const active = !isOlderThan(lastConnectionAt, inactiveDays * DAY_MS)
    const resetAt = parseIso(member.skillsResetAt)
    const skillResetReadyAt = resetAt != null && resetCooldownDays != null
      ? resetAt + resetCooldownDays * DAY_MS
      : null

    return [{ fighter, user, active, skillResetReadyAt }]
  })

  const { id, name, countryCode } = mu

  return { id, name, countryCode, members, inactiveDays }
}
