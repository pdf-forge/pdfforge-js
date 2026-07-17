/**
 * End-to-end test of the React JSX → PDF path.
 *
 * Writes a real invoice as a React component (Tailwind classes + @pdfforge/react
 * components), then calls forge.fromJSX() against the LOCAL api (:9199).
 *
 *   PDFFORGE_KEY=pf_test_xxx PDFFORGE_URL=https://api.pdf-forge.dev \
 *     pnpm tsx examples/jsx-invoice.tsx
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { PDFForge, Document, Header, Footer, Table, Totals, QRCode, Chart } from '@pdfforge/react';

// ── Data (what a dev would pass from their DB/order) ──
const order = {
  number: 'INV-2026-0142',
  date: '7 juillet 2026',
  client: { name: 'Boutique Diallo', city: 'Bobo-Dioulasso', ifu: '00084440Y' },
  items: [
    { label: 'Développement application web', qty: 1, pu: 1_200_000 },
    { label: 'Conception UI/UX & maquettes', qty: 1, pu: 450_000 },
    { label: 'Intégration API paiement mobile', qty: 1, pu: 350_000 },
    { label: 'Formation équipe (3 jours)', qty: 3, pu: 75_000 },
    { label: 'Support & maintenance (6 mois)', qty: 6, pu: 50_000 },
  ],
};
const fcfa = (n: number) => n.toLocaleString('fr-FR').replace(/ /g, ' ') + ' FCFA';
const lineTotals = order.items.map((i) => i.qty * i.pu);

// ── The invoice component — this is YOUR React, reused for the PDF ──
function Invoice() {
  return (
    <Document format="A4" margin="1.6cm" lang="fr">
      <Header>
        <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-200">
          <span>AVEPLUS SARL · Ouagadougou · contact@aveplus.bf</span>
          <span>Page <span data-pf-page /> / <span data-pf-pages /></span>
        </div>
      </Header>

      {/* Brand row */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-2xl font-bold">
            AV
          </div>
          <div className="text-xs text-slate-500 leading-tight">
            <div className="font-semibold text-slate-800">AVEPLUS SARL</div>
            01 BP 5585 Ouagadougou 01<br />IFU : {order.client.ifu}
          </div>
        </div>
        <div className="text-right">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">FACTURE</h1>
          <div className="text-xs text-slate-500 mt-1">
            N° {order.number} · {order.date}
          </div>
        </div>
      </div>

      <div className="text-sm text-slate-700 mb-4">
        Facturé à : <span className="font-semibold">{order.client.name}</span> — {order.client.city}
      </div>

      {/* Line items */}
      <Table className="text-sm">
        <thead>
          <tr className="bg-slate-900 text-white text-left">
            <th className="px-3 py-2 font-semibold">Désignation</th>
            <th className="px-3 py-2 font-semibold text-center">Qté</th>
            <th className="px-3 py-2 font-semibold text-right">P.U.</th>
            <th className="px-3 py-2 font-semibold text-right">Montant</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((it, i) => (
            <tr key={i} className="border-b border-slate-200">
              <td className="px-3 py-2">{it.label}</td>
              <td className="px-3 py-2 text-center">{it.qty}</td>
              <td className="px-3 py-2 text-right tabular-nums">{fcfa(it.pu)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{fcfa(it.qty * it.pu)}</td>
            </tr>
          ))}
        </tbody>
      </Table>

      {/* Totals — engine computes subtotal/tax/total so the maths always matches */}
      <div className="flex justify-end mt-4">
        <div className="w-72 text-sm">
          <Totals items={lineTotals} currency="FCFA" taxRate={18}
            subtotalLabel="Sous-total HT" taxLabel="TVA 18%" totalLabel="TOTAL TTC" />
        </div>
      </div>

      {/* Chart + QR side by side */}
      <div className="flex items-end justify-between mt-10">
        <div className="w-1/2">
          <Chart type="bar" height={150} valueLabels
            data={order.items.map((it) => ({
              label: it.label.split(' ')[0],
              value: it.qty * it.pu,
            }))} />
        </div>
        <div className="text-center">
          <QRCode value={`https://aveplus.bf/verify/${order.number}`} size={96} />
          <div className="text-[10px] text-slate-500 mt-1">Scannez pour vérifier</div>
        </div>
      </div>

      <Footer>
        <div className="text-center text-xs text-slate-400 pt-2 border-t border-slate-200">
          AVEPLUS SARL — Merci de votre confiance
        </div>
      </Footer>
    </Document>
  );
}

// ── Generate ──
const apiKey = process.env.PDFFORGE_KEY || readFileSync('/tmp/pf_key.txt', 'utf-8').trim();
const baseURL = process.env.PDFFORGE_URL || 'https://api.pdf-forge.dev';

const forge = new PDFForge({ apiKey, baseURL });

console.log(`→ fromJSX() against ${baseURL} …`);
const t0 = Date.now();
const pdf = await forge.fromJSX(<Invoice />, { format: 'A4' });
const ms = Date.now() - t0;

const { writeFileSync } = await import('node:fs');
writeFileSync('/tmp/jsx_invoice.pdf', pdf.buffer);
console.log(`✅ PDF généré : ${pdf.buffer.length} octets · ${pdf.pages} page(s) · ${ms}ms wall (server ${pdf.duration}ms)`);
console.log(`   → /tmp/jsx_invoice.pdf`);
