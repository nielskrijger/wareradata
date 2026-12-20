import type { Forecast } from './damage-potential'
import type { MemberUser } from '@/lib/combat/mu-members'
import type { OptionalColumn } from '@/lib/mu-compare-config'

import { BuffBadge } from '@/components/badges/buff-badge'
import { CombatModeBadge } from '@/components/badges/combat-mode-badge'
import { CompactNumber } from '@/components/cells/compact-number'
import { PercentBar } from '@/components/cells/percent-bar'
import { UserNameCell } from '@/components/cells/user-name-cell'
import { TableFrame } from '@/components/data-table/table-frame'
import { EmptyDash } from '@/components/empty-dash'
import { RelativeTime } from '@/components/relative-time'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { HORIZONS, totalAfter } from '@/lib/combat/potential'
import { formatDaysDuration, formatRelativeTime, percentOf } from '@/lib/format'
import { cn } from '@/lib/utils'

function DamageCells({ running }: { running: number[] }) {
  return HORIZONS.map(hours => (
    <TableCell key={hours} className="text-right tabular-nums">
      <CompactNumber value={totalAfter(running, hours)} />
    </TableCell>
  ))
}

interface MemberTableProps {
  forecast: Forecast
  start: number
  columns: OptionalColumn[]
  onCount: (ids: string[], count: boolean) => void
}

export function MemberTable({ forecast, start, columns, onCount }: MemberTableProps) {
  const { unit, rows, countedMembers, total } = forecast
  const active = rows.filter(row => row.active)
  const sorted = rows.toSorted((left, right) => (
    Number(right.active) - Number(left.active) || (right.running.at(-1) ?? 0) - (left.running.at(-1) ?? 0)
  ))

  return (
    <TableFrame>
      <Table
        aria-label={`${unit.name} members`}
        className="table-fixed"
        style={{ minWidth: 1020 + columns.length * 96 }}
      >
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <Checkbox
                aria-label={`Count all ${unit.name} members`}
                disabled={!active.length}
                checked={active.length > 0 && countedMembers === active.length}
                indeterminate={countedMembers > 0 && countedMembers < active.length}
                onCheckedChange={all => onCount(active.map(row => row.user.id), all)}
              />
            </TableHead>
            <TableHead className="w-40">Member</TableHead>
            <TableHead className="w-24">Last seen</TableHead>
            <TableHead className="w-24">Pill</TableHead>
            <TableHead className="w-24">Health</TableHead>
            <TableHead className="w-24">Hunger</TableHead>
            {columns.includes('build') && <TableHead className="w-24">Build</TableHead>}
            {columns.includes('skillReset') && <TableHead className="w-24">Skill reset</TableHead>}
            {HORIZONS.map(hours => (
              <TableHead key={hours} className="text-right">{hours ? `+${hours}h` : 'Now'}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow className="bg-muted/40 font-medium">
            <TableCell colSpan={6 + columns.length}>
              {countedMembers === active.length
                ? `All ${active.length} active members`
                : `${countedMembers} of ${active.length} active members`}
            </TableCell>
            <DamageCells running={total} />
          </TableRow>
          {sorted.map(({ user, fighter, bars, running, active, counted, skillResetReadyAt }) => (
            <TableRow key={user.id} className={cn(!counted && '*:not-first:opacity-50')}>
              <TableCell>
                {active
                  ? (
                      <Checkbox
                        aria-label={`Count ${user.username}`}
                        checked={counted}
                        onCheckedChange={count => onCount([user.id], count)}
                      />
                    )
                  : <InactiveCheckbox user={user} />}
              </TableCell>
              <TableCell>
                <UserNameCell
                  userId={user.id}
                  name={user.username}
                  avatarUrl={user.avatarUrl}
                  colorScheme={user.colorScheme}
                  countryCode={user.countryCode}
                />
              </TableCell>
              <TableCell><RelativeTime iso={user.lastConnectionAt} /></TableCell>
              <TableCell><BuffBadge status={user.buffStatus} endsAt={user.buffEndsAt} /></TableCell>
              <TableCell title={`${Math.round(bars.health)} / ${fighter.healthMax}`}>
                <PercentBar value={percentOf(bars.health, fighter.healthMax)} width={36} />
              </TableCell>
              <TableCell title={`${Math.floor(bars.hunger)} / ${fighter.hungerMax}`}>
                <PercentBar value={percentOf(bars.hunger, fighter.hungerMax)} width={36} />
              </TableCell>
              {columns.includes('build') && <TableCell><CombatModeBadge mode={user.combatMode} /></TableCell>}
              {columns.includes('skillReset') && (
                <TableCell className="tabular-nums">
                  {skillResetReadyAt == null
                    ? <EmptyDash />
                    : skillResetReadyAt <= start ? 'Ready' : formatDaysDuration(skillResetReadyAt - start)}
                </TableCell>
              )}
              <DamageCells running={running} />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableFrame>
  )
}

/**
 * A member the game counts as inactive: a box that can't be ticked, with why.
 */
function InactiveCheckbox({ user }: { user: MemberUser }) {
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
