import { useLocation } from 'react-router';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const CONTENT = {
  '/terms': {
    title: 'Terms of use',
    sections: [
      ['About this service', 'ChopeLah is a campus equipment booking and loan management service for students and staff.'],
      ['Borrowing', 'Borrowers are responsible for equipment from collection until staff confirm its return. Items must be returned on time, with all listed accessories, in the condition they were received.'],
      ['Damage and loss', 'Report damage or loss to the collection counter immediately. Staff record condition before and after every loan.'],
      ['Acceptable use', 'Equipment may only be used for the academic or campus activity stated in the request and must not be lent to others.'],
    ],
  },
  '/privacy': {
    title: 'Privacy',
    sections: [
      ['Information we collect', 'ChopeLah stores your name, student or staff identifier, school email, loan records and notification preferences — the minimum needed to manage campus equipment loans.'],
      ['Borrowing & audit records', 'Loan requests, approvals, handovers, returns and equipment condition checks are retained in accordance with institutional record-keeping policies.'],
      ['Collection passes', 'Collection QR codes contain only an opaque loan reference. Authorised counter staff retrieve booking details when verifying your student card.'],
      ['Data protection', 'Personal data is handled in accordance with applicable institutional data protection guidelines and the Personal Data Protection Act (PDPA).'],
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
      <p className="mt-2 text-sm text-ink-3">ChopeLah Campus Equipment Loan Service</p>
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
