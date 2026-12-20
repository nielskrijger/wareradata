import type { Forecast } from './damage-potential'
import type { Selection } from './forecast-cursor'

import { useId, useState } from 'react'
import {
  Area,
  AreaChart,
  Tooltip as RechartsTooltip,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'

import { ChartTooltip } from '@/components/chart/chart-tooltip'
import { CHART_AXIS, CHART_GRID } from '@/components/chart/styles'
import { FORECAST_HOURS, leadChanges, STEP_HOURS, totalAfter } from '@/lib/combat/potential'
import { formatCompact, formatCompactFixed, formatDuration, HOUR_MS, MINUTE_MS } from '@/lib/format'

import { ComparisonLegend } from './comparison-legend'
import { ForecastCursor } from './forecast-cursor'

function utcTime(ms: number): string {
  return new Date(Math.round(ms / MINUTE_MS) * MINUTE_MS).toISOString().slice(11, 16)
}

function elapsed(hours: number): string {
  if (!hours) {
    return 'Now'
  }

  return Number.isInteger(hours) ? `+${hours}h` : `+${formatDuration(hours * HOUR_MS)}`
}

const CURVE_MARKS = [0, 4, 8, 12, 24]

interface Props {
  forecasts: Forecast[]
  start: number
}

interface Point {
  hours: number
  totals: number[]
}

function ShadedGap({ forecasts, start, points }: Props & { points: Point[] }) {
  const gradientId = useId()
  const [first, second] = forecasts
  const changes = leadChanges(first.total, second.total)
  const opening = points.find(({ totals }) => totals[0] !== totals[1])
  const openingColor = opening && opening.totals[1] > opening.totals[0] ? second.color : first.color

  return (
    <>
      <defs>
        <linearGradient id={gradientId}>
          <stop offset={0} stopColor={openingColor} />
          {changes.flatMap(({ hours, leader }) => {
            const offset = hours / FORECAST_HOURS

            return [
              <stop key={`${hours}-before`} offset={offset} stopColor={forecasts[1 - leader].color} />,
              <stop key={`${hours}-after`} offset={offset} stopColor={forecasts[leader].color} />,
            ]
          })}
        </linearGradient>
      </defs>
      <Area
        type="linear"
        dataKey="totals"
        stroke="none"
        fill={`url(#${gradientId})`}
        fillOpacity={0.48}
        isAnimationActive={false}
        activeDot={false}
      />
      {changes.map(({ hours, damage }, index) => (
        <ReferenceDot
          key={hours}
          x={hours}
          y={damage}
          r={5}
          stroke="var(--foreground)"
          fill="var(--card)"
          strokeWidth={2}
          label={index === 0 && {
            value: `≈ ${utcTime(start + hours * HOUR_MS)}`,
            position: 'top',
            offset: 12,
            fill: 'var(--foreground)',
            fontSize: 12,
            fontWeight: 500,
            style: { paintOrder: 'stroke', stroke: 'var(--card)', strokeWidth: 4 },
          }}
        />
      ))}
    </>
  )
}

export function PotentialChart({ forecasts, start }: Props) {
  const [selection, setSelection] = useState<Selection | null>(null)
  const [first] = forecasts
  const comparing = forecasts.length > 1
  const points = Array.from({ length: FORECAST_HOURS / STEP_HOURS + 1 }, (_, step) => ({
    hours: step * STEP_HOURS,
    totals: forecasts.map(({ total }) => total[step] ?? 0),
  }))

  const max = Math.max(1, ...forecasts.map(({ total }) => total.at(-1) ?? 0))
  const { hours, totals } = points[selection?.step ?? 0]
  const time = `${utcTime(start + hours * HOUR_MS)} UTC`
  const values = forecasts.map(({ unit }, index) => `${unit.name} ${formatCompactFixed(totals[index])}`)

  return (
    <>
      {comparing && (
        <ComparisonLegend
          forecasts={forecasts}
          totals={totals}
          elapsed={elapsed(hours)}
          time={time}
          onUnpin={selection?.pinned ? () => setSelection(null) : undefined}
        />
      )}
      <ResponsiveContainer width="100%" height={comparing ? 240 : 220}>
        <AreaChart
          data={points}
          accessibilityLayer={!comparing}
          margin={{ top: comparing ? 12 : 28, right: 24, bottom: 0, left: comparing ? 0 : 24 }}
        >
          {CURVE_MARKS.slice(1).map(hours => <ReferenceLine key={hours} x={hours} {...CHART_GRID} />)}
          <XAxis
            {...CHART_AXIS}
            dataKey="hours"
            type="number"
            domain={[0, FORECAST_HOURS]}
            ticks={CURVE_MARKS}
            tickFormatter={(hours: number) => (hours ? `${hours}h` : 'Now')}
          />
          <YAxis {...CHART_AXIS} hide={!comparing} domain={[0, max]} width={48} tickFormatter={formatCompact} />
          {comparing && <ShadedGap forecasts={forecasts} start={start} points={points} />}
          {comparing && (
            <ForecastCursor
              selection={selection}
              onSelect={setSelection}
              valueText={`${elapsed(hours)}, ${time}, ${values.join(', ')}`}
            />
          )}
          {!comparing && (
            <RechartsTooltip
              cursor={{ stroke: 'var(--muted-foreground)' }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as Point | undefined
                if (!active || !point) {
                  return null
                }

                const local = new Date(start + point.hours * HOUR_MS)
                  .toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

                return (
                  <ChartTooltip>
                    <div className="text-neutral-400">{`${local} · ${elapsed(point.hours)}`}</div>
                    <span className="text-sm font-medium">{formatCompactFixed(point.totals[0])}</span>
                  </ChartTooltip>
                )
              }}
            />
          )}
          {forecasts.map(({ unit, color }, index) => (
            <Area
              key={unit.id}
              dataKey={`totals[${index}]`}
              name={unit.name}
              type={comparing ? 'linear' : 'monotone'}
              stroke={color}
              strokeWidth={2}
              strokeDasharray={index ? '6 3' : undefined}
              fill={color}
              fillOpacity={comparing ? 0 : 0.12}
              isAnimationActive={false}
              activeDot={comparing ? false : { r: 4, strokeWidth: 0 }}
            />
          ))}
          {!comparing && CURVE_MARKS.map(hours => (
            <ReferenceDot
              key={hours}
              x={hours}
              y={totalAfter(first.total, hours)}
              r={4}
              fill={first.color}
              stroke="var(--card)"
              strokeWidth={2}
              label={{
                ...CHART_AXIS.tick,
                value: formatCompactFixed(totalAfter(first.total, hours)),
                position: 'top',
                offset: 10,
                fill: 'var(--foreground)',
                fontSize: 12,
                fontWeight: 500,
              }}
            />
          ))}
          {selection && (
            <>
              <ReferenceLine x={hours} stroke="var(--muted-foreground)" />
              {forecasts.map(({ unit, color }, index) => (
                <ReferenceDot key={unit.id} x={hours} y={totals[index]} r={4} fill={color} stroke="var(--card)" />
              ))}
            </>
          )}
        </AreaChart>
      </ResponsiveContainer>
    </>
  )
}
