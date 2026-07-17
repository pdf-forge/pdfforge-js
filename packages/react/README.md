# @pdfforge/react

**From code to PDF. Five lines, zero headaches.**

Generate pixel-perfect PDFs from React components — invoices, reports, certificates, contracts. Write your document as JSX with Tailwind, and pdfforge renders it with a managed headless Chrome. No Puppeteer to babysit, no 1.5 GB Docker image, no page-breaks cut in half.

```tsx
import { PDFForge } from '@pdfforge/react';

const forge = new PDFForge(process.env.PDFFORGE_KEY!);

// Your React component → a PDF. That's it.
const pdf = await forge.fromJSX(<Invoice order={order} />);
```

## Why

Rendering PDFs from HTML in production is painful: Puppeteer eats memory and OOM-crashes, `wkhtmltopdf` is abandonware with no modern CSS, and Tailwind's JIT won't run in a static file. pdfforge takes your **already-written** components and returns a faithful PDF — and it gets the hard parts right:

- **Smart page breaks** — tables never split mid-row, `<thead>` repeats on every page, no phantom blank pages.
- **Tailwind, compiled locally** — `fromJSX` compiles the exact CSS your markup uses (your `tailwind.config`, arbitrary values, plugins) and inlines it, so the PDF looks like your app.
- **Vector charts** — `<Chart>` renders crisp print-quality SVG, not a rasterised canvas.
- **You maintain nothing** — no Chromium fleet, no cold starts, no security patch treadmill.

## Install

```bash
npm i @pdfforge/react
# peer deps you already have in a React app:
#   react, react-dom
# optional, for local Tailwind compilation:
#   tailwindcss, postcss
```

Get an API key at [pdf-forge.dev](https://pdf-forge.dev).

## Quick start

```tsx
import { PDFForge, Document, Table, QRCode, Totals } from '@pdfforge/react';

const forge = new PDFForge(process.env.PDFFORGE_KEY!);

function Invoice({ items }) {
  return (
    <Document format="A4" margin="1.6cm">
      <h1 className="text-2xl font-bold text-indigo-700">Invoice</h1>
      <Table className="mt-4 text-sm">
        <thead>…</thead>
        <tbody>{items.map(i => <tr key={i.id}>…</tr>)}</tbody>
      </Table>
      <Totals items={items.map(i => i.total)} currency="FCFA" taxRate={18} />
    </Document>
  );
}

const { buffer } = await forge.fromJSX(<Invoice items={items} />);
fs.writeFileSync('invoice.pdf', buffer);
```

## Rendering to HTML (react-email style)

`render()` turns a JSX element into a self-contained HTML string (Tailwind inlined) — handy for previews, snapshots, or sending it yourself:

```tsx
import { render } from '@pdfforge/react';

const html = await render(<Invoice items={items} />);
// inspect it, store it, or: forge.html(html, { tailwind: false })
```

## Components

Every component compiles to plain HTML the pdfforge engine understands — so a marker like `<QRCode>` becomes a real, scannable QR after rendering. No engine changes needed.

| Component | What it does |
|---|---|
| `<Document>` | Root wrapper — sets page format (`A4`/`A5`/`Letter`…), margins, custom CSS. |
| `<PageBreak />` | Force a page break. |
| `<NoBreak>` | Keep a block together (never split across pages). |
| `<Header>` / `<Footer>` | Running header/footer, repeated in every page margin. Styled with your Tailwind. |
| `<Table>` | Full-width table with smart page breaks (repeating `<thead>`, no split rows). |
| `<QRCode>` | A real QR code from any value. |
| `<Barcode>` | Code128 / EAN-13 / … barcode. |
| `<Chart>` | Vector SVG chart — `bar`, `line`, `pie`, `donut`, `area`, `hbar`; single or multi-series. |
| `<Totals>` | Subtotal → discount → tax → total. You pass the line amounts; the engine does the math. |

### Charts

```tsx
<Chart type="bar" data={[{ label: 'Jan', value: 320 }, { label: 'Feb', value: 410 }]} valueLabels />

<Chart type="donut" legend data={[
  { label: 'Subscriptions', value: 1450, color: '#6366f1' },
  { label: 'Services', value: 980, color: '#22c55e' },
]} />

// multi-series
<Chart type="line" series={['2024', '2025']} data={[
  { label: 'Q1', value: [10, 14] },
  { label: 'Q2', value: [12, 20] },
]} />
```

### Totals

```tsx
<Totals items={[630000, 480000, 240000]} currency="FCFA" taxRate={18} totalLabel="Total TTC" />
```

## API

### `new PDFForge(apiKey | config)`
```ts
new PDFForge('pf_live_xxx')
new PDFForge({ apiKey: 'pf_live_xxx', baseURL: 'https://api.pdf-forge.dev' })
```

### `forge.fromJSX(element, options?) → Promise<PDFResult>`
Render a JSX element to a PDF. Compiles Tailwind locally when `tailwindcss`/`postcss` are installed; otherwise falls back to the API's base utilities.

```ts
await forge.fromJSX(<Invoice />, {
  format: 'A4',
  compileTailwind: true,          // default when tailwind is installed
  tailwindConfig: myTailwindConfig,
});
```

`PDFResult` → `{ buffer: Uint8Array }`.

Also available from the core client: `forge.html()`, `forge.url()`, `forge.template()`, `forge.merge()`, `forge.split()`, and `forge.jobs.waitFor()` for async generation.

## Examples

Runnable examples in [`examples/`](./examples):

- [`invoice.tsx`](./examples/invoice.tsx) — invoice with a running header/footer, QR, table and totals.
- [`report.tsx`](./examples/report.tsx) — dashboard report with bar + donut charts.

```bash
PDFFORGE_KEY=pf_live_xxx npx tsx examples/report.tsx
```

## License

MIT
