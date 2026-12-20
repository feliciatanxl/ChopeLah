import { useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'motion/react';
import { CircleExclamationPoint } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api } from '@/services';
import { formatRange } from '@/lib/dates';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormField, Textarea, Select, Input, Checkbox } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/Misc';
import { Mascot } from '@/components/brand/Mascot';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { BorrowTicket } from '@/features/borrowing/BorrowTicket';
import { SuccessBurst } from '@/features/borrowing/SuccessBurst';
import { detailsSchema, PROJECT_TYPES } from './BorrowPage';
import { useKitRows } from '@/pages/public/KitDetailPage';

export default function BorrowKitPage() {
  const { kitId } = useParams();
  const [sp] = useSearchParams();
  const db = useDb();
  const kit = db.kits.find((k) => k.id === kitId);
  const dates = { start: sp.get('start') ?? '', end: sp.get('end') ?? '' };
  const wanted = (sp.get('items') ?? '').split(',').filter(Boolean);
  const rows = useKitRows(kit, dates).filter((r) => wanted.includes(r.e.id));
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const form = useForm({ resolver: zodResolver(detailsSchema(rows.some((r) => r.e.requirements.some((x) => /supervisor/i.test(x))))), defaultValues: { purpose: '', type: '', title: '', module: '', supervisor: '' } });
  useDocumentTitle(kit ? `Request ${kit.name}` : 'Kit request');

  if (!kit || !dates.start || !dates.end || !rows.length) return <EmptyState title="Pick your kit items first" action={<ButtonLink to={kit ? `/kits/${kit.id}` : '/kits'}>Back to kit</ButtonLink>} />;

  const blocked = rows.filter((r) => !r.eligible);

  const onSubmit = form.handleSubmit(async (v) => {
    setError('');
    try {
      const res = await api.requestKit({ equipmentIds: rows.map((r) => r.e.id), start: dates.start, end: dates.end, purpose: v.purpose, project: { title: v.title, module: v.module, supervisor: v.supervisor, type: v.type }, kitId: kit.id });
      setCreated(res.loans);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e.message);
    }
  });

  if (created) {
    return (
      <div className="relative mx-auto max-w-3xl text-center">
        <SuccessBurst />
        <Mascot size={120} mood="wink" pose="cheer" className="relative z-10 mx-auto" />
        <h1 className="relative z-10 mt-3 text-[32px] font-extrabold">{created.length} requests sent</h1>
        <p className="relative z-10 mx-auto mt-2 max-w-md text-ink-2">Your {kit.name} items are pending approval. Each one gets its own collection pass once approved.</p>
        <div className="relative z-10 mt-8 grid gap-6 sm:grid-cols-2">
          {created.map((l, i) => (
            <motion.div key={l.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.1 }}>
              <BorrowTicket loan={l} compact />
            </motion.div>
          ))}
        </div>
        <div className="mt-8 flex justify-center gap-3">
          <ButtonLink to="/app/requests" size="lg">
            View my requests
          </ButtonLink>
          <ButtonLink to="/browse" size="lg" variant="secondary">
            Keep browsing
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Kit request</p>
      <h1 className="mt-1.5 text-[28px] font-extrabold sm:text-[34px]">{kit.name}</h1>
      <p className="mt-1 text-ink-3">{formatRange(dates.start, dates.end)} · {rows.length} items</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <li key={r.e.id} className="flex items-center gap-3 rounded-2xl bg-white p-2.5 ring-1 ring-line">
            <EquipmentImage equipment={r.e} tint={db.categories.find((c) => c.id === r.e.category)?.tint} rounded="rounded-xl" className="aspect-[4/3] w-20 shrink-0" imgClassName="p-1.5" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{r.e.name}</p>
              <p className={r.eligible ? 'text-xs font-medium text-success' : 'text-xs font-medium text-danger'}>{r.eligible ? `${r.a.free} free` : r.reason}</p>
            </div>
          </li>
        ))}
      </ul>
      {blocked.length > 0 && (
        <p role="alert" className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          Some items are no longer available. <Link to={`/kits/${kit.id}?start=${dates.start}&end=${dates.end}`} className="underline">Go back and adjust</Link>.
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5 rounded-[24px] bg-white p-5 ring-1 ring-line sm:p-7">
        <FormField label="What’s the project?" error={form.formState.errors.purpose?.message}>
          {(p) => <Textarea {...p} {...form.register('purpose')} placeholder="e.g. Recording a 3-episode podcast series for my Communication module" />}
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="This is for…" error={form.formState.errors.type?.message}>
            {(p) => (
              <Select {...p} {...form.register('type')}>
                <option value="">Choose one</option>
                {PROJECT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label="Supervising lecturer" optional error={form.formState.errors.supervisor?.message}>
            {(p) => <Input {...p} {...form.register('supervisor')} />}
          </FormField>
        </div>
        <Checkbox checked={agree} onChange={setAgree} label="I agree to the borrowing conditions for every item" />
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger-soft px-3.5 py-3 text-sm font-medium text-danger">
            <CircleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
          </p>
        )}
        <div className="flex justify-between gap-3">
          <ButtonLink to={`/kits/${kit.id}?start=${dates.start}&end=${dates.end}`} variant="ghost">
            Back
          </ButtonLink>
          <Button type="submit" size="lg" disabled={!agree || blocked.length > 0} loading={form.formState.isSubmitting}>
            Send {rows.length} requests
          </Button>
        </div>
      </form>
    </div>
  );
}
