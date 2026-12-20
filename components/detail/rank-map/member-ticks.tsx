'use client'

import type { ReactNode } from 'react'

import type { MemberRanks, PlayerStat } from './members'

import { use, useState } from 'react'

import { UserHoverCard } from '@/components/user-hover-card'
import { formatRank, topPercent } from '@/lib/format'
import { HighlightedPlayerContext } from './highlighted-player-context'
import { rankPosition } from './scale'
import { PinnedName, TickTrack } from './tick-track'
import { useUrlPin } from './url-pin'

export function HighlightedPlayerProvider({ children }: { children: ReactNode }) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [pinned, pin] = useUrlPin('player')

  return (
    <HighlightedPlayerContext value={{ hovered, pinned, hover: setHovered, pin }}>
      {children}
    </HighlightedPlayerContext>
  )
}

/**
 * The pinned player, with their player card; for the rank map legend.
 */
export function HighlightedPlayerName({ members }: { members: MemberRanks[] }) {
  const { pinned, pin } = use(HighlightedPlayerContext)
  const pinnedMember = members.find(m => m.id === pinned)

  return pinnedMember && (
    <PinnedName unpin={() => pin(null)}>
      <UserHoverCard userId={pinnedMember.id}>
        <span className="cursor-default underline decoration-dotted underline-offset-2">
          {pinnedMember.username}
        </span>
      </UserHoverCard>
    </PinnedName>
  )
}

/**
 * The members as ticks on a `stat` track, by their rank among all players.
 */
export function MemberTicks({ stat, members, players, color }: MemberTicksProps) {
  const { hovered, pinned, hover, pin } = use(HighlightedPlayerContext)
  const spots = members.flatMap((m): [number, string][] => {
    const rank = m.ranks[stat]

    return rank == null ? [] : [[rankPosition(rank, players), m.id]]
  })

  return (
    <TickTrack
      spots={spots}
      // Big groups get fainter ticks so they don't turn into a solid bar.
      alpha={members.length > 60 ? 0.12 : 0.7}
      color={color}
      hovered={hovered}
      hover={hover}
      pinned={pinned}
      pin={pin}
      label={(id) => {
        const member = members.find(m => m.id === id)!
        const rank = member.ranks[stat]!

        return (
          <>
            {member.username}
            <span className="text-muted-foreground">
              {' · '}
              {formatRank(rank)}
              {' · '}
              {topPercent(rank, players)}
            </span>
          </>
        )
      }}
    />
  )
}

interface MemberTicksProps {
  stat: PlayerStat
  members: MemberRanks[]

  /**
   * Size of the player set the ranks are in.
   */
  players: number
  color: string
}
