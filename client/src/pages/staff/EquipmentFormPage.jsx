import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ChevronRight, ImagePlus, X, Info } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, config } from '@/services';
import { toast } from '@/store/toast';
import { StaffHeader, Panel } from '@/features/staff/StaffUI';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormField, Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/Misc';
import { artUrl } from '@/components/equipment/EquipmentImage';

const MAX_PHOTO_BYTES = 1024 * 1024;
const MAX_PHOTOS = 4;
const lines = (s) => (s ?? '').split('\n').map((x) => x.trim()).filter(Boolean);

const schema = (creating) =>
  z.object({
    name: z.string().trim().min(3, 'Give it a name students will recognise').max(80),
    brand: z.string().trim().min(1, 'Enter the brand').max(40),
    category: z.string().min(1, 'Choose a category'),
    location: z.string().min(1, 'Choose a collection point'),
    maxLoanDays: z.coerce.number().int('Whole days only').min(1, 'At least 1 day').max(30, 'Up to 30 days'),
    tagPrefix: z.string().trim().regex(/^[A-Z]{2,4}$/, '2–4 capital letters, e.g. CAM'),
    summary: z.string().trim().min(10, 'Add a one-line summary').max(120),
    description: z.string().trim().max(800).optional(),
    accessories: z.string().optional(),
    requirements: z.string().optional(),
    specs: z
      .string()
      .optional()
      .refine((s) => lines(s).every((l) => l.includes(':')), 'Use “Key: Value” on each line'),
    units: creating ? z.coerce.number().int().min(0, '0 or more').max(30, 'Add up to 30 now; more later') : z.any().optional(),
    serials: z.string().optional(),
  });

export default function EquipmentFormPage() {
  const { id } = useParams();
  const db = useDb();
  const navigate = useNavigate();
  const existing = id ? db.equipment.find((e) => e.id === id) : null;
  const creating = !id;
  const isHttp = config.apiMode === 'http';
  const [photos, setPhotos] = useState(() => {
    if (!existing) return [];
    if (isHttp && existing.photoKeys?.length) {
      return existing.photoKeys.map((key, i) => ({ key, url: existing.photos?.[i] ?? '' }));
    }
    return (existing.photos ?? []).map((url) => ({ key: null, url }));
  });
  const [photoError, setPhotoError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  useDocumentTitle(creating ? 'Add equipment' : `Edit ${existing?.name ?? ''}`);

  const { register, handleSubmit, formState, watch } = useForm({
    resolver: zodResolver(schema(creating)),
    defaultValues: existing
      ? {
          name: existing.name,
          brand: existing.brand,
          category: existing.category,
          location: existing.location,
          maxLoanDays: existing.maxLoanDays,
          tagPrefix: existing.tagPrefix,
          summary: existing.summary,
          description: existing.description,
          accessories: existing.accessories.join('\n'),
          requirements: existing.requirements.join('\n'),
          specs: Object.entries(existing.specs).map(([k, v]) => `${k}: ${v}`).join('\n'),
        }
      : { name: '', brand: '', category: '', location: '', maxLoanDays: 5, tagPrefix: '', summary: '', description: '', accessories: '', requirements: '', specs: '', units: 1, serials: '' },
  });
  const { errors, isSubmitting } = formState;
  if (id && !existing) return <EmptyState title="Equipment not found" action={<ButtonLink to="/staff/inventory">Inventory</ButtonLink>} />;
  const category = watch('category');

  const onFiles = async (files) => {
    setPhotoError('');
    const slice = [...files].slice(0, MAX_PHOTOS - photos.length);
    for (const f of slice) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
        setPhotoError('Use JPG, PNG or WebP images.');
        continue;
      }
      if (f.size > MAX_PHOTO_BYTES) {
        setPhotoError(`${f.name} is over 1 MB. Compress it first.`);
        continue;
      }
      if (isHttp) {
        setUploadingPhoto(true);
        try {
          const uploaded = await api.uploadEquipmentPhoto(f, existing?.id ?? 'draft');
          setPhotos((p) => [...p, { key: uploaded.key, url: uploaded.previewUrl }].slice(0, MAX_PHOTOS));
        } catch (err) {
          setPhotoError(err.message);
        } finally {
          setUploadingPhoto(false);
        }
      } else {
        const reader = new FileReader();
        reader.onload = () => setPhotos((p) => [...p, { key: null, url: reader.result }].slice(0, MAX_PHOTOS));
        reader.readAsDataURL(f);
      }
    }
  };

  const onSubmit = async (v) => {
    const payload = {
      name: v.name,
      brand: v.brand,
      category: v.category,
      location: v.location,
      maxLoanDays: v.maxLoanDays,
      tagPrefix: v.tagPrefix,
      summary: v.summary,
      description: v.description,
      accessories: lines(v.accessories),
      requirements: lines(v.requirements),
      specs: Object.fromEntries(lines(v.specs).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()])),
      ...(isHttp ? { photoKeys: photos.map((p) => p.key).filter(Boolean) } : { photos: photos.map((p) => p.url) }),
    };
    try {
      if (creating) {
        const { equipment } = await api.createEquipment(payload);
        const serials = lines(v.serials);
        for (let i = 0; i < v.units; i += 1) await api.addUnit(equipment.id, { serial: serials[i] ?? '', condition: 'excellent', location: v.location });
        toast.success(`${equipment.name} added`, { description: `${v.units} unit${v.units === 1 ? '' : 's'} created and ready to lend.` });
        navigate(`/staff/inventory/${equipment.id}`);
      } else {
        await api.updateEquipment(existing.id, payload);
        toast.success('Changes saved');
        navigate(`/staff/inventory/${existing.id}`);
      }
    } catch (e) {
      toast.error('Couldn’t save', { description: e.message });
    }
  };

  const fallbackArt = existing?.art ?? db.categories.find((c) => c.id === category)?.art;

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13px] font-medium text-ink-3">
        <Link to="/staff/inventory" className="hover:text-ink">
          Inventory
        </Link>
        <ChevronRight className="size-3.5 text-ink-4" aria-hidden />
        <span className="text-ink-2">{creating ? 'Add equipment' : existing.name}</span>
      </nav>
      <StaffHeader title={creating ? 'Add equipment' : `Edit ${existing.name}`} description="Models describe what students borrow. Physical units (asset tags and serials) are managed separately." />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Panel title="Basics" bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
            <FormField label="Model name" error={errors.name?.message} className="sm:col-span-2">
              {(p) => <Input {...p} {...register('name')} placeholder="e.g. Sony ZV-E10 II" />}
            </FormField>
            <FormField label="Brand" error={errors.brand?.message}>
              {(p) => <Input {...p} {...register('brand')} />}
            </FormField>
            <FormField label="Category" error={errors.category?.message}>
              {(p) => (
                <Select {...p} {...register('category')}>
                  <option value="">Choose…</option>
                  {db.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label="Collection point" error={errors.location?.message}>
              {(p) => (
                <Select {...p} {...register('location')}>
                  <option value="">Choose…</option>
                  {db.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label="Maximum loan (days)" error={errors.maxLoanDays?.message}>
              {(p) => <Input {...p} {...register('maxLoanDays')} type="number" inputMode="numeric" min={1} max={30} />}
            </FormField>
            <FormField label="Asset tag prefix" hint="Used for new units, e.g. CAM-012" error={errors.tagPrefix?.message}>
              {(p) => <Input {...p} {...register('tagPrefix', { setValueAs: (x) => x.toUpperCase() })} className="font-mono uppercase" placeholder="CAM" maxLength={4} />}
            </FormField>
            <FormField label="One-line summary" error={errors.summary?.message} className="sm:col-span-2">
              {(p) => <Input {...p} {...register('summary')} placeholder="Shown on catalogue cards" />}
            </FormField>
            <FormField label="Description" optional error={errors.description?.message} className="sm:col-span-2">
              {(p) => <Textarea {...p} {...register('description')} rows={4} />}
            </FormField>
          </Panel>
          <Panel title="What’s included" bodyClassName="grid gap-x-5 gap-y-5 p-5 md:grid-cols-3 md:gap-y-0">
            <FormField label="Accessories" hint="One per line" optional className="md:row-span-3 md:grid md:grid-rows-subgrid [&_label]:self-end">
              {(p) => <Textarea {...p} {...register('accessories')} rows={6} placeholder={'Battery\nCharger\nCase'} className="h-[168px]" />}
            </FormField>
            <FormField label="Requirements" hint="One per line" optional className="md:row-span-3 md:grid md:grid-rows-subgrid [&_label]:self-end">
              {(p) => <Textarea {...p} {...register('requirements')} rows={6} placeholder="Supervisor approval needed" className="h-[168px]" />}
            </FormField>
            <FormField label="Specifications" hint="Key: Value per line" optional error={errors.specs?.message} className="md:row-span-3 md:grid md:grid-rows-subgrid [&_label]:self-end">
              {(p) => <Textarea {...p} {...register('specs')} rows={6} placeholder={'Sensor: 24MP APS-C\nWeight: 400 g'} className="h-[168px] font-mono text-[13px]" />}
            </FormField>
          </Panel>
          {creating && (
            <Panel title="Physical units" bodyClassName="grid gap-5 p-5 sm:grid-cols-[160px_minmax(0,1fr)]">
              <FormField label="Number of units" error={errors.units?.message}>
                {(p) => <Input {...p} {...register('units')} type="number" min={0} max={30} />}
              </FormField>
              <FormField label="Serial numbers" hint="One per line, in order. Asset tags are generated from the prefix." optional>
                {(p) => <Textarea {...p} {...register('serials')} rows={3} className="font-mono text-[13px]" />}
              </FormField>
            </Panel>
          )}
        </div>
        <aside className="space-y-5">
          <Panel title="Photos" description={`Up to ${MAX_PHOTOS} · JPG, PNG, WebP · 1 MB each`} bodyClassName="p-5">
            <div className="grid grid-cols-2 gap-3">
              {photos.map((p, i) => (
                <div key={p.key || i} className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-mist ring-1 ring-line">
                  <img src={p.url} alt={`Uploaded photo ${i + 1}`} className="h-full w-full object-cover" />
                  {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-navy-900/80 px-1.5 py-0.5 text-[10px] font-bold text-white">Cover</span>}
                  <button type="button" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-white/95 text-ink shadow-sm hover:bg-white" aria-label={`Remove photo ${i + 1}`}>
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line-strong text-ink-3 transition-colors hover:border-cobalt-400 hover:text-cobalt-600 focus-within:border-cobalt-500">
                  <ImagePlus className="size-5" aria-hidden />
                  <span className="text-[12.5px] font-semibold">Upload</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
            {photoError && <p role="alert" className="mt-2 text-[13px] font-medium text-danger">{photoError}</p>}
            {photos.length === 0 && fallbackArt && (
              <div className="mt-4 flex items-center gap-3 rounded-xl bg-porcelain p-3 text-[12.5px] text-ink-3">
                <img src={artUrl(fallbackArt)} alt="" className="size-12 rounded-lg bg-white object-contain p-1 ring-1 ring-line" />
                Without photos, the studio render for this category is shown.
              </div>
            )}
            <p className="mt-4 flex items-start gap-2 text-[12px] text-ink-4">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {isHttp ? 'Photos upload via short-lived pre-signed requests and are verified before saving.' : 'Demo stores photos in this browser. Production uploads go to S3 via a pre-signed URL.'}
            </p>
          </Panel>
          <div className="flex gap-2 xl:sticky xl:top-20">
            <ButtonLink to={creating ? '/staff/inventory' : `/staff/inventory/${existing.id}`} variant="secondary" className="flex-1">
              Cancel
            </ButtonLink>
            <Button type="submit" loading={isSubmitting || uploadingPhoto} disabled={uploadingPhoto} className="flex-[2]">
              {creating ? 'Create equipment' : 'Save changes'}
            </Button>
          </div>
        </aside>
      </form>
    </div>
  );
}
