'use client'

import { SearchIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'
import { navForCrm } from '@/features/super-admin/navigation/nav-config'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { useCurrentCrm } from '@/features/super-admin/crm/use-current-crm'

/**
 * How well a page matches what was typed, from 0 (hide it) to 1 (best). The page name matters most:
 * it starts with the text, then a word in it does, then it contains the text. Matching the section
 * name alone ranks lowest. cmdk's default fuzzy match is too loose for short names.
 */
export function pageSearchScore(value: string, search: string, keywords?: string[]): number {
  const query = search.trim().toLowerCase()
  if (!query) return 1
  const name = value.toLowerCase()
  if (name.startsWith(query)) return 1
  if (name.split(/\s+/).some((word) => word.startsWith(query))) return 0.9
  if (name.includes(query)) return 0.8
  if (keywords?.some((keyword) => keyword.toLowerCase().includes(query))) return 0.4
  return 0
}

/**
 * The header search. It opens a command palette (also on Ctrl+K or Cmd+K) that finds any Super Admin
 * page for the selected CRM. Searching people, deals and documents (PDF 7.3) comes with those modules.
 */
export function SuperAdminSearch() {
  const router = useRouter()
  const crm = useCurrentCrm()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search across platform"
        className="bg-muted/60 text-muted-foreground hover:bg-muted focus-visible:ring-ring/50 flex h-10 w-full max-w-2xl min-w-0 items-center gap-3 rounded-xl border px-3 text-left transition-colors outline-none focus-visible:ring-3"
      >
        <SearchIcon className="size-4 shrink-0" aria-hidden />
        <span className="truncate">Search across platform…</span>
        <Kbd className="ml-auto hidden sm:inline-flex">Ctrl K</Kbd>
      </button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search across platform"
        description="Find a page in the Super Admin workspace"
      >
        <Command filter={pageSearchScore}>
          <CommandInput placeholder="Search pages…" />
          <CommandList>
            <CommandEmpty>No pages found.</CommandEmpty>
            {navForCrm(crm).map((group) => (
              <CommandGroup key={group.id} heading={group.label}>
                {group.items.map((item) => (
                  <CommandItem
                    key={item.href}
                    value={item.label}
                    keywords={[group.label]}
                    onSelect={() => {
                      setOpen(false)
                      router.push(crmPath(crm, item.href))
                    }}
                  >
                    <item.icon />
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
