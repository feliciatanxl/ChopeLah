import { useLocation } from 'react-router';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const CONTENT = {
  '/terms': {
    title: 'Terms of use',
    sections: [
      ['About this service', 'ChopeLah is a student project built for IT2126 Cloud Application Development. This deployment uses fictional demonstration data and is not an official service of any institution.'],
      ['Borrowing', 'Borrowers are responsible for equipment from collection until staff confirm its return. Items must be returned on time, with all listed accessories, in the condition they were received.'],
      ['Damage and loss', 'Report damage or loss to the collection counter immediately. Staff record condition before and after every loan.'],
      ['Acceptable use', 'Equipment may only be used for the purpose stated in the request and must not be lent to others.'],
    ],
  },
  '/privacy': {
    title: 'Privacy',
    sections: [
      ['Demonstration data', 'In demo mode all data is fictional and stored only in your browser’s local storage. Use “Reset demo data” to clear it.'],
      ['What production will store', 'Name, student ID, school email, loan records and notification preferences — the minimum needed to run loans. Data is stored in Amazon DynamoDB in the us-east-1 region during the pilot.'],
      ['Collection passes', 'QR codes contain only an opaque loan reference. Staff look up details through the authenticated staff portal.'],
      ['PDPA', 'A production rollout must complete a Personal Data Protection Act review with the institution’s Data Protection Officer before real student data is used.'],
    ],
  },
};

export default function LegalPage() {
  const { pathname } = useLocation();
  const c = CONTENT[pathname] ?? CONTENT['/terms'];
  useDocumentTitle(c.title);
  return (
    <div className="container-page max-w-3xl pt-10">
      <h1 className="text-[36px] font-extrabold">{c.title}</h1>
      <p className="mt-2 text-sm text-ink-3">Demonstration build</p>
      <div className="mt-10 space-y-8">
        {c.sections.map(([h, p]) => (
          <section key={h}>
            <h2 className="text-lg font-bold">{h}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
