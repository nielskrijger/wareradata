import type { UserRow } from '@/lib/rows'

/**
 * A player stat that has a rank among all players (`damage` → `damageRank`).
 */
export type PlayerStat = {
  [K in keyof UserRow]: `${K & string}Rank` extends keyof UserRow ? K : never
}[keyof UserRow]

/**
 * A member's ranks on the stats a rank map shows, leaving out those where
 * they're unranked or at zero; much lighter for the page to ship than their {@link UserRow}.
 */
export interface MemberRanks {
  id: string
  username: string
  ranks: Partial<Record<PlayerStat, number>>
}

export function memberRanks(member: UserRow, stats: PlayerStat[]): MemberRanks {
  const ranks: MemberRanks['ranks'] = {}
  for (const stat of stats) {
    const value = member[stat]
    const rank = member[`${stat}Rank`] as number | null
    // Everyone at zero shares the last rank, which would place them for nothing.
    if (rank != null && value != null && value !== 0) {
      ranks[stat] = rank
    }
  }

  return { id: member.id, username: member.username, ranks }
}
