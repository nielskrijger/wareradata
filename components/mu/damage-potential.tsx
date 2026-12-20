'use client'

import type { PotentialUnit } from '@/lib/combat/mu-members'
import type { FightRules } from '@/lib/combat/potential'
import type { OptionalColumn } from '@/lib/mu-compare-config'
import type { Range } from '@/lib/query'

import { X } from 'lucide-react'
import { parseAsArrayOf, parseAsInteger, parseAsString, useQueryState, useQueryStates } from 'nuqs'
import { Suspense } from 'react'

import { CompactNumber } from '@/components/cells/compact-number'
import { COLOR } from '@/components/colors'
import { BarRow } from '@/components/detail/bar-row'
import { SidebarSection } from '@/components/detail/detail-sidebar'
import { SectionHeading } from '@/components/detail/section-heading'
import { InfoPopover } from '@/components/info-popover'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import {
  FORECAST_HOURS,
  HELP_EVERY_HOURS,
  LAST_STEP,
  muPotential,
  totalAfter,
  updateExclusions,
} from '@/lib/combat/potential'

import { ForecastSlider } from './forecast-slider'
import { MemberTable } from './member-table'
import { MuPicker } from './mu-picker'
import { PotentialChart } from './potential-chart'
import { ScenarioControls } from './scenario-controls'
import { useScenario } from './use-scenario'

interface Props {
  unit: PotentialUnit
  comparison?: PotentialUnit
  rules: FightRules
  start: number
}

interface TabProps extends Props {
  columns: OptionalColumn[]
  stockpileRange: Range | undefined
}

export type Forecast = ReturnType<typeof usePotential>['forecasts'][number]

function usePotential({ unit, comparison, rules, start }: Props) {
  const [scenario] = useScenario(rules)
  const [{ out }, setSelection] = useQueryStates({
    view: parseAsString,
    compare: parseAsString,
    out: parseAsArrayOf(parseAsString).withDefault([]),
  })

  const units = comparison ? [unit, comparison] : [unit]
  const forecasts = units.map((mu, index) => ({
    unit: mu,
    color: index === 0 ? COLOR.red : COLOR.blue,
    ...muPotential(mu.members, scenario, rules, start, FORECAST_HOURS, out),
  }))

  function setCounted(ids: string[], count: boolean) {
    const next = updateExclusions(out, ids, count)
    void setSelection({ out: next.length ? next : null })
  }

  function compareWith(id: string | null) {
    // Pin the tab for shared links even when it came from a saved preference.
    const kept = out.filter(memberId => unit.members.some(member => member.user.id === memberId))
    void setSelection({ view: 'potential', compare: id, out: kept.length ? kept : null }, { shallow: false })
  }

  return { scenario, forecasts, setCounted, compareWith }
}

export function DamagePotential(props: TabProps) {
  return (
    <Suspense>
      <DamagePotentialInner {...props} />
    </Suspense>
  )
}

function DamagePotentialInner(props: TabProps) {
  const { unit, comparison, columns, rules, start } = props
  const { forecasts, setCounted, compareWith, scenario } = usePotential(props)
  const [pin, setPin] = useQueryState('pin', parseAsInteger)
  const pinned = pin != null && pin >= 0 && pin <= LAST_STEP ? pin : null

  return (
    <div className="@container space-y-3">
      <ScenarioControls rules={rules} />
      <Panel id="forecast" className="@container scroll-mt-16 space-y-4">
        <SectionHeading
          title="Damage potential"
          aside={comparison
            ? (
                <Button variant="outline" size="sm" onClick={() => compareWith(null)}>
                  <X /> Remove comparison
                </Button>
              )
            : <MuPicker currentId={unit.id} onPick={compareWith} />}
        />
        <PotentialChart forecasts={forecasts} start={start} pinned={pinned} onPin={setPin} />
        <HowItWorks inactiveDays={unit.inactiveDays} />
      </Panel>
      <ForecastSlider forecasts={forecasts} pinned={pinned} onPin={setPin} />
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <SectionHeading title={comparison ? 'Both units' : unit.name} />
          <span className="text-muted-foreground flex items-center gap-2 text-xs">
            <span className="bg-orange h-1.5 w-4 rounded-full" />
            Now
            <span className="bg-green ml-2 h-1.5 w-4 rounded-full" />
            Additional potential
          </span>
        </div>
        <MemberTable
          forecasts={forecasts}
          start={start}
          pinned={pinned}
          pill={rules.pill}
          plan={scenario.pill}
          columns={columns}
          stockpileRange={props.stockpileRange}
          onCount={setCounted}
        />
      </section>
    </div>
  )
}

/**
 * The model in one line under the chart, with the details behind an info icon.
 */
function HowItWorks({ inactiveDays }: { inactiveDays: number }) {
  return (
    <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
      This estimate assumes each selected member uses all available health and hunger as soon as possible.
      <InfoPopover label="How it's worked out" contentClassName="w-96">
        <p className="mb-2 font-medium">How it's worked out</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          <dt className="text-muted-foreground">Members</dt>
          <dd>{`Selected members seen in the last ${inactiveDays} days`}</dd>
          <dt className="text-muted-foreground">Start</dt>
          <dd>Health and hunger at their last refresh plus the regen since, or all full</dd>
          <dt className="text-muted-foreground">Refills</dt>
          <dd>{`Regen as it comes in, a food per hunger point, MU help every ${HELP_EVERY_HOURS}h`}</dd>
          <dt className="text-muted-foreground">Per hit</dt>
          <dd>Average damage with gear, skills, ammo, bonus and pills, including misses and critical hits</dd>
          <dt className="text-muted-foreground">Health cost</dt>
          <dd>Lower with armor and dodge</dd>
        </dl>
      </InfoPopover>
    </div>
  )
}

const SIDEBAR_HORIZONS = [0, 1, 4, 8, 24]

/**
 * The headline numbers in the MU sidebar, so every tab shows them.
 */
export function DamagePotentialSection(props: Props) {
  return (
    <Suspense>
      <DamagePotentialSectionInner {...props} />
    </Suspense>
  )
}

function DamagePotentialSectionInner(props: Props) {
  const { scenario, forecasts } = usePotential(props)
  const { total } = forecasts[0]
  const final = total.at(-1) ?? 0

  return (
    <SidebarSection>
      <SectionHeading
        title="Damage potential"
        aside={(
          <span className="text-muted-foreground text-xs">
            {scenario.bonus ? `+${scenario.bonus}% bonus` : 'no bonus'}
          </span>
        )}
      />
      <dl className="space-y-1.5">
        {SIDEBAR_HORIZONS.map(hours => (
          <BarRow
            key={hours}
            label={hours ? `Next ${hours}h` : 'Now'}
            segments={[{ key: 'damage', value: totalAfter(total, hours), color: COLOR.red }]}
            total={final}
            value={<CompactNumber value={totalAfter(total, hours)} />}
          />
        ))}
      </dl>
    </SidebarSection>
  )
}
