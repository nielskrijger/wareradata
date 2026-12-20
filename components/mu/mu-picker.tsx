'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'

import { Avatar } from '@/components/avatar'
import { Flag } from '@/components/flag'
import { useSearchHits } from '@/components/layout/use-search-hits'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SearchInput } from '@/components/ui/search-input'

interface Props {
  currentId: string
  onPick: (id: string) => void
}

export function MuPicker({ currentId, onPick }: Props) {
  const [query, setQuery] = useState('')
  const { hits, searchable } = useSearchHits(query)
  const mus = hits?.filter(hit => hit.kind === 'mu' && hit.id !== currentId)

  return (
    <Popover onOpenChange={open => !open && setQuery('')}>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <Plus /> Compare MU
      </PopoverTrigger>
      <PopoverContent align="end" className="max-w-[calc(100vw-2rem)] space-y-1">
        <SearchInput
          aria-label="Find an MU to compare"
          placeholder="Find an MU to compare…"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={event => setQuery(event.target.value)}
          onClear={() => setQuery('')}
        />
        {!searchable && <p className="text-muted-foreground p-1 text-xs">Type at least two letters.</p>}
        {mus?.length === 0 && <p className="text-muted-foreground p-1 text-xs">No other MUs found.</p>}
        {mus?.map(mu => (
          <button
            key={mu.id}
            type="button"
            onClick={() => onPick(mu.id)}
            className="hover:bg-accent flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left"
          >
            <Avatar src={mu.avatarUrl} name={mu.name} size={28} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{mu.name}</span>
              <span className="text-muted-foreground block truncate text-xs">{mu.detail}</span>
            </span>
            <Flag code={mu.countryCode} />
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
