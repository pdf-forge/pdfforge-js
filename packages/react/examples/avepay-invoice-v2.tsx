/**
 * v2 — faithful pdfforge reproduction of avepay's react-pdf SECEF invoice.
 * Fixes vs v1: Inter embedded (@font-face, self-contained), gray client bands,
 * red header rule, exact fiscal decimals in the recap, tighter spacing.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { PDFForge, Document, QRCode } from '@pdfforge/react';

// ── Embedded Inter (latin subset, base64 woff2) → self-contained @font-face ──
const inter = JSON.parse(readFileSync('/tmp/inter_b64.json', 'utf-8')) as Record<string, string>;
const face = (w: string) =>
  `@font-face{font-family:'Inter';font-style:normal;font-weight:${w};font-display:block;` +
  `src:url(data:font/woff2;base64,${inter[w]}) format('woff2');}`;
const fontCss = ['400', '500', '600', '700'].map(face).join('\n');

const org = {
  commercialName: 'AVEPLUS SARL', ifu: '00084440Y', rccm: 'BF-OUA-2024-B-1234',
  address: '01 BP 5585', city: 'Ouagadougou', phone: '+226 25 00 00 00', email: 'contact@aveplus.bf',
};
const client = { name: 'Boutique Diallo', ifu: '00099887Z', rccm: 'BF-BBD-2023-A-0099', address: 'Bobo-Dioulasso, secteur 4', phone: '+226 20 97 00 00' };
const items = [
  { d: 'Développement application web', q: 1, pu: 1_200_000, mt: 1_200_000, g: 'B' },
  { d: 'Conception UI/UX & maquettes', q: 1, pu: 450_000, mt: 450_000, g: 'B' },
  { d: 'Intégration API paiement mobile', q: 1, pu: 350_000, mt: 350_000, g: 'B' },
  { d: 'Formation équipe', q: 3, pu: 75_000, mt: 225_000, g: 'B' },
  { d: 'Support & maintenance', q: 6, pu: 50_000, mt: 300_000, g: 'B' },
];
const ttc = items.reduce((s, i) => s + i.mt, 0);        // 2 525 000
const htExact = ttc / 1.18;                              // 2 139 830,508…
const tvaExact = ttc - htExact;                          // 385 169,49…
const ht = Math.round(htExact);
const tva = ttc - ht;
const NB = ' '; // narrow no-break space
const f = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/ |\s/g, NB);
const f2 = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ |\s/g, NB);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[6.5px] text-slate-400 uppercase tracking-wide">{label}</div>
      <div className="text-[9px] text-slate-800">{children}</div>
    </div>
  );
}

function Invoice() {
  return (
    <Document format="A4" margin="12mm" lang="fr" css={fontCss}>
      <div className="text-slate-800" style={{ fontFamily: "'Inter', Helvetica, Arial, sans-serif", fontSize: '9px' }}>
        {/* ── Header + red rule ── */}
        <div className="flex justify-between items-start pb-2 border-b-2 border-red-700">
          <div className="leading-snug">
            <div className="text-[12px] font-bold text-slate-900">{org.commercialName}</div>
            <div className="text-slate-500">Point de vente : AVEPLUS SARL</div>
            <div>IFU : {org.ifu}</div>
            <div>RCCM : {org.rccm}</div>
            <div>Adresse : {org.address}, {org.city}</div>
            <div>Tél : {org.phone}</div>
            <div>Email : {org.email}</div>
          </div>
          <div className="text-right">
            <div className="text-[18px] font-bold text-red-700 tracking-tight leading-none">FACTURE DE VENTE</div>
            <div className="text-[10px] mt-1">N° INV-2026-0142</div>
            <div className="text-[9px] text-slate-500">2026-07-07</div>
            <div className="text-[6.5px] text-slate-400 uppercase mt-1">Code SECEF / DGI</div>
            <div className="text-[9px] text-red-700 font-mono">SECEF-BF-2026-000142</div>
            <div className="text-[8px] text-slate-500 mt-1">Opérateur : D. Sawadogo</div>
          </div>
        </div>

        {/* ── Client bands (gray fill) ── */}
        <div className="bg-slate-100 border-b border-slate-200 px-2 py-1.5 grid grid-cols-4 gap-3">
          <Field label="Type"><span className="font-semibold">[PM]</span> Personne morale</Field>
          <Field label="Raison sociale"><span className="font-semibold">{client.name}</span></Field>
          <Field label="IFU">{client.ifu}</Field>
          <Field label="Contact">{client.phone}</Field>
        </div>
        <div className="bg-slate-50 border-b border-slate-200 px-2 py-1.5 grid grid-cols-2 gap-3">
          <Field label="Adresse">{client.address}</Field>
          <Field label="RCCM">{client.rccm}</Field>
        </div>

        {/* ── Items ── */}
        <table className="w-full mt-3 text-[9px]" style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr className="bg-slate-800 text-white text-left">
              <th className="px-2 py-1 font-semibold w-6">#</th>
              <th className="px-2 py-1 font-semibold">Désignation</th>
              <th className="px-2 py-1 font-semibold text-right">Qté</th>
              <th className="px-2 py-1 font-semibold text-right">P.U. TTC</th>
              <th className="px-2 py-1 font-semibold text-right">Mt TTC</th>
              <th className="px-2 py-1 font-semibold text-center w-8">Gr.</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="border-b border-slate-100">
                <td className="px-2 py-[3px] align-top">{i + 1}</td>
                <td className="px-2 py-[3px]">
                  {it.d}<div className="text-[6.5px] text-slate-400 leading-none">[{it.g}]</div>
                </td>
                <td className="px-2 py-[3px] text-right align-top tabular-nums">{it.q}</td>
                <td className="px-2 py-[3px] text-right align-top tabular-nums">{f(it.pu)}</td>
                <td className="px-2 py-[3px] text-right align-top tabular-nums">{f(it.mt)}</td>
                <td className="px-2 py-[3px] text-center align-top">{it.g}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ── Totals (rounded, like the reference) ── */}
        <div className="flex justify-end mt-2">
          <div className="w-64 text-[9px]">
            <div className="flex justify-between py-0.5"><span>Total HT</span><span className="tabular-nums">{f(ht)} F</span></div>
            <div className="flex justify-between py-0.5"><span>Total TVA</span><span className="tabular-nums">{f(tva)} F</span></div>
            <div className="flex justify-between py-1 border-t border-slate-300 mt-0.5 font-bold text-[11px]">
              <span>TOTAL TTC</span><span className="tabular-nums">{f(ttc)} F</span>
            </div>
          </div>
        </div>

        <div className="text-[8px] text-slate-600 mt-1.5">
          Arrêté à la somme de : deux millions cinq cent vingt-cinq mille francs CFA
        </div>
        <div className="text-[8px] text-slate-500">Montant timbre quittance en cas de règlement en espèce : 2{NB}600 F</div>

        {/* ── Recap by tax group — EXACT fiscal decimals ── */}
        <table className="w-full mt-2.5 text-[8px]" style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr className="bg-slate-700 text-white text-left">
              <th className="px-2 py-1">Gr.</th><th className="px-2 py-1">Libellé</th>
              <th className="px-2 py-1 text-right">Taux</th><th className="px-2 py-1 text-right">Base HT</th>
              <th className="px-2 py-1 text-right">TVA</th><th className="px-2 py-1 text-right">TTC</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-100">
              <td className="px-2 py-[3px]">B</td><td className="px-2 py-[3px]">TVA 18%</td>
              <td className="px-2 py-[3px] text-right">18%</td>
              <td className="px-2 py-[3px] text-right tabular-nums">{f2(htExact)}</td>
              <td className="px-2 py-[3px] text-right tabular-nums">{f2(tvaExact)}</td>
              <td className="px-2 py-[3px] text-right tabular-nums">{f(ttc)}</td>
            </tr>
            <tr className="font-bold">
              <td className="px-2 py-[3px]">—</td><td className="px-2 py-[3px]">TOTAL</td>
              <td className="px-2 py-[3px] text-right">—</td>
              <td className="px-2 py-[3px] text-right tabular-nums">{f(ht)}</td>
              <td className="px-2 py-[3px] text-right tabular-nums">{f(tva)}</td>
              <td className="px-2 py-[3px] text-right tabular-nums">{f(ttc)}</td>
            </tr>
          </tbody>
        </table>

        {/* ── Payment ── */}
        <div className="mt-2.5">
          <div className="text-[8px] text-slate-400 uppercase tracking-wide">Modes de paiement</div>
          <div className="flex justify-between text-[9px] border-b border-slate-100 py-1">
            <span>Espèces</span><span className="tabular-nums">{f(ttc)} F</span>
          </div>
        </div>

        {/* ── MCF security block ── */}
        <div className="mt-3 flex gap-3 items-start border border-slate-200 p-2">
          <QRCode value="AVEPLUS;FV;INV-2026-0142;2525000;SECEF-BF-DEMO" size={78} />
          <div className="text-[8px] leading-relaxed">
            <div className="text-slate-400 uppercase tracking-wide">Éléments de sécurité — Facture électronique certifiée</div>
            <div className="text-red-700 font-mono text-[9px]">SECEF-BF-2026-000142</div>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 mt-1 text-slate-600">
              <span>NIM</span><span className="font-mono">NIM123456789</span>
              <span>ISF</span><span>—</span>
              <span>Compteurs</span><span>—</span>
              <span>Date MCF</span><span className="font-mono">07/07/2026 08:30:00</span>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-2 border-t border-slate-200 text-[7px] text-slate-400">
          <div>Service d'impôts : DGE Ouagadougou</div>
          <div>Régime d'imposition : RNI</div>
          <div className="text-center mt-1">Document généré par AvePay — Système de Facturation d'Entreprise certifié SECEF (DGI Burkina Faso)</div>
        </div>
      </div>
    </Document>
  );
}

const apiKey = process.env.PDFFORGE_KEY || readFileSync('/tmp/pf_key.txt', 'utf-8').trim();
const baseURL = process.env.PDFFORGE_URL || 'https://api.pdf-forge.dev';
const forge = new PDFForge({ apiKey, baseURL });

console.log(`→ fromJSX() v2 (Inter embedded) against ${baseURL} …`);
const pdf = await forge.fromJSX(<Invoice />, { format: 'A4' });
const { writeFileSync } = await import('node:fs');
writeFileSync('/tmp/pdfforge_avepay_v2.pdf', pdf.buffer);
console.log(`✅ ${pdf.buffer.length} octets · ${pdf.pages} page(s) · server ${pdf.duration}ms → /tmp/pdfforge_avepay_v2.pdf`);
