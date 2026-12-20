import { Heart } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useNavigate, useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { api } from '@/services';
import { useCurrentUser } from '@/store/session';
import { useFavourites } from '@/hooks/useData';
import { toast } from '@/store/toast';

export function FavouriteButton({ equipment, className, size = 'md', variant = 'float' }) {
  const user = useCurrentUser();
  const favs = useFavourites();
  const navigate = useNavigate();
  const location = useLocation();
  const reduce = useReducedMotion();
  const on = favs.includes(equipment.id);

  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.info('Sign in to save favourites', {
        action: { label: 'Sign in', onClick: () => navigate('/sign-in', { state: { from: location.pathname + location.search } }) },
      });
      return;
    }
    if (user.role !== 'student') {
      toast.info('Favourites are for student accounts');
      return;
    }
    const added = api.toggleFavourite(equipment.id);
    toast.success(added ? 'Saved to favourites' : 'Removed from favourites', { description: equipment.name, duration: 2400 });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={on ? `Remove ${equipment.name} from favourites` : `Save ${equipment.name} to favourites`}
      className={cn(
        'grid place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-cobalt-500',
        variant === 'float' ? 'bg-white/90 shadow-sm ring-1 ring-black/5 backdrop-blur hover:bg-white' : 'ring-1 ring-line-strong hover:bg-mist',
        size === 'sm' ? 'size-8' : 'size-10',
        className,
      )}
    >
      <motion.span key={on ? 'on' : 'off'} initial={reduce ? false : { scale: on ? 0.6 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }}>
        <Heart className={cn(size === 'sm' ? 'size-4' : 'size-[18px]', on ? 'fill-[#E2425A] text-[#E2425A]' : 'text-ink-2')} aria-hidden />
      </motion.span>
    </button>
  );
}
