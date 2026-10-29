'use client'

import { SearchIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ALL } from '@/components/admin/table-state'

export interface Option {
  value: string
  label: string
}

/** The search box and filters above a table, with a button that clears them. */
export function FilterBar({
  search,
  onSearchChange,
  searchLabel,
  searchPlaceholder,
  canReset,
  onReset,
  children,
}: {
  search: string
  onSearchChange: (value: string) => void
  /** The accessible name of the search box. */
  searchLabel: string
  searchPlaceholder: string
  canReset: boolean
  onReset: () => void
  /** The filter selects. */
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center" role="search" data-slot="filter-bar">
      <InputGroup className="lg:max-w-xs">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          aria-label={searchLabel}
          placeholder={searchPlaceholder}
        />
      </InputGroup>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {canReset && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            <XIcon data-icon="inline-start" aria-hidden />
            Reset filters
          </Button>
        )}
      </div>
    </div>
  )
}

/** A select for filtering a table, or for choosing one of a few options above it. */
export function FilterSelect({
  label,
  value,
  onValueChange,
  options,
  allLabel,
}: {
  /** The accessible name, for example "Account status". */
  label: string
  value: string
  onValueChange: (value: string) => void
  options: readonly Option[]
  /** The text of the option that turns the filter off. Leave out for a select that always has a value. */
  allLabel?: string
}) {
  const items = allLabel ? [{ value: ALL, label: allLabel }, ...options] : [...options]
  return (
    <Select value={value} onValueChange={(next) => onValueChange(next ?? ALL)} items={items}>
      <SelectTrigger aria-label={label} className="min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
