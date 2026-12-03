'use client'

import type { ReactNode } from 'react'

import type { PeerPlace } from './peers'

import { createContext, use, useState } from 'react'

import { Flag } from '@/components/flag'
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs'
import { formatNumber, formatRank, ofFirst } from '@/lib/format'
import { valueShare } from './scale'

import { PinnedName, TickTrack } from './tick-track'
import { useUrlPin } from './url-pin'

export interface Peer {
  id: string
  name: string

  /**
   * Its country, for a flag.
   */
  code: string | null
}

export type RankMapView = 'peers' | 'members'

const PeerContext = createContext<{
  view: RankMapView
  show: (view: RankMapView) => void
  hovered: string | null
  hover: (id: string | null) => void
  pinned: string | null
  pin: (id: string | null) => void
} | null>(null)

/**
 * The rank map's view and highlighted peers; only inside {@link RankMapViews}.
 */
function usePeers() {
  const peers = use(PeerContext)
  if (!peers) {
    throw new Error('usePeers needs a <RankMapViews> around it')
  }

  return peers
}

/**
 * Holds which set the rank map's ticks show, as `data-view` for the
 * `group/rank-map` variants, which peer the pointer is on, and which is pinned.
 */
export function RankMapViews({ children }: { children: ReactNode }) {
  const [view, setView] = useState<RankMapView>('peers')
  const [hovered, setHovered] = useState<string | null>(null)
  const [pinned, pin] = useUrlPin('peer')

  return (
    <PeerContext value={{ view, show: setView, hovered, hover: setHovered, pinned, pin }}>
      <div className="group/rank-map" data-view={view}>{children}</div>
    </PeerContext>
  )
}

/**
 * Picks the set the rank map compares with, each tab named with its size.
 */
export function ViewTabs({ tabs }: { tabs: Record<RankMapView, { label: string, count: number }> }) {
  const { view, show } = usePeers()

  return (
    <Tabs value={view} onValueChange={next => show(next as RankMapView)}>
      {/* Switching views keeps either pin. */}
      <TabsList className="mb-1" data-keeps-pin>
        {(['peers', 'members'] as const).map(v => (
          <TabsTab key={v} value={v} className="inline-flex items-baseline gap-1.5 first:pl-0">
            {tabs[v].label}
            <span className="text-muted-foreground/70 text-xs tabular-nums">{formatNumber(tabs[v].count)}</span>
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  )
}

/**
 * The pinned peer, with its flag; for the rank map legend.
 */
export function PinnedPeerName({ peers }: { peers: Peer[] }) {
  const { pinned, pin } = usePeers()
  const peer = peers.find(p => p.id === pinned)

  return peer && (
    <PinnedName unpin={() => pin(null)}>
      <span>
        <Flag code={peer.code} className="mr-1 align-[-1px]" />
        {peer.name}
      </span>
    </PinnedName>
  )
}

/**
 * The other groups as ticks on a value track, by their share of the #1's value.
 */
export function PeerTicks({ places, peers, color }: { places: PeerPlace[], peers: Peer[], color: string }) {
  const { hovered, hover, pinned, pin } = usePeers()

  return (
    <TickTrack
      spots={places.map(([at, peer]) => [at, peers[peer].id])}
      alpha={0.35}
      color={color}
      hovered={hovered}
      hover={hover}
      pinned={pinned}
      pin={pin}
      label={(id) => {
        const [at, peer, rank] = places.find(([, p]) => peers[p].id === id)!

        return (
          <>
            <Flag code={peers[peer].code} className="mr-1 align-[-1px]" />
            {peers[peer].name}
            <span className="text-muted-foreground">
              {' · '}
              {formatRank(rank)}
              {' · '}
              {ofFirst(valueShare(at))}
            </span>
          </>
        )
      }}
    />
  )
}
