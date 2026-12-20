'use client'

import type { ReactNode } from 'react'
import type { FightRules, PillPlan } from '@/lib/combat/potential'

import { humanizeCode } from '@/components/factories/format'
import { InfoPopover } from '@/components/info-popover'
import { Panel } from '@/components/panel'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MAX_BONUS } from '@/lib/combat/potential'
import { rarityColor, rarityLabel } from '@/lib/gear/rarity'
import { useScenario } from './use-scenario'

const PILL_LABEL: Record<PillPlan, string> = { 'max': 'Pill when ready', 'as-is': 'No new pills', 'none': 'No pills' }

export function ScenarioControls({ rules }: { rules: FightRules }) {
  const [scenario, setScenario] = useScenario(rules)
  const preset = rules.equipment[scenario.equipment]
  const equipment = {
    equipped: 'As equipped',
    ...Object.fromEntries(Object.entries(rules.equipment).map(([code, { tier }]) => [
      code,
      <span key={code} className="inline-flex items-center gap-2 font-medium">
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: rarityColor(tier) }} />
        {rarityLabel(tier)}
      </span>,
    ])),
  }

  const foods = Object.fromEntries(Object.entries(rules.foods).map(([code, share]) => (
    [code, `${humanizeCode(code)} (${Math.round(share * 100)}%)`]
  )))

  const ammo = {
    equipped: 'As equipped',
    ...Object.fromEntries(Object.entries(rules.ammo).map(([code, bonus]) => (
      [code, `${humanizeCode(code)} (+${bonus}%)`]
    ))),
  }

  return (
    <Panel
      padding="sm"
      id="scenario"
      className="grid scroll-mt-16 grid-cols-2 items-end gap-2.5 @xl:grid-cols-3 @4xl:grid-cols-[.8fr_1.25fr_1fr_1.25fr_1.1fr_1fr]"
    >
      <label className="flex flex-col gap-1 text-xs">
        <span className="text-muted-foreground">Battle bonus %</span>
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_BONUS}
          value={scenario.bonus || ''}
          placeholder="0"
          onChange={event => setScenario({ bonus: Math.min(MAX_BONUS, Math.max(0, Number(event.target.value))) })}
          className="w-full tabular-nums"
        />
      </label>
      <Choice label="Food" value={scenario.food} options={foods} onChange={food => setScenario({ food })} />
      <Choice
        label="Equipment"
        value={scenario.equipment}
        options={equipment}
        onChange={rarity => setScenario({ equipment: rarity })}
        help={(
          <>
            <p>“As equipped” uses each member’s own gear.</p>
            <p className="mt-2">
              Pick a color to simulate a weapon and five armor pieces of that rarity for everyone.
              Each stat uses the midpoint of its roll range. Choose ammo separately.
            </p>
            {preset && (
              <div className="mt-3 border-t pt-2 tabular-nums">
                <strong style={{ color: rarityColor(preset.tier) }}>{rarityLabel(preset.tier)} set</strong>
                <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
                  <dt>Attack</dt><dd>+{preset.attack}</dd>
                  <dt>Precision</dt><dd>+{preset.precision}%</dd>
                  <dt>Critical chance</dt><dd>+{preset.critChance}%</dd>
                  <dt>Critical damage</dt><dd>+{preset.critDamage}%</dd>
                  <dt>Armor</dt><dd>+{preset.armor}</dd>
                  <dt>Dodge</dt><dd>+{preset.dodge}</dd>
                </dl>
              </div>
            )}
          </>
        )}
      />
      <Choice label="Ammo" value={scenario.ammo} options={ammo} onChange={ammo => setScenario({ ammo })} />
      <Choice label="Pills" value={scenario.pill} options={PILL_LABEL} onChange={pill => setScenario({ pill })} />
      <Choice
        label="Health & hunger"
        value={scenario.full ? 'full' : 'current'}
        options={{ current: 'Current', full: 'All full' }}
        onChange={bars => setScenario({ full: bars === 'full' })}
      />
    </Panel>
  )
}

function Choice<T extends string>({ label, value, options, onChange, help }: {
  label: string
  value: T
  options: Record<T, ReactNode>
  onChange: (value: T) => void
  help?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 text-xs">
      <div className="text-muted-foreground flex items-center gap-1.5">
        {label}
        {help && <InfoPopover label={`About ${label.toLowerCase()}`}>{help}</InfoPopover>}
      </div>
      <Select value={value} onValueChange={picked => picked && onChange(picked)}>
        <SelectTrigger aria-label={label} className="w-full min-w-0 max-sm:text-xs">
          <SelectValue className="min-w-0">
            {(picked: T) => <span className="truncate">{options[picked]}</span>}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="min-w-44">
          {(Object.keys(options) as T[]).map(option => (
            <SelectItem key={option} value={option}>{options[option]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
