// ── Page formats ──

export type PageFormat = 'A4' | 'A5' | 'A3' | 'Letter' | 'Legal' | 'Tabloid';

export type PageBreakMode = 'smart' | 'native' | 'none';

// ── PDF Options (maps to engine.PDFOptions in Go) ──

export interface PDFOptions {
  format?: PageFormat;
  width?: string;
  height?: string;
  landscape?: boolean;
  marginTop?: string;
  marginBottom?: string;
  marginLeft?: string;
  marginRight?: string;
  printBackground?: boolean;
  scale?: number;
  preferCssPageSize?: boolean;
}

// ── Generation options ──

export interface GenerateHTMLOptions extends PDFOptions {
  tailwind?: boolean;
  pageBreaks?: PageBreakMode;
  css?: string;
  cssUrl?: string;
  fonts?: string[];
  header?: string;
  footer?: string;
  watermark?: string;
  password?: string;
  webhook?: string;
  async?: boolean;
}

export interface GenerateURLOptions extends PDFOptions {
  header?: string;
  footer?: string;
}

// ── Results ──

export interface PDFResult {
  buffer: Uint8Array;
  pages: number;
  size: number;
  duration: number;
}

export interface AsyncResult {
  jobId: string;
  status: 'processing';
  message: string;
}

export interface SplitResult {
  pages: Uint8Array[];
  pageCount: number;
}

// ── Templates ──

export interface Template {
  id: string;
  name: string;
  slug: string;
  description?: string;
  html: string;
  css?: string;
  schema: Record<string, unknown>;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CreateTemplateParams {
  name: string;
  slug?: string;
  description?: string;
  html: string;
  css?: string;
  schema?: Record<string, unknown>;
}

export interface UpdateTemplateParams {
  name?: string;
  description?: string;
  html?: string;
  css?: string;
  schema?: Record<string, unknown>;
}

// ── Perception layer (/v1/pdf/perceive) ──

export interface PerceiveOptions {
  detail?: 'summary' | 'full';
  ocr?: 'auto' | 'off' | 'force';
  /** 1-based page filter */
  pages?: number[];
}

/** [x, y, w, h] normalized 0..1, origin top-left — the frame redact/annotate accept. */
export type BBox = [number, number, number, number];

export interface PerceiveElement {
  id: string;
  text: string;
  bbox: BBox;
  font?: string;
  size?: number;
  color?: string;
  /** OCR spans: sampled background colour (mask colour for redraw edits). */
  bg?: string;
  semantic?: string;
  source: 'text' | 'ocr';
  confidence: number;
  member_ids?: string[];
  watermark?: boolean;
}

export interface PerceiveRegion {
  label: string;
  bbox: BBox;
  element_ids: string[];
}

export interface PerceiveLine {
  bbox: BBox;
  axis: 'h' | 'v';
  stroke?: string;
}

export interface PerceiveCheckbox {
  bbox: BBox;
}

export interface PerceivePage {
  page: number; // 1-based
  width: number; // PDF points
  height: number; // PDF points
  source: 'text' | 'ocr' | 'mixed' | 'empty';
  regions: PerceiveRegion[];
  elements: PerceiveElement[];
  /** detail:"full" only */
  lines?: PerceiveLine[];
  images?: { bbox: BBox }[];
  checkboxes?: PerceiveCheckbox[];
}

export interface PerceiveResult {
  summary: string;
  page_count: number;
  coords: string;
  pages: PerceivePage[];
}

// ── PDF toolkit (/v1/pdf/*) ──

export interface TextEdit {
  /** Element id from perceive/extract-text ("0:12" or "0:ocr:3"). */
  id: string;
  text?: string;
  color?: string;
  /** New font size in points. */
  size?: number;
  dx?: number;
  dy?: number;
  delete?: boolean;
  duplicate?: boolean;
  /** Echo the perceived element's member_ids: the API blanks merged fragments. */
  member_ids?: string[];
  /** OCR / mask-and-redraw edit: geometry in PDF points (bottom-left origin). */
  ocr?: boolean;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  bg?: string;
  font?: string;
}

export interface RedactRegion {
  page: number; // 1-based
  x: number; // normalized 0..1, origin top-left
  y: number;
  width: number;
  height: number;
}

/** Editor "layer 2" object burned by /v1/pdf/annotate (text, image, rect, stamp…).
 *  Coordinates are normalized 0..1, origin top-left; page is 1-based. */
export type AnnotateObject = { type: string; page: number } & Record<string, unknown>;

export interface PageImage {
  page: number;
  width: number;
  height: number;
  png: Uint8Array;
}

export interface ToImageResult {
  pages: PageImage[];
  pageCount: number;
}

export interface Replacement {
  old: string;
  new: string;
}

// ── PDF templates (imported PDF + {{variables}}) ──

export interface PDFTemplateVariable {
  name: string;
  span_id: string;
  source?: 'text' | 'ocr';
  default?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  bg?: string;
  color?: string;
  size?: number;
  font?: string;
  member_ids?: string[];
  kind?: 'table';
  columns?: string[];
  rows?: unknown[][];
}

export interface PDFTemplateInfo {
  id: string;
  name: string;
  slug: string;
  variables: PDFTemplateVariable[];
  page_count: number;
  size_bytes: number;
  updated_at: string;
}

// ── Jobs ──

export interface Job {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_at: string;
  completed_at?: string;
  error?: string;
}

// ── Config ──

export interface PDFForgeConfig {
  apiKey: string;
  baseURL?: string;
  timeout?: number;
  retries?: number;
  fetch?: typeof fetch;
}
