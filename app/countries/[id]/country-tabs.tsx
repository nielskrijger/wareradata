'use client'

import type { ReactNode } from 'react'

import type { PagedResult } from '@/lib/query'
import type { BattleRow, MURow, PartyRow, UserRow } from '@/lib/rows'

import { Landmark, Shield, Swords, Users, Vote } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { BattlesTable } from '@/app/battles/battles-table'
import { activeBattleColumns } from '@/app/battles/columns'
import { MUsTable } from '@/app/mus/mus-table'
import { PartiesTable } from '@/app/parties/parties-table'
import { UsersTable } from '@/app/users/users-table'
import { useTableTabs } from '@/components/data-table/use-table-url-state'
import { RANKS_TAB } from '@/components/detail/rank-map/ranks-tab'
import { FitTab, FitTabs } from '@/components/fit-tabs'

/**
 * 'ranks' was 'overview'; an old ?tab=overview link isn't a known tab, so it
 * opens the default, which is Ranks.
 */
const TABS = ['ranks', 'government', 'citizens', 'mus', 'parties', 'battles'] as const

interface Props {
  code: string
  ranks: ReactNode

  /**
   * Null for a country without a captured government, which then has no tab.
   */
  government: ReactNode | null
  citizens: PagedResult<UserRow>
  mus: PagedResult<MURow>
  parties: PagedResult<PartyRow>
  battles: PagedResult<BattleRow>
}

/**
 * The country page's main tabs: the rank map, the government, and the scoped
 * tables, one at a time.
 */
export function CountryTabs({ code, ranks, government, citizens, mus, parties, battles }: Props) {
  const [tab, setTab] = useTableTabs(TABS)

  // Scroll to the tabs only when a non-default tab arrives via the URL (a deep
  // link or the header's ⚔ pill); a click on a tab here sets skipScrollRef so
  // the page doesn't jump.
  const tabsRef = useRef<HTMLDivElement>(null)
  const skipScrollRef = useRef(false)

  useEffect(() => {
    if (skipScrollRef.current) {
      skipScrollRef.current = false

      return
    }

    if (tab === 'ranks') {
      return
    }

    tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [tab])

  function selectTab(next: string) {
    skipScrollRef.current = true
    setTab(next)
  }

  const scope = `countryCode:${code}`

  return (
    <div ref={tabsRef} className="scroll-mt-20 space-y-4">
      <FitTabs value={tab} onChange={selectTab} ids={government ? [...TABS] : TABS.filter(t => t !== 'government')}>
        <FitTab value="ranks" {...RANKS_TAB} />
        {government && <FitTab value="government" label="Government" icon={<Landmark />} />}
        <FitTab value="citizens" label="Citizens" icon={<Users />} count={citizens.total} />
        <FitTab value="mus" label="MUs" icon={<Shield />} count={mus.total} />
        <FitTab value="parties" label="Parties" icon={<Vote />} count={parties.total} />
        <FitTab value="battles" label="Battles" icon={<Swords />} count={battles.total} />
      </FitTabs>

      {tab === 'ranks' && ranks}
      {tab === 'government' && government}
      {tab === 'citizens' && <UsersTable initial={citizens} baseFilter={scope} omitColumns={['countryCode']} />}
      {tab === 'mus' && <MUsTable initial={mus} baseFilter={scope} omitColumns={['countryName']} />}
      {tab === 'parties' && <PartiesTable initial={parties} baseFilter={scope} omitColumns={['countryName']} />}
      {tab === 'battles' && (
        <BattlesTable
          tableId="battles-active"
          initial={battles}
          columns={activeBattleColumns}
          baseFilter={`isActive:true AND (attackerCode:${code} OR defenderCode:${code})`}
          initialSort={{ id: 'totalDamage', desc: true }}
        />
      )}
    </div>
  )
}
