'use client'

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Pagination, PaginationContent, PaginationItem } from '@/components/ui/pagination'

/** The page numbers to show: the first, the last and the ones around the current page, with "…" for gaps. */
export function pageWindow(page: number, pageCount: number): Array<number | 'gap'> {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1])
  const numbers = [...wanted].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b)
  const out: Array<number | 'gap'> = []
  numbers.forEach((n, index) => {
    if (index > 0 && n - numbers[index - 1] > 1) out.push('gap')
    out.push(n)
  })
  return out
}

/** "Showing 1 to 8 of 35 users" with previous, next and page number buttons. Hidden when there is nothing to show. */
export function TablePagination({
  page,
  pageCount,
  total,
  from,
  to,
  noun,
  onPageChange,
}: {
  page: number
  pageCount: number
  total: number
  from: number
  to: number
  /** What the rows are, in the plural: "users", "teams". */
  noun: string
  onPageChange: (page: number) => void
}) {
  if (total === 0) return null
  return (
    <div
      className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"
      data-slot="table-pagination"
    >
      <p className="text-muted-foreground" aria-live="polite">
        Showing {from} to {to} of {total} {noun}
      </p>
      {pageCount > 1 && (
        <Pagination className="mx-0 w-auto justify-start sm:justify-end">
          <PaginationContent>
            <PaginationItem>
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeftIcon data-icon="inline-start" aria-hidden />
                <span className="hidden sm:inline">Previous</span>
              </Button>
            </PaginationItem>
            {pageWindow(page, pageCount).map((entry, index) =>
              entry === 'gap' ? (
                <PaginationItem key={`gap-${index}`} className="text-muted-foreground px-1" aria-hidden>
                  …
                </PaginationItem>
              ) : (
                <PaginationItem key={entry} className="hidden sm:block">
                  <Button
                    variant={entry === page ? 'default' : 'ghost'}
                    size="icon-sm"
                    onClick={() => onPageChange(entry)}
                    aria-label={`Page ${entry}`}
                    aria-current={entry === page ? 'page' : undefined}
                  >
                    {entry}
                  </Button>
                </PaginationItem>
              ),
            )}
            <PaginationItem>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pageCount}
                onClick={() => onPageChange(page + 1)}
                aria-label="Next page"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRightIcon data-icon="inline-end" aria-hidden />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  )
}
