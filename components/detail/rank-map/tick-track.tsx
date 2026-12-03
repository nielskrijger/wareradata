'use client'

import type { MouseEvent, ReactNode } from 'react'

import { StemDot } from '@/components/detail/stem'
import { cn } from '@/lib/utils'

/**
 * How far from a tick, in pixels, the pointer still picks it.
 */
const PICK_RADIUS = 8

interface Props {
  /**
   * Everyone on the track, by their spot on it (0–100).
   */
  spots: [at: number, id: string][]

  /**
   * Opacity of one tick; ticks sharing a spot add up, so crowded stretches read brighter.
   */
  alpha: number
  color: string
  hovered: string | null
  hover: (id: string | null) => void
  pinned: string | null
  pin: (id: string | null) => void

  /**
   * What the label above a highlighted tick says about them.
   */
  label: (id: string) => ReactNode
}

/**
 * Ticks on a rank map track. Pointing at one marks the nearest with a white
 * tick and labels it; clicking pins them as a white dot. While anyone is
 * highlighted, the other ticks fade.
 */
export function TickTrack({ spots, alpha, color, hovered, hover, pinned, pin, label }: Props) {
  // One path per count, so thousands of ticks stay a handful of elements.
  const paths = new Map<number, number[]>()
  for (const [at, count] of tickCounts(spots)) {
    const path = paths.get(count)
    if (path) {
      path.push(at)
    } else {
      paths.set(count, [at])
    }
  }

  const at = (id: string | null) => spots.find(([, s]) => s === id)?.[0]
  const pinnedAt = at(pinned)
  const hoveredAt = hovered === pinned ? undefined : at(hovered)
  const labelled = hoveredAt == null ? pinned : hovered
  const labelledAt = at(labelled)

  function nearest(e: MouseEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const pointer = ((e.clientX - box.left) / box.width) * 100
    let found: string | null = null
    let distance = (PICK_RADIUS / box.width) * 100
    for (const [at, id] of spots) {
      const d = Math.abs(at - pointer)
      if (d <= distance) {
        found = id
        distance = d
      }
    }

    return found
  }

  return (
    <div className="group absolute inset-0">
      <svg
        className={cn(
          'absolute inset-0 size-full transition-opacity duration-150',
          (hovered != null || pinned != null) && 'opacity-60',
        )}
        viewBox="0 0 100 16"
        preserveAspectRatio="none"
        aria-hidden
      >
        {[...paths].map(([count, spots]) => (
          <path
            key={count}
            d={spots.map(at => `M${at} 2V14`).join('')}
            stroke={color}
            strokeOpacity={1 - (1 - alpha) ** count}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {pinnedAt != null && <StemDot at={pinnedAt} color="white" className="z-10" />}
      {hoveredAt != null && (
        <div
          className="absolute top-0 z-10 h-4 w-0.5 -translate-x-1/2 rounded-full bg-white"
          style={{ left: `${hoveredAt}%` }}
        />
      )}
      {labelled != null && labelledAt != null && (
        // Only on the track under the pointer.
        <div
          className={`bg-card pointer-events-none absolute bottom-full z-30 mb-1 hidden -translate-x-1/2 rounded
            border px-1.5 py-0.5 text-[10px] whitespace-nowrap shadow group-hover:block`}
          style={{ left: `${labelledAt}%` }}
        >
          {label(labelled)}
        </div>
      )}
      <div
        className="absolute inset-0 z-20 cursor-pointer"
        data-keeps-pin
        onPointerMove={(e) => {
          const id = nearest(e)
          if (id !== hovered) {
            hover(id)
          }
        }}
        onPointerLeave={() => hover(null)}
        onClick={e => pin(nearest(e))}
      />
    </div>
  )
}

/**
 * How many sit in each quarter percent of the track, so a big set stays a
 * few hundred ticks.
 */
function tickCounts(spots: [at: number, id: string][]) {
  const counts = new Map<number, number>()
  for (const [at] of spots) {
    const key = Math.round(at * 4) / 4
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  return counts
}

/**
 * The pinned one, for the rank map legend, with a button to unpin.
 */
export function PinnedName({ unpin, children }: { unpin: () => void, children: ReactNode }) {
  return (
    <span className="text-foreground ml-2 inline-flex items-center gap-1.5" data-keeps-pin>
      <span className="ring-card size-2.5 rounded-full bg-white ring-2" />
      {children}
      <button
        type="button"
        aria-label="Unpin"
        className="text-muted-foreground hover:text-foreground -my-1 px-1"
        onClick={unpin}
      >
        ×
      </button>
    </span>
  )
}
