/**
 * Test suite — batch 2: multi-page contract, conference badge, chart report.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { PDFForge, Document, Chart, Barcode, QRCode } from '@pdfforge/react';

// ─────────────────────── 1. CONTRAT (texte au fil, multi-pages) ───────────────────────
function Contract() {
  const articles = [
    ['Article 1 — Objet', 'Le présent contrat a pour objet la fourniture de services de développement logiciel par le Prestataire au Client, selon les spécifications convenues dans l\'annexe technique. Le Prestataire s\'engage à réaliser les prestations avec le soin et la diligence attendus d\'un professionnel de sa spécialité.'],
    ['Article 2 — Durée', 'Le contrat est conclu pour une durée de douze (12) mois à compter de sa signature. Il pourra être renouvelé par tacite reconduction pour des périodes successives de même durée, sauf dénonciation par l\'une des parties moyennant un préavis de trois (3) mois.'],
    ['Article 3 — Prix et modalités de paiement', 'En contrepartie des prestations, le Client versera au Prestataire la somme de deux millions cinq cent mille (2 500 000) francs CFA hors taxes. Le paiement s\'effectuera en trois échéances : 40% à la commande, 30% à mi-parcours, 30% à la livraison. Tout retard de paiement entraînera des pénalités au taux légal en vigueur.'],
    ['Article 4 — Obligations du Prestataire', 'Le Prestataire s\'engage à respecter les délais convenus, à maintenir la confidentialité des informations du Client, et à livrer un travail conforme aux règles de l\'art. Il garantit disposer des compétences et moyens nécessaires à la bonne exécution des prestations.'],
    ['Article 5 — Obligations du Client', 'Le Client s\'engage à fournir toutes les informations et accès nécessaires à la réalisation des prestations, à désigner un interlocuteur unique, et à régler les sommes dues aux échéances convenues.'],
    ['Article 6 — Propriété intellectuelle', 'Les livrables réalisés dans le cadre du présent contrat deviennent la propriété exclusive du Client après paiement intégral. Le Prestataire conserve la propriété de ses outils, méthodes et savoir-faire antérieurs.'],
    ['Article 7 — Confidentialité', 'Chaque partie s\'engage à ne pas divulguer les informations confidentielles de l\'autre partie pendant la durée du contrat et cinq (5) ans après son terme. Cette obligation survit à la résiliation du contrat pour quelque cause que ce soit.'],
    ['Article 8 — Résiliation', 'En cas de manquement grave de l\'une des parties à ses obligations, l\'autre partie pourra résilier le contrat de plein droit, après mise en demeure restée sans effet pendant trente (30) jours. La résiliation n\'affecte pas les droits acquis avant sa prise d\'effet.'],
    ['Article 9 — Force majeure', 'Aucune partie ne pourra être tenue responsable d\'un manquement à ses obligations résultant d\'un cas de force majeure au sens de la jurisprudence. La partie affectée en informera l\'autre dans les meilleurs délais.'],
    ['Article 10 — Litiges', 'Le présent contrat est régi par le droit burkinabè. Tout litige relatif à son interprétation ou son exécution sera soumis, à défaut d\'accord amiable, à la compétence exclusive des tribunaux de Ouagadougou.'],
  ];
  return (
    <Document format="A4" margin="18mm" lang="fr">
      <div style={{ fontFamily: "'Inter Variable', Inter, sans-serif", fontSize: '11px', lineHeight: 1.5 }} className="text-slate-800">
        <div className="text-center mb-6">
          <div className="text-2xl font-bold text-slate-900">CONTRAT DE PRESTATION DE SERVICES</div>
          <div className="text-sm text-slate-500 mt-1">Réf. CTR-2026-0042 · Ouagadougou, le 7 juillet 2026</div>
        </div>
        <div className="mb-5 text-sm">
          <p className="mb-2"><span className="font-semibold">ENTRE LES SOUSSIGNÉS :</span></p>
          <p className="mb-1"><span className="font-semibold">AVEPLUS SARL</span>, société au capital de 5 000 000 FCFA, IFU 00084440Y, sise à Ouagadougou, représentée par son Gérant — ci-après « le Prestataire »,</p>
          <p><span className="font-semibold">ET la Boutique Diallo</span>, IFU 00099887Z, sise à Bobo-Dioulasso — ci-après « le Client ».</p>
        </div>
        {articles.map(([title, body], i) => (
          <div key={i} className="mb-4" style={{ breakInside: 'avoid' }}>
            <div className="font-semibold text-slate-900 mb-1">{title}</div>
            <p className="text-justify">{body}</p>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-12 mt-10" style={{ breakInside: 'avoid' }}>
          <div><div className="text-sm font-semibold mb-10">Le Prestataire</div><div className="border-t border-slate-400 pt-1 text-xs text-slate-500">AVEPLUS SARL — D. Sawadogo</div></div>
          <div><div className="text-sm font-semibold mb-10">Le Client</div><div className="border-t border-slate-400 pt-1 text-xs text-slate-500">Boutique Diallo</div></div>
        </div>
      </div>
    </Document>
  );
}

// ─────────────────────── 2. BADGE (format carte, code-barres) ───────────────────────
function Badge() {
  return (
    <Document width="100mm" height="150mm" margin="0" lang="fr">
      <div style={{ fontFamily: "'Inter Variable', Inter, sans-serif" }} className="h-full flex flex-col">
        <div className="bg-indigo-600 text-white px-5 py-4 text-center">
          <div className="text-xs uppercase tracking-widest opacity-80">DevFest Ouaga 2026</div>
          <div className="text-lg font-bold mt-1">Conférence Tech</div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-5 text-center">
          <div className="w-24 h-24 rounded-full bg-slate-200 flex items-center justify-center text-3xl font-bold text-slate-400 mb-3">IO</div>
          <div className="text-2xl font-bold text-slate-900">Ibrahim OUÉDRAOGO</div>
          <div className="text-sm text-slate-500 mt-1">Développeur · AVEPLUS SARL</div>
          <div className="mt-3 inline-block bg-amber-100 text-amber-800 text-xs font-semibold px-3 py-1 rounded-full">SPEAKER</div>
        </div>
        <div className="px-5 pb-4 flex flex-col items-center">
          <Barcode value="DVF2026-0042-IO" type="code128" height={44} />
          <div className="text-[9px] text-slate-400 mt-2">badge.devfest.bf/0042</div>
        </div>
      </div>
    </Document>
  );
}

// ─────────────────────── 3. RAPPORT À GRAPHIQUES (SVG) ───────────────────────
function ChartReport() {
  return (
    <Document format="A4" margin="16mm" lang="fr">
      <div style={{ fontFamily: "'Inter Variable', Inter, sans-serif" }} className="text-slate-800">
        <div className="border-b-2 border-slate-800 pb-2 mb-5">
          <div className="text-2xl font-bold">Rapport d'activité — S1 2026</div>
          <div className="text-sm text-slate-500">AVEPLUS SARL · Généré le 7 juillet 2026</div>
        </div>
        <div className="grid grid-cols-2 gap-6">
          <div><div className="text-sm font-semibold mb-2">Chiffre d'affaires mensuel (FCFA)</div>
            <Chart type="bar" height={160} valueLabels data={[
              { label: 'Jan', value: 1_200_000 }, { label: 'Fév', value: 1_450_000 }, { label: 'Mar', value: 1_100_000 },
              { label: 'Avr', value: 1_800_000 }, { label: 'Mai', value: 2_100_000 }, { label: 'Jun', value: 2_400_000 }]} />
          </div>
          <div><div className="text-sm font-semibold mb-2">Répartition par service</div>
            <Chart type="donut" height={160} legend data={[
              { label: 'Dév. web', value: 45 }, { label: 'UI/UX', value: 25 }, { label: 'API', value: 18 }, { label: 'Support', value: 12 }]} />
          </div>
          <div><div className="text-sm font-semibold mb-2">Évolution clients vs objectif</div>
            <Chart type="line" height={160} legend series={['Réel', 'Objectif']} data={[
              { label: 'Jan', value: [12, 10] }, { label: 'Fév', value: [15, 14] }, { label: 'Mar', value: [14, 18] },
              { label: 'Avr', value: [22, 22] }, { label: 'Mai', value: [28, 26] }, { label: 'Jun', value: [35, 30] }]} />
          </div>
          <div><div className="text-sm font-semibold mb-2">Satisfaction par trimestre (%)</div>
            <Chart type="hbar" height={160} valueLabels data={[
              { label: 'T1', value: 78 }, { label: 'T2', value: 85 }, { label: 'T3', value: 91 }, { label: 'T4', value: 88 }]} />
          </div>
        </div>
        <div className="mt-6 text-sm text-slate-600 text-justify">
          Le premier semestre 2026 affiche une croissance soutenue du chiffre d'affaires (+100% entre janvier et juin),
          portée principalement par l'activité de développement web. La satisfaction client progresse trimestre après
          trimestre, atteignant un pic de 91% au T3.
        </div>
      </div>
    </Document>
  );
}

const apiKey = process.env.PDFFORGE_KEY || readFileSync('/tmp/pf_key.txt', 'utf-8').trim();
const forge = new PDFForge({ apiKey, baseURL: process.env.PDFFORGE_URL || 'https://api.pdf-forge.dev' });
const { writeFileSync } = await import('node:fs');

const suite: [string, React.ReactElement][] = [
  ['contract', <Contract />],
  ['badge', <Badge />],
  ['chartreport', <ChartReport />],
];
for (const [name, el] of suite) {
  const t0 = Date.now();
  const pdf = await forge.fromJSX(el, {});
  writeFileSync(`/tmp/test_${name}.pdf`, pdf.buffer);
  console.log(`✅ ${name.padEnd(14)} ${pdf.pages}p · ${pdf.buffer.length} o · ${Date.now() - t0}ms`);
}
