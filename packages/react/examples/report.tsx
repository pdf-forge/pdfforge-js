/**
 * A dashboard-style report → PDF, with server-rendered vector charts.
 *
 *   PDFFORGE_KEY=pf_live_xxx npx tsx examples/report.tsx
 *
 * `<Chart>` renders crisp print-quality SVG (never a rasterised canvas), so
 * charts stay sharp at any zoom and paginate cleanly.
 */
import * as fs from 'node:fs';
import { PDFForge, Document, Chart, Totals, Table } from '@pdfforge/react';

const forge = new PDFForge(process.env.PDFFORGE_KEY!);

const months = [
  { label: 'Jan', value: 320 }, { label: 'Fév', value: 410 }, { label: 'Mar', value: 505 },
  { label: 'Avr', value: 480 }, { label: 'Mai', value: 610 }, { label: 'Juin', value: 720 },
];
const byCategory = [
  { label: 'Abonnements', value: 1450, color: '#6366f1' },
  { label: 'Services', value: 980, color: '#22c55e' },
  { label: 'Licences', value: 615, color: '#f59e0b' },
];
const products = [
  { name: 'Plan Pro', qty: 42, total: 630000 },
  { name: 'Plan Scale', qty: 12, total: 480000 },
  { name: 'Support premium', qty: 8, total: 240000 },
];

function Report() {
  return (
    <Document format="A4" margin="1.6cm">
      <div className="font-sans text-gray-800">
        <div className="flex justify-between items-end border-b-2 border-indigo-600 pb-3">
          <div>
            <div className="text-2xl font-bold tracking-tight text-gray-900">Rapport mensuel</div>
            <div className="text-sm text-gray-500">Performance commerciale — S1 2026</div>
          </div>
          <div className="text-right text-xs text-gray-400">Acme SARL · Ouagadougou</div>
        </div>

        <div className="grid grid-cols-2 gap-6 mt-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">CA (k FCFA)</div>
            <Chart type="bar" data={months} height={180} valueLabels palette={['#6366f1']} />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Par offre</div>
            <Chart type="donut" data={byCategory} height={180} legend />
          </div>
        </div>

        <Table className="text-sm mt-8">
          <thead>
            <tr className="bg-gray-100 text-gray-600 text-left text-xs uppercase tracking-wide">
              <th className="p-2 rounded-l-lg">Produit</th>
              <th className="p-2 text-center">Qté</th>
              <th className="p-2 text-right rounded-r-lg">Total</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.name} className="border-b border-gray-100">
                <td className="p-2">{p.name}</td>
                <td className="p-2 text-center">{p.qty}</td>
                <td className="p-2 text-right font-medium">{p.total.toLocaleString('fr-FR')} FCFA</td>
              </tr>
            ))}
          </tbody>
        </Table>

        <div className="flex justify-end mt-4">
          <Totals className="w-72" items={products.map((p) => p.total)} currency="FCFA" taxRate={18} totalLabel="Total TTC" />
        </div>
      </div>
    </Document>
  );
}

const pdf = await forge.fromJSX(<Report />, { format: 'A4' });
fs.writeFileSync('report.pdf', pdf.buffer);
console.log(`Wrote report.pdf (${pdf.buffer.length} bytes)`);
