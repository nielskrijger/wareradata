import type { Forecast } from './damage-potential'

import { PinOff } from 'lucide-react'

import { Flag } from '@/components/flag'
import { InternalLink } from '@/components/links'
import { Button } from '@/components/ui/button'
import { detailHref } from '@/lib/detail-href'
import { formatCompact, formatCompactFixed } from '@/lib/format'
import { cn } from '@/lib/utils'

const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 })

interface Props {
  forecasts: Forecast[]
  totals: number[]
  elapsed: string
  time: string
  onUnpin?: () => void
}

export function ComparisonLegend({ forecasts, totals, elapsed, time, onUnpin }: Props) {
  const [first, second] = totals
  const leader = first === second ? null : forecasts[first > second ? 0 : 1]
  const gap = Math.abs(first - second)
  const trailing = Math.min(first, second)

  return (
    <div
      className={cn(
        'grid grid-cols-[1fr_auto] items-center gap-3 text-xs tabular-nums',
        '@xs:grid-cols-2 @xl:grid-cols-[1fr_1fr_1fr_auto] @2xl:text-sm',
      )}
    >
      {forecasts.map(({ unit, color }, index) => (
        <div
          key={unit.id}
          className="col-span-2 flex min-w-0 items-center justify-between gap-1 @xs:col-span-1 @xs:flex-col @xs:items-stretch"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <Flag code={unit.countryCode} />
            <InternalLink
              href={detailHref('mu', unit.id, unit.name)}
              className="text-foreground truncate"
              title={unit.name}
              bold
            >
              {unit.name}
            </InternalLink>
          </div>
          <span className="text-xl leading-6 font-semibold">{formatCompactFixed(totals[index])}</span>
        </div>
      ))}
      <div className="flex min-w-0 flex-col gap-1 @xl:border-l @xl:pl-4">
        <div className="flex gap-1">
          {leader ? <><span className="truncate">{leader.unit.name}</span> leads</> : 'Damage lead'}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-xl leading-6 font-semibold" style={{ color: leader?.color }}>
            {leader ? `+${formatCompact(gap)}` : 'Tied'}
          </span>
          {leader && trailing > 0 && (
            <span className="text-muted-foreground text-xs">{`+${percentage.format(gap / trailing)}`}</span>
          )}
        </div>
      </div>
      <div className="flex w-27 items-center justify-end gap-1 justify-self-end text-right">
        {onUnpin && (
          <Button
            variant="ghost"
            size="icon"
            className="size-10"
            aria-label="Unpin forecast time"
            title="Unpin forecast time"
            onClick={onUnpin}
          >
            <PinOff />
          </Button>
        )}
        <div>
          <div className="font-medium">{elapsed}</div>
          <div className="text-muted-foreground text-xs whitespace-nowrap">{time}</div>
        </div>
      </div>
    </div>
  )
}
