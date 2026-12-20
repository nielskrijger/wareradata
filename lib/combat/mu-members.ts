import type { Snapshot } from '@/lib/cache/memory'
import type { Fighter } from '@/lib/combat/potential'
import type { MURow, UserRow } from '@/lib/rows'

import { DAY_MS, isOlderThan, parseIso } from '@/lib/format'

export type MemberUser = Pick<
  UserRow,
  | 'id'
  | 'username'
  | 'avatarUrl'
  | 'colorScheme'
  | 'countryCode'
  | 'buffStatus'
  | 'buffEndsAt'
  | 'lastConnectionAt'
  | 'combatMode'
>

interface PotentialMember {
  user: MemberUser
  fighter: Fighter

  /**
   * False when the game counts them as inactive.
   */
  active: boolean

  /**
   * When the next skill reset is allowed; null when unknown.
   */
  skillResetReadyAt: number | null
}

export type PotentialUnit = ReturnType<typeof buildPotentialUnit>

export function buildPotentialUnit(mu: MURow, rows: UserRow[], { fighters, gameConfig }: Snapshot) {
  const inactiveDays = gameConfig.user?.isInactiveAfterDays ?? 3
  const resetCooldownDays = gameConfig.user?.resetSkillDaysCooldown
  const members = rows.flatMap((member): PotentialMember[] => {
    const fighter = fighters.get(member.id)
    if (!fighter) {
      return []
    }

    const { id, username, avatarUrl, colorScheme, countryCode, buffStatus, buffEndsAt } = member
    const { lastConnectionAt, combatMode, skillsResetAt } = member
    const user = {
      id,
      username,
      avatarUrl,
      colorScheme,
      countryCode,
      buffStatus,
      buffEndsAt,
      lastConnectionAt,
      combatMode,
    }

    const active = !isOlderThan(lastConnectionAt, inactiveDays * DAY_MS)
    const resetAt = parseIso(skillsResetAt)
    const skillResetReadyAt = resetAt != null && resetCooldownDays != null
      ? resetAt + resetCooldownDays * DAY_MS
      : null

    return [{ fighter, user, active, skillResetReadyAt }]
  })

  const { id, name, countryCode, memberCount, lastRefreshedAt } = mu

  return { id, name, countryCode, memberCount, lastRefreshedAt, members, inactiveDays }
}
