import { useDb, useFavourites } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { modelAvailability } from '@/domain/availability';
import { PageHeader, EmptyState } from '@/components/ui/Misc';
import { ButtonLink } from '@/components/ui/Button';
import { EquipmentCard } from '@/components/equipment/EquipmentCard';

export default function FavouritesPage() {
  const db = useDb();
  const favs = useFavourites();
  useDocumentTitle('Favourites');
  const items = favs.map((id) => db.equipment.find((e) => e.id === id)).filter((e) => e && !e.archived);
  return (
    <div>
      <PageHeader title="Favourites" description="Gear you’ve saved for later. Tap the heart on any item to add it." />
      {items.length === 0 ? (
        <EmptyState className="mt-6" mood="happy" title="No favourites yet" description="Save items while you browse and they’ll wait for you here." action={<ButtonLink to="/browse">Browse equipment</ButtonLink>} />
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 xl:grid-cols-4">
          {items.map((e) => (
            <li key={e.id}>
              <EquipmentCard equipment={e} avail={modelAvailability(db, e.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
