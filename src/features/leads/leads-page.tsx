'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { RequirePermission } from '@/components';
import { LeadForm } from './lead-form';
import { SaveViewModal } from './save-view-modal';
import { StatusBadge } from '@/components/molecules';
import { Badge, Button, Input, Select } from '@/components/atoms';
import { Card, Empty, ErrorBox, LoadMore, Loading, Modal, PageHeader, Table } from '@/components/molecules';
import { cx } from '@/lib/cx';
import { endpoints } from '@/lib/endpoints';
import { fmtDate, fullName, humanize } from '@/lib/format';
import { usePagedList, usePermissions, useUserDirectory } from '@/lib/hooks';
import { LEAD_STATUSES, VERTICALS, type LeadFilters, type LeadStatus, type Vertical } from '@/types';

export function LeadsPage() {
  return (
    <RequirePermission anyOf={['leads:read']}>
      <Leads />
    </RequirePermission>
  );
}

function Leads() {
  const router = useRouter();
  const qc = useQueryClient();
  const { can } = usePermissions();
  const { users, name } = useUserDirectory();
  const [filters, setFilters] = useState<LeadFilters>({});
  const [viewId, setViewId] = useState('');
  const [creating, setCreating] = useState(false);
  const [savingView, setSavingView] = useState(false);

  const views = useQuery({ queryKey: ['views'], queryFn: endpoints.views.list });
  const tags = useQuery({ queryKey: ['tags'], queryFn: endpoints.tags.list });

  // A saved view is applied by the server; ad-hoc filters are ignored while one is selected.
  const query = viewId
    ? { viewId }
    : { ...filters, status: filters.status?.length ? filters.status : undefined };
  const list = usePagedList(['leads'], endpoints.leads.list, query);

  const set = (patch: Partial<LeadFilters>) => {
    setViewId('');
    setFilters((f) => ({ ...f, ...patch }));
  };

  const toggleStatus = (s: LeadStatus) => {
    const current = filters.status ?? [];
    set({ status: current.includes(s) ? current.filter((x) => x !== s) : [...current, s] });
  };

  const deleteView = useMutation({
    mutationFn: endpoints.views.remove,
    onSuccess: () => {
      setViewId('');
      void qc.invalidateQueries({ queryKey: ['views'] });
    },
  });

  function onSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set({ q: String(new FormData(e.currentTarget).get('q') ?? '') || undefined });
  }

  return (
    <>
      <PageHeader
        title="Leads"
        description="Capture, de-duplicate and work your pipeline."
        actions={
          can('leads:create') && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + New lead
            </Button>
          )
        }
      />

      <Card className="mb-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <form onSubmit={onSearch} className="flex min-w-60 flex-1 gap-2">
              <Input name="q" placeholder="Search name, email or phone" defaultValue={filters.q ?? ''} />
              <Button type="submit">Search</Button>
            </form>
            <Select
              className="w-auto"
              value={viewId}
              onChange={(e) => setViewId(e.target.value)}
              aria-label="Saved view"
            >
              <option value="">All leads</option>
              {views.data?.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.shared ? ' (shared)' : ''}
                </option>
              ))}
            </Select>
            {viewId ? (
              <Button
                variant="ghost"
                onClick={() => deleteView.mutate(viewId)}
                loading={deleteView.isPending}
              >
                Delete view
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setSavingView(true)}>
                Save view
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {LEAD_STATUSES.map((s) => {
              const on = filters.status?.includes(s) && !viewId;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleStatus(s)}
                  className={cx(
                    'rounded-full border px-2.5 py-0.5 text-xs',
                    on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-muted hover:text-text',
                  )}
                >
                  {humanize(s)}
                </button>
              );
            })}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              value={viewId ? '' : (filters.vertical ?? '')}
              onChange={(e) => set({ vertical: (e.target.value || undefined) as Vertical | undefined })}
              aria-label="Vertical"
            >
              <option value="">Any vertical</option>
              {VERTICALS.map((v) => (
                <option key={v} value={v}>
                  {humanize(v)}
                </option>
              ))}
            </Select>
            <Select
              value={viewId ? '' : (filters.ownerId ?? '')}
              onChange={(e) => set({ ownerId: e.target.value || undefined })}
              aria-label="Owner"
            >
              <option value="">Any owner</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {fullName(u)}
                </option>
              ))}
            </Select>
            <Select
              value={viewId ? '' : (filters.tag ?? '')}
              onChange={(e) => set({ tag: e.target.value || undefined })}
              aria-label="Tag"
            >
              <option value="">Any tag</option>
              {tags.data?.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Input
              placeholder="Source"
              value={viewId ? '' : (filters.source ?? '')}
              onChange={(e) => set({ source: e.target.value || undefined })}
            />
            <label className="flex items-center gap-2 text-muted">
              <input
                type="checkbox"
                checked={!viewId && Boolean(filters.duplicates)}
                onChange={(e) => set({ duplicates: e.target.checked || undefined })}
              />
              Possible duplicates only
            </label>
          </div>
        </div>
      </Card>

      <Card>
        <ErrorBox error={list.error} />
        {list.isPending ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <Empty>No leads match these filters.</Empty>
        ) : (
          <Table head={['Name', 'Contact', 'Status', 'Vertical', 'Owner', 'Source', 'Tags', 'Created']}>
            {list.items.map((l) => (
              <tr
                key={l.id}
                className="cursor-pointer hover:bg-surface-2"
                onClick={() => router.push(`/leads/${l.id}`)}
              >
                <td>
                  <Link
                    href={`/leads/${l.id}`}
                    className="font-medium hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {fullName(l)}
                  </Link>
                  {l.duplicateOfId && (
                    <span className="ml-2">
                      <Badge tone="warning">Duplicate?</Badge>
                    </span>
                  )}
                </td>
                <td className="text-muted">
                  <div>{l.email ?? '—'}</div>
                  <div className="text-xs">{l.phone}</div>
                </td>
                <td>
                  <StatusBadge value={l.status} />
                </td>
                <td>{humanize(l.vertical)}</td>
                <td>{name(l.ownerId)}</td>
                <td className="text-muted">{l.source}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {l.tags.map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                </td>
                <td className="whitespace-nowrap text-muted">{fmtDate(l.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
        <LoadMore {...list} />
      </Card>

      <Modal open={creating} onClose={() => setCreating(false)} title="New lead" wide>
        <LeadForm
          submitLabel="Create lead"
          onSubmit={async (payload) => {
            const lead = await endpoints.leads.create(payload);
            void qc.invalidateQueries({ queryKey: ['leads'] });
            void qc.invalidateQueries({ queryKey: ['tags'] });
            setCreating(false);
            router.push(`/leads/${lead.id}`);
          }}
        />
      </Modal>

      <SaveViewModal
        open={savingView}
        filters={filters}
        onClose={() => setSavingView(false)}
        onSaved={(view) => {
          void qc.invalidateQueries({ queryKey: ['views'] });
          setViewId(view.id);
          setSavingView(false);
        }}
      />
    </>
  );
}
