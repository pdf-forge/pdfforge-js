import type { ReactNode } from 'react';
import type { PageFormat } from '@pdfforge/core';

// ── Format sizes (mm) ──

const FORMAT_SIZES: Record<string, [number, number]> = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  Letter: [216, 279],
  Legal: [216, 356],
  Tabloid: [279, 432],
};

// ── <Document> ──

export interface DocumentProps {
  children: ReactNode;
  /** Page format. Sets @page { size }. Default: A4 */
  format?: PageFormat;
  /** Custom width (e.g. "210mm"). Overrides format. */
  width?: string;
  /** Custom height (e.g. "297mm"). Overrides format. */
  height?: string;
  /** Landscape orientation. Swaps width/height. */
  landscape?: boolean;
  /** Page margin shorthand (e.g. "2cm", "1in"). Default: "2cm" */
  margin?: string;
  marginTop?: string;
  marginBottom?: string;
  marginLeft?: string;
  marginRight?: string;
  /**
   * Raw CSS string(s) to inject in `<head>`.
   * Use for globals.css (shadcn), custom fonts, resets, etc.
   *
   * @example
   * ```tsx
   * import globalsCss from './globals.css?raw';
   * <Document css={globalsCss}>...</Document>
   * ```
   */
  css?: string | string[];
  /** Additional class on the <body> element. */
  className?: string;
  /** Language attribute on <html>. Default: "en" */
  lang?: string;
}

/**
 * Wraps content in a full HTML document with @page CSS rules.
 * Use this as the root element in `forge.fromJSX()`.
 *
 * The API auto-detects `@page` and tells Chrome to respect
 * CSS page size/margins (preferCssPageSize).
 *
 * @example
 * ```tsx
 * const pdf = await forge.fromJSX(
 *   <Document format="A4" margin="2cm" css={globalsCss}>
 *     <MyInvoice data={data} />
 *   </Document>
 * );
 * ```
 */
export function Document({
  children,
  format = 'A4',
  width,
  height,
  landscape = false,
  margin = '2cm',
  marginTop,
  marginBottom,
  marginLeft,
  marginRight,
  css,
  className,
  lang = 'en',
}: DocumentProps) {
  let w: string;
  let h: string;

  if (width && height) {
    w = width;
    h = height;
  } else {
    const dims = FORMAT_SIZES[format] || FORMAT_SIZES.A4;
    w = `${dims[0]}mm`;
    h = `${dims[1]}mm`;
  }

  if (landscape) {
    [w, h] = [h, w];
  }

  const mt = marginTop || margin;
  const mb = marginBottom || margin;
  const ml = marginLeft || margin;
  const mr = marginRight || margin;

  const cssArray = css ? (Array.isArray(css) ? css : [css]) : [];
  const allCSS = [
    `@page { size: ${w} ${h}; margin: ${mt} ${mr} ${mb} ${ml}; }`,
    `*, *::before, *::after { box-sizing: border-box; }`,
    `body { margin: 0; }`,
    ...cssArray,
  ].join('\n');

  return (
    <html lang={lang}>
      <head>
        <meta charSet="UTF-8" />
        <style dangerouslySetInnerHTML={{ __html: allCSS }} />
      </head>
      <body className={className}>
        {children}
      </body>
    </html>
  );
}

// ── <PageBreak /> ──

/**
 * Forces a page break at this position.
 *
 * @example
 * ```tsx
 * <Document>
 *   <InvoicePage1 />
 *   <PageBreak />
 *   <InvoicePage2 />
 * </Document>
 * ```
 */
export function PageBreak() {
  return (
    <div
      style={{
        pageBreakBefore: 'always',
        breakBefore: 'page',
        height: 0,
        overflow: 'hidden',
      }}
    />
  );
}

// ── <NoBreak> ──

export interface NoBreakProps {
  children: ReactNode;
  /** Additional class on the wrapper div. */
  className?: string;
}

/**
 * Prevents content from being split across pages.
 * Use for custom blocks that Smart Breaks can't auto-detect.
 *
 * @example
 * ```tsx
 * <NoBreak>
 *   <div className="my-custom-card">
 *     <h3>Title</h3>
 *     <p>This block stays together on one page.</p>
 *   </div>
 * </NoBreak>
 * ```
 */
export function NoBreak({ children, className }: NoBreakProps) {
  return (
    <div
      className={className}
      style={{
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
      }}
    >
      {children}
    </div>
  );
}

// ── helpers ──

/** Escape a value so it is safe inside a double-quoted HTML attribute. */
function attr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ── <QRCode /> ──

export interface QRCodeProps {
  /** The content encoded in the QR (URL, text, verification link…). */
  value: string;
  /** Rendered size in px (square). Default: 120 */
  size?: number;
  className?: string;
}

/**
 * A QR code. Compiles to a marker (`<img data-pf-qr="…">`) that the engine turns
 * into a real, offline-generated QR image after variable resolution.
 *
 * @example
 * ```tsx
 * <QRCode value="https://acme.co/verify/inv-042" size={140} />
 * ```
 */
export function QRCode({ value, size = 120, className }: QRCodeProps) {
  return (
    <img
      data-pf-qr={value}
      alt=""
      width={size}
      height={size}
      className={className}
      style={{ width: size, height: size }}
    />
  );
}

// ── <Barcode /> ──

export type BarcodeType = 'code128' | 'code39' | 'ean13' | 'ean8' | 'upca' | 'qr';

export interface BarcodeProps {
  /** The content encoded in the barcode. */
  value: string;
  /** Symbology. Default: "code128" */
  type?: BarcodeType;
  /** Print the human-readable value under the bars. Default: true */
  showText?: boolean;
  /** Rendered height in px. Default: 60 */
  height?: number;
  className?: string;
}

/**
 * A barcode. Compiles to the ordered marker the engine expects
 * (`<img data-pf-barcode data-pf-barcode-type data-pf-barcode-text>`).
 * Emitted as raw markup so the attribute order the engine parses is guaranteed.
 *
 * @example
 * ```tsx
 * <Barcode value="978020137962" type="ean13" />
 * ```
 */
export function Barcode({
  value,
  type = 'code128',
  showText = true,
  height = 60,
  className,
}: BarcodeProps) {
  const cls = className ? ` class="${attr(className)}"` : '';
  const img =
    `<img data-pf-barcode="${attr(value)}" data-pf-barcode-type="${attr(type)}" ` +
    `data-pf-barcode-text="${showText ? '1' : '0'}" style="height:${height}px"${cls} />`;
  return <span dangerouslySetInnerHTML={{ __html: img }} />;
}

// ── <Header> / <Footer> ──

export interface RunningProps {
  children: ReactNode;
  className?: string;
}

/**
 * A running header repeated in the top margin of every page.
 * Declared once; the engine lifts it out and paints it on each page.
 *
 * @example
 * ```tsx
 * <Header className="text-xs text-gray-400">ACME Inc. — Invoice</Header>
 * ```
 */
export function Header({ children, className }: RunningProps) {
  // The styling lives on an INNER div: the engine keeps only the inner markup
  // when it lifts the band into the page margin, so `className` (flex, sizes…)
  // must survive on a child, not on the <header> itself.
  return (
    <header data-pf-header="">
      <div className={className}>{children}</div>
    </header>
  );
}

/**
 * A running footer repeated in the bottom margin of every page.
 *
 * @example
 * ```tsx
 * <Footer className="text-xs text-gray-400">Thank you for your business</Footer>
 * ```
 */
export function Footer({ children, className }: RunningProps) {
  // See <Header>: the class must live on an inner div to survive extraction.
  return (
    <footer data-pf-footer="">
      <div className={className}>{children}</div>
    </footer>
  );
}

// ── <Table> ──

export interface TableProps {
  children: ReactNode;
  className?: string;
}

/**
 * A full-width table. Thin wrapper over `<table>` — write `<thead>/<tbody>`
 * inside as usual. The engine's Smart Page Breaks handle it: the `<thead>`
 * repeats on every page and rows are never split mid-height.
 *
 * @example
 * ```tsx
 * <Table className="text-sm">
 *   <thead><tr><th>Item</th><th>Total</th></tr></thead>
 *   <tbody>{items.map(i => <tr key={i.id}><td>{i.name}</td><td>{i.total}</td></tr>)}</tbody>
 * </Table>
 * ```
 */
export function Table({ children, className }: TableProps) {
  return (
    <table className={className} style={{ borderCollapse: 'collapse', width: '100%' }}>
      {children}
    </table>
  );
}

// ── <Chart /> ──

/** UTF-8-safe base64 of a string, in both Node and the browser. */
function b64(s: string): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(s, 'utf-8').toString('base64');
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin);
}

export type ChartType = 'bar' | 'line' | 'pie' | 'donut' | 'area' | 'hbar';

export interface ChartDataPoint {
  /** X-axis label / slice name. */
  label: string;
  /** A single value, or an array for multi-series (pair with `series`). */
  value: number | number[];
  /** Per-point colour (bar/pie/donut). Empty ⇒ palette. */
  color?: string;
}

export interface ChartProps {
  /** bar (default) · line · pie · donut · area · hbar */
  type?: ChartType;
  data: ChartDataPoint[];
  title?: string;
  /** Height in px. Default: 200 */
  height?: number;
  /** Colour palette (hex). Falls back to the brand palette. */
  palette?: string[];
  /** Show a legend (pie/donut/multi-series). */
  legend?: boolean;
  /** Print the value on each bar / point. */
  valueLabels?: boolean;
  /** Series names → enables multi-series mode (each `value` must be an array). */
  series?: string[];
  /** Stacked bars (multi-series only). */
  stacked?: boolean;
  className?: string;
}

/**
 * A vector chart rendered server-side to crisp, print-quality SVG (never a
 * rasterised canvas). Compiles to the engine's chart marker. Six types, single
 * or multi-series.
 *
 * @example
 * ```tsx
 * <Chart type="bar" data={[{ label: 'Jan', value: 30 }, { label: 'Feb', value: 52 }]} />
 * // multi-series
 * <Chart type="line" series={['2024', '2025']}
 *   data={[{ label: 'Q1', value: [10, 14] }, { label: 'Q2', value: [12, 20] }]} />
 * ```
 */
export function Chart({
  type = 'bar',
  data,
  title,
  height = 200,
  palette,
  legend,
  valueLabels,
  series,
  stacked,
  className,
}: ChartProps) {
  const cfg: Record<string, unknown> = { type, height };
  if (title) cfg.title = title;
  if (palette) cfg.palette = palette;
  if (legend) cfg.legend = true;
  if (valueLabels) cfg.valueLabels = true;
  if (series && series.length) cfg.series = series;
  if (stacked) cfg.stacked = true;

  const points = data
    .map((p) => {
      const v = Array.isArray(p.value) ? p.value.join('|') : String(p.value);
      const color = p.color ? ` data-c="${attr(p.color)}"` : '';
      return `<i data-l="${attr(p.label)}" data-v="${attr(v)}"${color}></i>`;
    })
    .join('');

  return (
    <div
      className={className}
      data-pf-chart={b64(JSON.stringify(cfg))}
      dangerouslySetInnerHTML={{ __html: points }}
    />
  );
}

// ── <Totals /> ──

export interface TotalsProps {
  /** The line amounts to sum into the subtotal. */
  items: number[];
  /** Currency suffix (e.g. "FCFA", "€"). Default: "FCFA" */
  currency?: string;
  subtotalLabel?: string;
  /** Flat discount amount (subtracted before tax). */
  discount?: number;
  discountLabel?: string;
  /** Tax rate in percent (e.g. 18 for 18%). */
  taxRate?: number;
  taxLabel?: string;
  totalLabel?: string;
  className?: string;
}

/**
 * A totals table (subtotal → optional discount → optional tax → total). You pass
 * the line amounts; the engine sums them and computes the rest, so the maths
 * always matches. Compiles to the engine's totals marker.
 *
 * @example
 * ```tsx
 * <Totals items={lineTotals} currency="FCFA" taxRate={18} />
 * ```
 */
export function Totals({
  items,
  currency = 'FCFA',
  subtotalLabel,
  discount,
  discountLabel,
  taxRate,
  taxLabel,
  totalLabel,
  className,
}: TotalsProps) {
  const cfg: Record<string, unknown> = { currency };
  if (subtotalLabel) cfg.subtotalLabel = subtotalLabel;
  if (discount != null) cfg.discount = discount;
  if (discountLabel) cfg.discountLabel = discountLabel;
  if (taxRate != null) cfg.taxRate = taxRate;
  if (taxLabel) cfg.taxLabel = taxLabel;
  if (totalLabel) cfg.totalLabel = totalLabel;

  const values = items.map((v) => `<i data-v="${attr(String(v))}"></i>`).join('');

  return (
    <div
      className={className}
      data-pf-totals={b64(JSON.stringify(cfg))}
      dangerouslySetInnerHTML={{ __html: values }}
    />
  );
}
