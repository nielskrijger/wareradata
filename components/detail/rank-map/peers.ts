import type { Peer } from './peer-ticks'
import type { RankMapGroup, RankMapRow } from './rank-map'
import { valuePosition } from './scale'

/**
 * The set to compare with, this one included.
 */
export interface Peers {
  selfId: string

  /**
   * Where the set is from, after the unit in the heading ("in Germany"), when
   * it's a slice of the whole.
   */
  scope?: string
  all: { id: string, name: string, code: string | null, groups: RankMapGroup[] }[]
}

interface Named {
  id: string
  name: string
}

/**
 * `self` and the rows to compare it with, each with its rank groups and the
 * country its flag shows.
 */
export function peersOf<T extends Named>(
  self: T,
  rows: T[],
  groups: (row: T) => RankMapGroup[],
  code: (row: T) => string | null = () => null,
): Peers {
  return { selfId: self.id, all: rows.map(o => ({ id: o.id, name: o.name, code: code(o), groups: groups(o) })) }
}

interface Homed extends Named {
  countryCode: string | null
  countryName: string | null
}

/**
 * The others from `self`'s country, for groups that compete at home (parties,
 * MUs); all of them when it has none.
 */
export function countryPeers<T extends Homed>(self: T, all: T[], groups: (row: T) => RankMapGroup[]): Peers {
  if (self.countryCode == null) {
    return peersOf(self, all, groups, o => o.countryCode)
  }

  const home = all.filter(o => o.countryCode === self.countryCode)

  return {
    ...peersOf(self, home, groups, o => o.countryCode),
    scope: self.countryName ? `in ${self.countryName}` : undefined,
  }
}

export const rowKey = (g: RankMapGroup, r: RankMapRow) => `${g.title}/${r.label}`

/**
 * Every row's peers, keyed by {@link rowKey}, leaving out the unranked and
 * those at zero. Ranks count within the set alone, as it can be a slice of
 * the whole (one country's parties), so they match the ticks.
 */
export function peerRows({ selfId, all }: Peers, groups: RankMapGroup[]) {
  const others = all.filter(p => p.id !== selfId)
  const values = new Map<string, { peer: number, value: number }[]>()
  others.forEach((p, peer) => {
    for (const g of p.groups) {
      for (const r of g.rows) {
        if (r.rank != null && r.value != null && r.value !== 0) {
          const key = rowKey(g, r)
          const row = values.get(key) ?? values.set(key, []).get(key)!
          row.push({ peer, value: r.value })
        }
      }
    }
  })

  const rows = new Map<string, PeerRow>()
  for (const g of groups) {
    for (const r of g.rows) {
      const key = rowKey(g, r)
      const own = r.rank != null && r.value != null && r.value !== 0 ? r.value : null
      const ranked = values.get(key) ?? []
      // Ties share a rank: one past how many are ahead.
      const scores = [...ranked.map(p => p.value), ...(own == null ? [] : [own])]
      const rankOf = (value: number) => 1 + scores.filter(v => v > value).length
      const best = Math.max(0, ...ranked.map(p => p.value))
      const max = Math.max(best, own ?? 0)
      const places = ranked.map(({ peer, value }): PeerPlace => [valuePosition(value, max), peer, rankOf(value)])
      rows.set(key, { places, max, best, rank: own == null ? null : rankOf(own) })
    }
  }

  return { names: others.map(({ id, name, code }): Peer => ({ id, name, code })), rows }
}

export interface PeerRow {
  places: PeerPlace[]

  /**
   * The #1's value, the end of the track.
   */
  max: number

  /**
   * The best of the others, for how far the #1 leads.
   */
  best: number

  /**
   * This one's rank within the set; null when unranked or at zero.
   */
  rank: number | null
}

/**
 * A peer's spot on a value track and rank there; `peer` indexes the rank
 * map's peer list.
 */
export type PeerPlace = [at: number, peer: number, rank: number]
