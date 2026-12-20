import type { Forecast } from './damage-potential'

import { ChartLine, PinOff } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { FORECAST_HOURS, LAST_STEP, STEP_HOURS } from '@/lib/combat/potential'
import { formatCompactFixed } from '@/lib/format'
import { cn } from '@/lib/utils'

import { forecastLabel } from './roster'

interface Props {
  forecasts: Forecast[]
  pinned: number | null
  onPin: (step: number | null) => void
}

const marks = [0, 6, 12, 18, FORECAST_HOURS]

export function ForecastSlider({ forecasts, pinned, onPin }: Props) {
  const step = pinned ?? LAST_STEP
  const label = forecastLabel(step * STEP_HOURS)

  return (
    <div id="rosters" className="bg-background scroll-mt-14 sticky top-[56px] z-30 py-1 max-sm:-mx-6 max-sm:px-6">
      <div
        className={cn(
          'bg-card flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 tabular-nums',
          '@2xl:flex-nowrap @2xl:gap-x-5 @2xl:px-4',
        )}
      >
        <a
          href="#forecast"
          title="Back to chart"
          className="hover:text-fire flex min-w-22 items-center gap-1.5 text-sm font-semibold"
        >
          <ChartLine size={16} className="text-fire" />
          {label}
        </a>
        <div className="order-last w-full @2xl:order-none @2xl:w-auto @2xl:flex-1">
          <input
            type="range"
            min={0}
            max={LAST_STEP}
            value={step}
            aria-label="Pin forecast time"
            aria-valuetext={label}
            title="Move the pin in 15-minute steps"
            onChange={event => onPin(event.target.valueAsNumber)}
            onKeyDown={event => event.key === 'Escape' && onPin(null)}
            className="accent-fire block h-6 w-full cursor-pointer"
          />
          <div className="text-muted-foreground flex justify-between text-[10px]">
            {marks.map(hours => (
              <button
                key={hours}
                type="button"
                className="hover:text-fire cursor-pointer"
                aria-label={`Pin ${forecastLabel(hours)}`}
                onClick={() => onPin(hours / STEP_HOURS)}
              >
                {forecastLabel(hours)}
              </button>
            ))}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs font-semibold @md:gap-4 @md:text-sm">
          {forecasts.map(({ unit, color, total }) => (
            <span key={unit.id} className="inline-flex items-center gap-1.5" title={unit.name}>
              <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
              <span className="text-muted-foreground hidden text-xs font-normal @4xl:inline">
                {forecasts.length === 1 ? 'MU damage' : unit.name.split(' ').map(word => word[0]).join('')}
              </span>
              {formatCompactFixed(total[step] ?? 0)}
            </span>
          ))}
        </div>
        <Button
          disabled={pinned === null}
          aria-label="Clear pinned time"
          title="Clear pinned time"
          size="icon-sm"
          variant="ghost"
          onClick={() => onPin(null)}
        >
          <PinOff />
        </Button>
      </div>
    </div>
  )
}
