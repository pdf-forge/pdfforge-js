// React client with fromJSX()
export { PDFForge, PDFForgeReact } from './client.js';
export type { FromJSXOptions } from './client.js';

// Standalone render() — JSX → self-contained HTML (react-email pattern for PDF)
export { render } from './render.js';
export type { RenderOptions } from './render.js';

// Components
export {
  Document,
  PageBreak,
  NoBreak,
  QRCode,
  Barcode,
  Header,
  Footer,
  Table,
  Chart,
  Totals,
} from './components.js';
export type {
  DocumentProps,
  NoBreakProps,
  QRCodeProps,
  BarcodeProps,
  BarcodeType,
  RunningProps,
  TableProps,
  ChartType,
  ChartDataPoint,
  ChartProps,
  TotalsProps,
} from './components.js';

// Re-export everything from core for convenience
export {
  PDFForgeError,
  SDK_VERSION,
} from '@pdfforge/core';

export type {
  PDFForgeConfig,
  PageFormat,
  PageBreakMode,
  PDFOptions,
  GenerateHTMLOptions,
  GenerateURLOptions,
  PDFResult,
  AsyncResult,
  SplitResult,
  Template,
  CreateTemplateParams,
  UpdateTemplateParams,
  Job,
} from '@pdfforge/core';
