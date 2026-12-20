import type { Metadata } from 'next'

import type { RankMapGroup } from '@/components/detail/rank-map/rank-map'
import type { MURow } from '@/lib/rows'

import { TrendingUp } from 'lucide-react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'

import { DetailLayout } from '@/components/detail/detail-sidebar'
import { MembersSection } from '@/components/detail/members-section'
import { countryPeers } from '@/components/detail/rank-map/peers'
import {
  GROUP_COLOR,
  pointsGroup,
  premiumGroup,
  rankRow,
  wealthPartRows,
} from '@/components/detail/rank-map/rank-row'
import { RefreshButton } from '@/components/detail/refresh-button'
import { DamagePotential, DamagePotentialSection } from '@/components/mu/damage-potential'
import { MUSidebar } from '@/components/mu/mu-sidebar'
import { getSnapshot } from '@/lib/cache/memory'
import { buildPotentialUnit } from '@/lib/combat/mu-members'
import { detailHref, idFromParam } from '@/lib/detail-href'
import { pageMetadata } from '@/lib/metadata'
import { optionalColumns } from '@/lib/mu-compare-config'
import { computeRanges } from '@/lib/query'
import { groupMembers } from '@/lib/rows'

import { requestMuRefresh } from './actions'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * Keep metadata and both forecasts on the same snapshot.
 */
const getMU = cache(async (id: string) => {
  const snapshot = await getSnapshot()
  const mu = snapshot.mus.find(candidate => candidate.id === id)

  return mu ? { mu, snapshot } : null
})

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const id = idFromParam((await params).id)
  const result = await getMU(id)
  if (!result) {
    return { title: 'MU not found' }
  }

  const { mu } = result
  const from = mu.countryName ? ` from ${mu.countryName}` : ''

  return pageMetadata({
    title: mu.name,
    description: `WarEra.io military unit${from} with ${mu.memberCount} members: points, damage, gear and member stats.`,
    path: detailHref('mu', id, mu.name),
    image: `/og/mus/${id}`,
  })
}

export default async function MUDetailPage({ params, searchParams }: PageProps) {
  await connection()
  const id = idFromParam((await params).id)
  const result = await getMU(id)
  if (!result) {
    notFound()
  }

  const { mu, snapshot } = result
  const { mus, users, fightRules } = snapshot
  const members = groupMembers(users, user => user.muId === id)
  const potential = { unit: buildPotentialUnit(mu, members.rows, snapshot), rules: fightRules, start: Date.now() }
  const { compare } = await searchParams
  const other = compare && compare !== id ? mus.find(candidate => candidate.id === compare) : undefined
  const comparison = other && buildPotentialUnit(other, users.filter(user => user.muId === other.id), snapshot)

  const roster = potential.unit.members.concat(comparison?.members ?? [])
  const { stockpile } = computeRanges(roster.map(({ user }) => ({ stockpile: user.stockpileWealth })))

  return (
    <DetailLayout
      sidebar={(
        <MUSidebar
          mu={mu}
          refresh={<RefreshButton id={mu.id} action={requestMuRefresh} lastRefreshedAt={mu.lastRefreshedAt} />}
        >
          <DamagePotentialSection {...potential} />
        </MUSidebar>
      )}
    >
      <MembersSection
        members={members}
        noun="member"
        name={mu.name}
        total={mus.length}
        unit="MUs"
        groups={rankGroups(mu)}
        peers={countryPeers(mu, mus, rankGroups)}
        baseFilter={`muId:${mu.id}`}
        omitColumns={['muName']}
        extraTab={{
          id: 'potential',
          label: 'Potential',
          icon: <TrendingUp />,
          content: (
            <DamagePotential
              {...potential}
              comparison={comparison}
              columns={optionalColumns()}
              stockpileRange={stockpile}
            />
          ),
        }}
      />
    </DetailLayout>
  )
}

/**
 * Every ranked stat, grouped by what it says about the MU.
 */
function rankGroups(mu: MURow): RankMapGroup[] {
  return [
    pointsGroup(mu, 'Per member'),
    {
      title: 'Combat',
      color: GROUP_COLOR.combat,
      rows: [
        rankRow('Damage', mu.damage, mu.damageRank, { compact: true, stat: 'damage' }),
        rankRow('Weekly damage', mu.weeklyDamage, mu.weeklyDamageRank, { compact: true, stat: 'weeklyDamage' }),
        rankRow('Avg gear', mu.avgGearScore, mu.avgGearScoreRank, { stat: 'gearScore' }),
        rankRow('Terrain', mu.terrain, mu.terrainRank, { stat: 'terrain' }),
        rankRow('Bounty', mu.bounty, mu.bountyRank, { compact: true, stat: 'bounty' }),
      ],
    },
    {
      title: 'Economy',
      color: GROUP_COLOR.economy,
      rows: [
        rankRow('MU wealth', mu.wealth, mu.wealthRank, { compact: true }),
        rankRow('Member wealth', mu.memberWealth, mu.memberWealthRank, { compact: true, stat: 'wealth' }),
        ...wealthPartRows(mu),
        rankRow('Invested', mu.investedMoney, mu.investedMoneyRank, { compact: true }),
      ],
    },
    {
      title: 'Society',
      color: GROUP_COLOR.society,
      rows: [
        rankRow('Members', mu.memberCount, mu.memberCountRank),
        rankRow('Avg level', mu.avgLevel, mu.avgLevelRank, { stat: 'level' }),
        rankRow('Reputation', mu.reputation, mu.reputationRank),
        rankRow('Headquarters', mu.headquartersLevel, mu.headquartersLevelRank),
        rankRow('Dormitories', mu.dormitoriesLevel, mu.dormitoriesLevelRank),
      ],
    },
    premiumGroup(mu),
  ]
}
