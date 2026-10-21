import { errorMessage } from '@/lib/api'

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div role="alert" className="border-danger/30 bg-danger/8 text-danger rounded-md border px-3 py-2">
      {errorMessage(error)}
    </div>
  )
}
