import type { MouseEvent } from 'react'

import { DefaultZIndexes, usePlotArea, ZIndexLayer } from 'recharts'

import { FORECAST_HOURS, STEP_HOURS } from '@/lib/combat/potential'

export interface Selection {
  step: number
  pinned: boolean
}

interface Props {
  selection: Selection | null
  onSelect: (selection: Selection | null) => void
  valueText: string
}

const LAST_STEP = FORECAST_HOURS / STEP_HOURS

export function ForecastCursor({ selection, onSelect, valueText }: Props) {
  const plot = usePlotArea()
  const step = selection?.step ?? 0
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
          if (selection?.pinned || event.pointerType !== 'mouse') {
            return
          }

          const next = nearest(event)
          if (next !== selection?.step) {
            onSelect({ step: next, pinned: false })
          }
        }}
        onPointerLeave={() => {
          if (!selection?.pinned) {
            onSelect(null)
          }
        }}
        onClick={(event) => {
          const next = nearest(event)
          onSelect(selection?.pinned && next === step ? null : { step: next, pinned: true })
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onSelect(null)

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
            onSelect({ step: Math.max(0, Math.min(next, LAST_STEP)), pinned: true })
          }
        }}
      />
    </ZIndexLayer>
  )
}
