import type { MouseEvent } from 'react'

import { DefaultZIndexes, usePlotArea, ZIndexLayer } from 'recharts'

import { FORECAST_HOURS, LAST_STEP, STEP_HOURS } from '@/lib/combat/potential'

interface Props {
  pinned: number | null
  hovered: number | null
  onHover: (step: number | null) => void
  onPin: (step: number | null) => void
  valueText: string
}

export function ForecastCursor({ pinned, hovered, onHover, onPin, valueText }: Props) {
  const plot = usePlotArea()
  const step = pinned ?? hovered ?? 0
  if (!plot) {
    return null
  }

  function nearest(event: MouseEvent<SVGRectElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const fraction = Math.max(0, Math.min(1, (event.clientX - left) / width))

    return Math.round(fraction * LAST_STEP)
  }

  return (
    <ZIndexLayer zIndex={DefaultZIndexes.label + 1}>
      <rect
        {...plot}
        fill="transparent"
        className="focus-visible:stroke-ring cursor-crosshair touch-manipulation outline-none"
        role="slider"
        aria-label="Forecast time"
        aria-valuemin={0}
        aria-valuemax={FORECAST_HOURS}
        aria-valuenow={step * STEP_HOURS}
        aria-valuetext={valueText}
        tabIndex={0}
        onPointerMove={(event) => {
          if (pinned == null && event.pointerType === 'mouse') {
            onHover(nearest(event))
          }
        }}
        onPointerLeave={() => onHover(null)}
        onClick={(event) => {
          const next = nearest(event)
          onPin(next === pinned ? null : next)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onPin(null)

            return
          }

          const steps: Record<string, number> = {
            ArrowLeft: step - 1,
            ArrowDown: step - 1,
            ArrowRight: step + 1,
            ArrowUp: step + 1,
            Home: 0,
            End: LAST_STEP,
          }

          const next = steps[event.key]

          if (next !== undefined) {
            event.preventDefault()
            onPin(Math.max(0, Math.min(next, LAST_STEP)))
          }
        }}
      />
    </ZIndexLayer>
  )
}
