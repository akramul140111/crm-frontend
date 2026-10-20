import { errorMessage } from '@/lib/api';

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-danger/8 px-3 py-2 text-danger">
      {errorMessage(error)}
    </div>
  );
}
