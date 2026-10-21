'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Badge, Button, Spinner } from '@/components/atoms'
import { Card, PageHeader } from '@/components/molecules'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { decrement, increment, reset } from '@/redux/setup-test/counter-slice'
import { useGetSetupCheckQuery } from '@/redux/setup-test/setup-test-api'

/** Temporary page that verifies the Redux store, RTK Query and providers. Delete when real pages exist. */
export function SetupTestPage() {
  const count = useAppSelector((state) => state.counter.value)
  const dispatch = useAppDispatch()
  const [simulateError, setSimulateError] = useState(false)
  const { data, error, isLoading, isFetching, isSuccess, isError, refetch } = useGetSetupCheckQuery({
    simulateError,
  })

  const queryStatus = isError ? 'Error' : isSuccess ? 'Working' : 'Loading'
  const queryTone = isError ? 'danger' : isSuccess ? 'success' : 'warning'
  const errorText = error && 'status' in error ? `Request failed (${error.status})` : 'Request failed'

  return (
    <main className="mx-auto max-w-3xl p-6">
      <PageHeader
        title="CRM Frontend Setup Test"
        description="Checks that Redux Toolkit, RTK Query and the app providers are wired up."
        actions={
          <Link href="/leads" className="text-brand hover:underline">
            Go to Leads →
          </Link>
        }
      />

      <div className="flex flex-col gap-4">
        <Card title="Status">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li className="flex items-center gap-2">
              Providers <Badge tone="success">Working</Badge>
            </li>
            <li className="flex items-center gap-2">
              Redux store <Badge tone="success">Working</Badge>
            </li>
            <li className="flex items-center gap-2">
              RTK Query <Badge tone={queryTone}>{queryStatus}</Badge>
            </li>
          </ul>
        </Card>

        <Card title="Redux Toolkit counter">
          <div className="flex flex-wrap items-center gap-4">
            <output aria-label="Counter value" className="min-w-12 text-3xl font-semibold tabular-nums">
              {count}
            </output>
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => dispatch(increment())}>
                Increment
              </Button>
              <Button onClick={() => dispatch(decrement())}>Decrement</Button>
              <Button variant="ghost" onClick={() => dispatch(reset())}>
                Reset
              </Button>
            </div>
          </div>
        </Card>

        <Card
          title="RTK Query (mock endpoint)"
          actions={
            <>
              <Button size="sm" onClick={() => setSimulateError((v) => !v)}>
                {simulateError ? 'Use success response' : 'Simulate error'}
              </Button>
              <Button size="sm" onClick={() => void refetch()} loading={isFetching}>
                Refetch
              </Button>
            </>
          }
        >
          {isLoading ? (
            <div className="text-muted-foreground flex items-center gap-2" role="status">
              <Spinner className="size-4" /> Loading…
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="border-danger/30 bg-danger/8 text-danger rounded-md border px-3 py-2"
            >
              {errorText}
            </div>
          ) : (
            data && (
              <div className="flex flex-col gap-2">
                <ul className="flex flex-col gap-1">
                  {data.checks.map((check) => (
                    <li key={check.name} className="flex items-center gap-2">
                      <Badge tone={check.ok ? 'success' : 'danger'}>{check.ok ? 'OK' : 'Fail'}</Badge>
                      {check.name}
                    </li>
                  ))}
                </ul>
                <p className="text-muted-foreground text-xs">
                  Checked at {new Date(data.checkedAt).toLocaleTimeString()}
                </p>
              </div>
            )
          )}
        </Card>
      </div>
    </main>
  )
}
