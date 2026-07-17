/**
 * A simple invoice → PDF, written as a React component.
 *
 *   PDFFORGE_KEY=pf_live_xxx npx tsx examples/invoice.tsx
 *
 * Reuses your real components + Tailwind. `fromJSX` compiles the exact CSS
 * locally and sends a self-contained document — no headless Chrome on your side.
 */
import * as fs from 'node:fs';
import { PDFForge, Document, Header, Footer, Table, QRCode, Totals } from '@pdfforge/react';

const forge = new PDFForge(process.env.PDFFORGE_KEY!);

const items = [
  { ref: 'SRV-001', label: 'Intégration API', qty: 1, price: 250000 },
  { ref: 'SRV-002', label: 'Design système', qty: 2, price: 90000 },
  { ref: 'SRV-003', label: 'Support mensuel', qty: 6, price: 45000 },
];
const fmt = (n: number) => n.toLocaleString('fr-FR') + ' FCFA';

function Invoice() {
  return (
    <Document format="A4" margin="1.6cm" marginTop="2.2cm" marginBottom="2cm">
      <Header className="flex justify-between text-[10px] text-gray-400 border-b border-gray-200 pb-1">
        <span>Acme SARL — Ouagadougou</span>
        <span>Facture INV-2026-014</span>
      </Header>
      <Footer className="flex justify-between text-[10px] text-gray-400 border-t border-gray-200 pt-1">
        <span>Merci pour votre confiance.</span>
        <span>Acme SARL · RCCM BF-OUA-2026</span>
      </Footer>

      <div className="flex justify-between items-start bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-2xl p-6">
        <div>
          <div className="text-2xl font-bold tracking-tight">Acme SARL</div>
          <div className="text-indigo-200 text-sm">Solutions logicielles</div>
        </div>
        <QRCode value="https://acme.bf/verify/INV-2026-014" size={88} />
      </div>

      <Table className="mt-6 text-sm">
        <thead>
          <tr className="bg-gray-100 text-gray-600 text-left text-xs uppercase tracking-wide">
            <th className="p-2 rounded-l-lg">Réf.</th>
            <th className="p-2">Désignation</th>
            <th className="p-2 text-center">Qté</th>
            <th className="p-2 text-right">P.U.</th>
            <th className="p-2 text-right rounded-r-lg">Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.ref} className="border-b border-gray-100">
              <td className="p-2 font-mono text-xs text-gray-500">{it.ref}</td>
              <td className="p-2">{it.label}</td>
              <td className="p-2 text-center">{it.qty}</td>
              <td className="p-2 text-right">{fmt(it.price)}</td>
              <td className="p-2 text-right font-medium">{fmt(it.qty * it.price)}</td>
            </tr>
          ))}
        </tbody>
      </Table>

      <div className="flex justify-end mt-4">
        <Totals className="w-72" items={items.map((it) => it.qty * it.price)} currency="FCFA" taxRate={18} />
      </div>
    </Document>
  );
}

const pdf = await forge.fromJSX(<Invoice />, { format: 'A4' });
fs.writeFileSync('invoice.pdf', pdf.buffer);
console.log(`Wrote invoice.pdf (${pdf.buffer.length} bytes)`);
