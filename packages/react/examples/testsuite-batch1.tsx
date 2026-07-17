/**
 * Test suite — batch 1: payslip, multi-page bank statement, Arabic (RTL) invoice.
 * Renders each via fromJSX against the local API, writes /tmp/test_<name>.pdf.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { PDFForge, Document } from '@pdfforge/react';

const f = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/\s/g, ' ');
// LTR-isolate numbers so they don't reverse inside RTL (bidi) contexts.
const Num = ({ n, suffix }: { n: number; suffix?: string }) => (<span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{f(n)}{suffix ? ' ' + suffix : ''}</span>);

// ─────────────────────────── 1. BULLETIN DE PAIE ───────────────────────────
function Payslip() {
  const gains = [
    ['Salaire de base', 250, 650, 162_500], ['Prime d\'ancienneté', 250, 40, 10_000],
    ['Indemnité de transport', 250, 30, 7_500], ['Heures supplémentaires', 12, 1_200, 14_400],
    ['Prime de rendement', 1, 25_000, 25_000],
  ];
  const retenues = [
    ['CNSS (5,5%)', 219_400, 5.5, 12_067], ['IUTS', 219_400, 12, 26_328],
    ['Avance sur salaire', 1, 15_000, 15_000],
  ];
  const brut = 219_400, totRet = 53_395, net = brut - totRet;
  return (
    <Document format="A4" margin="14mm" lang="fr">
      <div style={{ fontFamily: "'Inter Variable', Inter, sans-serif", fontSize: '10px' }} className="text-slate-800">
        <div className="flex justify-between items-start border-b-2 border-emerald-700 pb-3">
          <div><div className="text-lg font-bold text-slate-900">AVEPLUS SARL</div>
            <div className="text-xs text-slate-500">Ouagadougou · IFU 00084440Y</div></div>
          <div className="text-right"><div className="text-xl font-bold text-emerald-700">BULLETIN DE PAIE</div>
            <div className="text-xs text-slate-500">Période : Juin 2026 · Payé le 30/06/2026</div></div>
        </div>
        <div className="grid grid-cols-2 gap-4 my-4 text-xs">
          <div className="bg-slate-50 p-3 rounded"><div className="font-semibold mb-1">Salarié</div>
            Ibrahim OUÉDRAOGO<br />Matricule : EMP-0042<br />Emploi : Développeur senior<br />Catégorie : Cadre — Échelon 4</div>
          <div className="bg-slate-50 p-3 rounded"><div className="font-semibold mb-1">Contrat</div>
            CDI depuis le 01/03/2023<br />N° CNSS : 226-05-889977<br />Base : 173,33 h/mois<br />Congés acquis : 18 j</div>
        </div>
        <table className="w-full text-xs" style={{ borderCollapse: 'collapse' }}>
          <thead><tr className="bg-emerald-700 text-white text-left">
            <th className="px-2 py-1">Rubrique</th><th className="px-2 py-1 text-right">Base</th>
            <th className="px-2 py-1 text-right">Taux/PU</th><th className="px-2 py-1 text-right">Gain</th><th className="px-2 py-1 text-right">Retenue</th></tr></thead>
          <tbody>
            {gains.map((g, i) => <tr key={i} className="border-b border-slate-100">
              <td className="px-2 py-1">{g[0]}</td><td className="px-2 py-1 text-right">{f(g[1] as number)}</td>
              <td className="px-2 py-1 text-right">{f(g[2] as number)}</td><td className="px-2 py-1 text-right">{f(g[3] as number)}</td><td className="px-2 py-1 text-right text-slate-300">—</td></tr>)}
            {retenues.map((r, i) => <tr key={i} className="border-b border-slate-100">
              <td className="px-2 py-1">{r[0]}</td><td className="px-2 py-1 text-right">{f(r[1] as number)}</td>
              <td className="px-2 py-1 text-right">{r[2]}%</td><td className="px-2 py-1 text-right text-slate-300">—</td><td className="px-2 py-1 text-right">{f(r[3] as number)}</td></tr>)}
          </tbody>
        </table>
        <div className="flex justify-end mt-4">
          <div className="w-72 text-sm">
            <div className="flex justify-between py-1 border-b"><span>Salaire brut</span><span>{f(brut)} F</span></div>
            <div className="flex justify-between py-1 border-b"><span>Total retenues</span><span>− {f(totRet)} F</span></div>
            <div className="flex justify-between py-2 font-bold text-emerald-700 text-base"><span>NET À PAYER</span><span>{f(net)} F</span></div>
          </div>
        </div>
        <div className="text-[9px] text-slate-400 mt-6 pt-2 border-t">Bulletin à conserver sans limitation de durée — Art. L.143-3 du Code du travail.</div>
      </div>
    </Document>
  );
}

// ────────────────────── 2. RELEVÉ BANCAIRE (multi-pages) ──────────────────────
function BankStatement() {
  const labels = ['Retrait GAB', 'Virement reçu', 'Paiement TPE', 'Frais de tenue', 'Mobile Money', 'Chèque émis', 'Salaire', 'Achat en ligne'];
  let bal = 1_250_000;
  const rows = Array.from({ length: 42 }, (_, i) => {
    const debit = i % 3 !== 0; const amt = [5000, 12500, 45000, 1500, 30000, 85000, 250000, 22000][i % 8];
    bal += debit ? -amt : amt;
    return { date: `${String((i % 28) + 1).padStart(2, '0')}/06/2026`, lib: `${labels[i % labels.length]} #${1000 + i}`, debit: debit ? amt : 0, credit: debit ? 0 : amt, bal };
  });
  return (
    <Document format="A4" margin="12mm" lang="fr">
      <div style={{ fontFamily: "'Inter Variable', Inter, sans-serif", fontSize: '9px' }} className="text-slate-800">
        <div className="flex justify-between items-start border-b-2 border-blue-800 pb-2">
          <div><div className="text-lg font-bold text-blue-900">BANQUE ATLANTIQUE</div><div className="text-xs text-slate-500">Relevé de compte · Juin 2026</div></div>
          <div className="text-right text-xs"><div className="font-semibold">DIALLO &amp; Fils SARL</div>Compte N° BF23 0100 1676 5565 6437 8<br />Solde initial : 1 250 000 F</div>
        </div>
        <table className="w-full mt-3" style={{ borderCollapse: 'collapse' }}>
          <thead><tr className="bg-blue-900 text-white text-left">
            <th className="px-2 py-1">Date</th><th className="px-2 py-1">Libellé</th>
            <th className="px-2 py-1 text-right">Débit</th><th className="px-2 py-1 text-right">Crédit</th><th className="px-2 py-1 text-right">Solde</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-slate-100">
            <td className="px-2 py-[3px]">{r.date}</td><td className="px-2 py-[3px]">{r.lib}</td>
            <td className="px-2 py-[3px] text-right text-red-600">{r.debit ? f(r.debit) : ''}</td>
            <td className="px-2 py-[3px] text-right text-emerald-700">{r.credit ? f(r.credit) : ''}</td>
            <td className="px-2 py-[3px] text-right font-medium">{f(r.bal)}</td></tr>)}</tbody>
        </table>
        <div className="text-[8px] text-slate-400 mt-3">Sauf erreur ou omission. Toute réclamation dans un délai de 30 jours.</div>
      </div>
    </Document>
  );
}

// ─────────────────── 3. FACTURE EN ARABE (RTL, police Noto) ───────────────────
function ArabicInvoice() {
  const items = [['تطوير تطبيق ويب', 1, 1_200_000], ['تصميم واجهة المستخدم', 1, 450_000], ['تكامل واجهة الدفع', 1, 350_000], ['تدريب الفريق', 3, 75_000]];
  const total = items.reduce((s, it) => s + (it[1] as number) * (it[2] as number), 0);
  return (
    <Document format="A4" margin="14mm" lang="ar">
      <div dir="rtl" style={{ fontFamily: "'Noto Sans Arabic', 'Noto Sans', sans-serif", fontSize: '12px' }} className="text-slate-800">
        <div className="flex justify-between items-start border-b-2 border-amber-600 pb-3">
          <div className="text-right"><div className="text-xl font-bold text-amber-700">فاتورة</div><div className="text-sm text-slate-500">رقم INV-2026-0142 · ٧ يوليو ٢٠٢٦</div></div>
          <div className="text-left"><div className="text-lg font-bold">شركة أفيبلوس</div><div className="text-sm text-slate-500">واغادوغو · بوركينا فاسو</div></div>
        </div>
        <div className="my-4 text-sm">إلى : <span className="font-semibold">متجر ديالو</span> — بوبو ديولاسو</div>
        <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
          <thead><tr className="bg-amber-600 text-white"><th className="px-3 py-2 text-right">الوصف</th><th className="px-3 py-2 text-center">الكمية</th><th className="px-3 py-2 text-left">السعر</th><th className="px-3 py-2 text-left">المبلغ</th></tr></thead>
          <tbody>{items.map((it, i) => <tr key={i} className="border-b border-slate-100">
            <td className="px-3 py-2 text-right">{it[0]}</td><td className="px-3 py-2 text-center">{it[1]}</td>
            <td className="px-3 py-2 text-left"><Num n={it[2] as number} /></td><td className="px-3 py-2 text-left"><Num n={(it[1] as number) * (it[2] as number)} /></td></tr>)}</tbody>
        </table>
        <div className="flex justify-start mt-4"><div className="w-64 flex justify-between font-bold text-amber-700 text-lg border-t-2 border-amber-600 pt-2"><span>المجموع</span><span><Num n={total} suffix="FCFA" /></span></div></div>
        <div className="text-xs text-slate-400 mt-6 pt-2 border-t text-right">شكرا لثقتكم — أفيبلوس</div>
      </div>
    </Document>
  );
}

const apiKey = process.env.PDFFORGE_KEY || readFileSync('/tmp/pf_key.txt', 'utf-8').trim();
const forge = new PDFForge({ apiKey, baseURL: process.env.PDFFORGE_URL || 'https://api.pdf-forge.dev' });
const { writeFileSync } = await import('node:fs');

const suite: [string, React.ReactElement][] = [
  ['payslip', <Payslip />],
  ['bankstatement', <BankStatement />],
  ['arabic', <ArabicInvoice />],
];
for (const [name, el] of suite) {
  const t0 = Date.now();
  const pdf = await forge.fromJSX(el, {});
  writeFileSync(`/tmp/test_${name}.pdf`, pdf.buffer);
  console.log(`✅ ${name.padEnd(14)} ${pdf.pages}p · ${pdf.buffer.length} o · ${Date.now() - t0}ms`);
}
