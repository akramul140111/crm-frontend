'use client';

import { Button } from '@/components/atoms';

export function LoadMore({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
}) {
  if (!hasNextPage) return null;
  return (
    <div className="flex justify-center pt-4">
      <Button onClick={() => fetchNextPage()} loading={isFetchingNextPage}>
        Load more
      </Button>
    </div>
  );
}
