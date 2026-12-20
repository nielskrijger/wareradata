import type { Forecast } from './damage-potential'
import type { Member, Roster, Sort } from './roster'
import type { FightRules, PillPlan } from '@/lib/combat/potential'
import type { OptionalColumn } from '@/lib/mu-compare-config'
import type { Range } from '@/lib/query'

import { ArrowDown, ArrowUp, Pin } from 'lucide-react'
import { useState } from 'react'

import { Avatar } from '@/components/avatar'
import { BuffIndicator } from '@/components/badges/buff-badge'
import { CombatModeBadge } from '@/components/badges/combat-mode-badge'
import { GearScorePill } from '@/components/badges/gear-score-pill'
import { CombatModeCell } from '@/components/cells/combat-mode-cell'
import { CombatModeShareCell } from '@/components/cells/combat-mode-share-cell'
import { COLOR } from '@/components/colors'
import { HeatCell } from '@/components/data-table/heat-cell'
import { STICKY_CELL, STICKY_HEAD } from '@/components/data-table/sticky-column'
import { TableFrame } from '@/components/data-table/table-frame'
import { EmptyDash } from '@/components/empty-dash'
import { InternalLink } from '@/components/links'
import { StackedBar } from '@/components/stacked-bar'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { UserHoverCard } from '@/components/user-hover-card'
import { detailHref } from '@/lib/detail-href'
import { formatCompact, formatDaysDuration, formatNumber, formatPercent, formatRelativeTime } from '@/lib/format'
import { cn, heatTextColor } from '@/lib/utils'

import { compareMembers, forecastTime, rosterAtStep } from './roster'

type Column = Sort['key']

const headers: Record<Column, [string, string, string]> = {
  member: ['Member', 'w-38 @4xl:w-48', 'Player name and unit color when comparing'],
  damage: ['Damage', 'w-30 @4xl:w-36', 'Damage and share of the selected MU total at this time'],
  health: ['Health now', 'w-20 @4xl:w-24', 'Health at the start of the forecast'],
  hunger: ['Hunger now', 'w-21 @4xl:w-24', 'Hunger at the start of the forecast'],
  gear: ['Gear', 'w-16 @4xl:w-17', 'Gear score out of 100 for the selected equipment'],
  buff: ['Buff', 'w-20 @4xl:w-22', 'Time left on the attack buff or debuff at the selected time'],
  skills: ['Skills', 'w-28 @4xl:w-29', 'War share of skill points. Red shows war and green shows economy.'],
  stockpile: ['Stockpile', 'w-20 @4xl:w-22', 'Items, cash, equipment and weapons relative to the roster median'],
  build: ['Build', 'w-22', 'Combat mode'],
  skillReset: ['Skill reset', 'w-26', 'Time until the next skill reset'],
}

interface Props {
  forecasts: Forecast[]
  start: number
  pinned: number | null
  pill: FightRules['pill']
  plan: PillPlan
  columns: OptionalColumn[]
  stockpileRange: Range | undefined
  onCount: (ids: string[], count: boolean) => void
}

export function MemberTable({ forecasts, start, pinned, pill, plan, columns, stockpileRange, onCount }: Props) {
  const [sort, setSort] = useState<Sort>({ key: 'damage', descending: true })
  const Arrow = sort.descending ? ArrowDown : ArrowUp
  const comparing = forecasts.length > 1
  const { step, label } = forecastTime(pinned)
  const groups = forecasts.map(forecast => rosterAtStep(forecast, step, start, plan, pill))
  const members = groups.flatMap(group => group.members).sort((a, b) => compareMembers(a, b, sort))
  const peak = Math.max(1, ...members.filter(m => m.counted).map(m => m.values.damage))
  const stats: Column[] = ['health', 'hunger', 'gear', 'buff', 'skills', ...columns, 'stockpile']
  const visible: Column[] = ['member', 'damage', ...stats]
  const name = comparing ? 'Members of both units' : `${forecasts[0].unit.name} members`

  function toggleAll(label: string, active: Member[]) {
    const count = active.filter(m => m.counted).length

    return (
      <Checkbox
        className="mr-2 inline-flex align-middle"
        aria-label={label}
        checked={count > 0 && count === active.length}
        indeterminate={count > 0 && count < active.length}
        disabled={!active.length}
        onCheckedChange={all => onCount(active.map(m => m.user.id), all)}
      />
    )
  }

  return (
    <TableFrame className="[overflow-anchor:none]">
      <Table aria-label={name} className="table-fixed text-[13px] tabular-nums">
        <TableHeader>
          <TableRow>
            {visible.map((key) => {
              const ordered = sort.key === key
              const [title, width, hint] = headers[key]

              return (
                <TableHead
                  key={key}
                  className={cn(
                    'text-muted-foreground px-1 text-center text-[11px] last:pr-2 @4xl:text-xs',
                    width,
                    key === 'member' && cn(STICKY_HEAD, 'pl-3 text-left'),
                    key === 'damage' && 'bg-muted/30 text-right',
                    key === 'stockpile' && 'text-right',
                  )}
                  aria-sort={ordered ? (sort.descending ? 'descending' : 'ascending') : 'none'}
                >
                  {key === 'member' && toggleAll('Count all active members', groups.flatMap(group => group.active))}
                  <button
                    type="button"
                    title={hint}
                    className={cn(
                      'hover:text-foreground inline-flex h-9 cursor-pointer items-center gap-0.5 align-middle',
                      ordered && 'text-foreground font-semibold',
                      key === 'damage' && pinned != null && 'text-fire',
                    )}
                    onClick={() => setSort({ key, descending: ordered ? !sort.descending : key !== 'member' })}
                  >
                    {key === 'damage' && <span className="sr-only">Damage at </span>}
                    {key === 'damage' && pinned != null && <Pin size={11} />}
                    {key === 'damage' ? label : title}
                    {ordered && <Arrow size={11} />}
                  </button>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody className="[&_td]:px-1 [&_td]:py-0.5 [&_td:first-child]:pl-3 [&_td:last-child]:pr-3">
          {groups.map(group => (
            <TableRow key={group.unit.id} className="bg-muted/40 text-center text-xs font-semibold">
              <TableCell className={cn(STICKY_CELL, 'text-left')}>
                <div className="flex min-h-9 items-center py-1">
                  {comparing && toggleAll(`Count all ${group.unit.name} members`, group.active)}
                  <div className={cn('min-w-0 leading-tight', !comparing && 'flex items-baseline gap-2')}>
                    {comparing
                      ? <div className="truncate" style={{ color: group.color }}>{group.unit.name}</div>
                      : 'Selected'}
                    <span className="text-muted-foreground text-[11px] font-normal">
                      {group.selected} / {group.active.length}{comparing && ' selected'}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="bg-muted/30 text-right text-[13px]">{formatCompact(group.damage)}</TableCell>
              {stats.map(key => (
                <TableCell key={key} className={cn('text-muted-foreground', key === 'stockpile' && 'text-right')}>
                  {summary(key, group, plan)}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {members.map(member => (
            <TableRow
              key={member.user.id}
              className={cn('h-8 text-center', !member.counted && '*:not-first:opacity-50')}
            >
              <TableCell className={cn(STICKY_CELL, 'text-left')}>
                <div className="flex items-center gap-1.5 pr-1">
                  {member.active
                    ? (
                        <Checkbox
                          aria-label={`Count ${member.user.username}`}
                          checked={member.counted}
                          onCheckedChange={count => onCount([member.user.id], count)}
                        />
                      )
                    : <InactiveCheckbox member={member} />}
                  <UserHoverCard userId={member.user.id}>
                    <InternalLink
                      href={detailHref('user', member.user.id, member.user.username)}
                      bold
                      className={cn('flex items-center gap-2', !member.counted && 'opacity-50')}
                    >
                      <span aria-hidden className="shrink-0" title={comparing ? member.unit.name : undefined}>
                        <Avatar
                          src={member.user.avatarUrl}
                          name={member.user.username}
                          size={20}
                          style={comparing ? { boxShadow: `0 0 0 2px ${member.color}` } : undefined}
                        />
                      </span>
                      <span className="truncate">{member.user.username}</span>
                      {comparing && <span className="sr-only"> ({member.unit.name})</span>}
                    </InternalLink>
                  </UserHoverCard>
                </div>
              </TableCell>
              <TableCell className={pinned == null ? 'bg-muted/30' : 'bg-fire/5'}>
                <DamageCell member={member} peak={peak} />
              </TableCell>
              {stats.map(key => (
                <TableCell key={key} className={cn(key === 'stockpile' && 'text-right')}>
                  {stat(key, member, stockpileRange)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableFrame>
  )
}

const sharePercent = new Intl.NumberFormat('en', {
  style: 'percent',
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
})

function DamageCell({ member, peak }: { member: Member, peak: number }) {
  const { values, share, now, gain, counted } = member

  return (
    <div
      className="space-y-1 px-1 text-right leading-tight"
      title={`${formatNumber(values.damage, 0)} damage · ${formatNumber(now, 0)} now + ${formatNumber(gain, 0)} gain`}
    >
      <div className="flex items-baseline justify-between gap-1">
        <span className="text-muted-foreground text-[11px]" title="Share of unit damage at this time">
          {share != null && sharePercent.format(share)}
        </span>
        <span className="font-semibold">{formatCompact(values.damage)}</span>
      </div>
      {counted && (
        <StackedBar
          className="h-1.5"
          total={peak}
          segments={[
            { key: 'now', value: now, color: COLOR.orange },
            { key: 'gain', value: gain, color: COLOR.green },
          ]}
        />
      )}
    </div>
  )
}

function Skills({ share, member }: { share: number | null, member?: Member }) {
  if (share == null) {
    return <EmptyDash />
  }

  return (
    <div className="mx-auto flex w-fit items-center gap-1.5 text-xs">
      {member
        ? (
            <CombatModeCell
              mode={member.user.combatMode}
              warPoints={member.user.warPoints}
              ecoPoints={member.user.ecoPoints}
              warPointsRank={null}
              ecoPointsRank={null}
              width={60}
            />
          )
        : <CombatModeShareCell avgWarShare={share} width={60} />}
      <span className="w-9 text-right">{formatPercent(share)}</span>
    </div>
  )
}

function summary(key: Column, group: Roster, plan: PillPlan) {
  switch (key) {
    case 'health':
    case 'hunger':
    case 'gear': {
      const mean = group[key]

      return mean == null ? <EmptyDash /> : (
        <span title="Average across selected members">{Math.round(mean)}{key !== 'gear' && '%'}</span>
      )
    }

    case 'skills': return <Skills share={group.skills} />
    case 'stockpile': return formatCompact(group.stockpile)
    case 'buff':
      return plan === 'none' ? <EmptyDash /> : (
        <span className="space-x-1.5" title="Selected members with a buff or debuff at this time">
          <span className="text-green-700 dark:text-green-400">↑{group.buffs}</span>
          <span className="text-red-700 dark:text-red-400">↓{group.debuffs}</span>
        </span>
      )
    default: return null
  }
}

function stat(key: Column, member: Member, range: Range | undefined) {
  const { values, effect, endsAt } = member
  switch (key) {
    case 'health':
    case 'hunger': return <span style={{ color: heatTextColor(values[key]) }}>{values[key]}%</span>
    case 'gear':
      return values.gear == null ? <EmptyDash /> : <GearScorePill score={values.gear} tier={member.presetTier} />
    case 'buff': return <BuffIndicator status={effect.status} remaining={effect.remaining} endsAt={endsAt} />
    case 'skills': return <Skills share={values.skills} member={member} />
    case 'stockpile': {
      const amount = formatNumber(values.stockpile, 0)
      const title = range ? `${amount} · Roster median ${formatNumber(range[2], 0)}` : amount

      return (
        <span title={title}>
          <HeatCell value={values.stockpile} range={range} mode="median">{formatCompact(values.stockpile)}</HeatCell>
        </span>
      )
    }

    case 'build': return <CombatModeBadge mode={values.build} />
    case 'skillReset':
      if (values.skillReset == null) {
        return <EmptyDash />
      }

      return values.skillReset ? formatDaysDuration(values.skillReset) : 'Ready'
    default: return null
  }
}

function InactiveCheckbox({ member }: { member: Member }) {
  const { user } = member

  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        <Checkbox aria-label={`${user.username} is inactive`} checked={false} disabled />
      </TooltipTrigger>
      <TooltipContent>
        {`Inactive (last seen ${formatRelativeTime(user.lastConnectionAt)}), so not counted`}
      </TooltipContent>
    </Tooltip>
  )
}
