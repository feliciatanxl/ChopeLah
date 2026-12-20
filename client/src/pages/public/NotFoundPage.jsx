import { Mascot } from '@/components/brand/Mascot';
import { ButtonLink } from '@/components/ui/Button';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');
  return (
    <div className="container-page flex flex-col items-center py-20 text-center">
      <Mascot size={150} mood="worried" prop="magnifier" />
      <p className="mt-6 font-mono text-sm font-semibold text-ink-3">404</p>
      <h1 className="mt-2 text-[36px] font-extrabold">This seat’s not choped.</h1>
      <p className="mt-2 max-w-md text-ink-3">We looked everywhere but couldn’t find that page. It may have moved, or the link might be mistyped.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink to="/">Back to home</ButtonLink>
        <ButtonLink to="/browse" variant="secondary">
          Browse equipment
        </ButtonLink>
      </div>
    </div>
  );
}
