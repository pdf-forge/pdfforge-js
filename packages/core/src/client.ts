import type {
  PDFForgeConfig,
  PDFOptions,
  PDFResult,
  AsyncResult,
  SplitResult,
  GenerateHTMLOptions,
  GenerateURLOptions,
  Template,
  CreateTemplateParams,
  UpdateTemplateParams,
  Job,
  PerceiveOptions,
  PerceiveResult,
  TextEdit,
  RedactRegion,
  AnnotateObject,
  ToImageResult,
  Replacement,
  PDFTemplateInfo,
  PDFTemplateVariable,
} from './types.js';
import { PDFForgeError, parseErrorBody } from './errors.js';
import { fetchWithRetry } from './fetch.js';
import { SDK_VERSION } from './version.js';

const DEFAULT_BASE_URL = 'https://api.pdf-forge.dev';
const DEFAULT_TIMEOUT = 60_000;
const DEFAULT_RETRIES = 2;

// PDF options keys — these go nested under "options" in the API body
const PDF_OPTION_KEYS = new Set([
  'format', 'width', 'height', 'landscape',
  'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
  'printBackground', 'scale', 'preferCssPageSize',
]);

export class PDFForge {
  protected readonly apiKey: string;
  protected readonly baseURL: string;
  protected readonly timeout: number;
  protected readonly retries: number;
  protected readonly _fetch: typeof fetch;

  public readonly templates: TemplatesResource;
  public readonly jobs: JobsResource;
  public readonly pdf: PdfResource;
  public readonly pdfTemplates: PDFTemplatesResource;

  constructor(apiKeyOrConfig: string | PDFForgeConfig) {
    const config = typeof apiKeyOrConfig === 'string'
      ? { apiKey: apiKeyOrConfig }
      : apiKeyOrConfig;

    if (!config.apiKey) {
      throw new Error('PDFForge: apiKey is required');
    }
    if (!config.apiKey.startsWith('pf_live_') && !config.apiKey.startsWith('pf_test_')) {
      throw new Error(
        'PDFForge: apiKey must start with "pf_live_" or "pf_test_". '
        + 'Get your key at https://app.pdf-forge.dev/keys',
      );
    }

    this.apiKey = config.apiKey;
    this.baseURL = (config.baseURL || DEFAULT_BASE_URL).replace(/\/$/, '');
    this.timeout = config.timeout ?? DEFAULT_TIMEOUT;
    this.retries = config.retries ?? DEFAULT_RETRIES;
    this._fetch = config.fetch ?? fetch.bind(globalThis);

    this.templates = new TemplatesResource(this);
    this.jobs = new JobsResource(this);
    this.pdf = new PdfResource(this);
    this.pdfTemplates = new PDFTemplatesResource(this);
  }

  // ── Generation methods ──

  async html(html: string, options?: GenerateHTMLOptions): Promise<PDFResult> {
    const body = this.buildHTMLBody(html, options);
    const res = await this.request('POST', '/v1/generate/html', body);

    if (res.status === 202) {
      const json = await res.json() as AsyncResult;
      // Return a PDFResult-like with empty buffer for async
      return { buffer: new Uint8Array(0), pages: 0, size: 0, duration: 0, ...json } as PDFResult;
    }

    const buffer = new Uint8Array(await res.arrayBuffer());
    return this.parsePDFResponse(res, buffer);
  }

  async url(url: string, options?: GenerateURLOptions): Promise<PDFResult> {
    const body: Record<string, unknown> = { url };
    if (options) {
      const { header, footer, ...pdfOpts } = options;
      if (header) body.header = header;
      if (footer) body.footer = footer;
      const opts = this.extractPDFOptions(pdfOpts);
      if (opts) body.options = opts;
    }

    const res = await this.request('POST', '/v1/generate/url', body);
    const buffer = new Uint8Array(await res.arrayBuffer());
    return this.parsePDFResponse(res, buffer);
  }

  async template(
    templateIdOrSlug: string,
    data: Record<string, unknown>,
    options?: PDFOptions,
  ): Promise<PDFResult> {
    const body: Record<string, unknown> = { template: templateIdOrSlug, data };
    const opts = this.extractPDFOptions(options);
    if (opts) body.options = opts;

    const res = await this.request('POST', '/v1/generate/template', body);
    const buffer = new Uint8Array(await res.arrayBuffer());
    return this.parsePDFResponse(res, buffer);
  }

  // ── Operations ──

  async merge(pdfs: Uint8Array[]): Promise<PDFResult> {
    const body = { pdfs: pdfs.map((p) => uint8ToBase64(p)) };
    const res = await this.request('POST', '/v1/merge', body);
    const buffer = new Uint8Array(await res.arrayBuffer());
    return this.parsePDFResponse(res, buffer);
  }

  async split(pdf: Uint8Array): Promise<SplitResult> {
    const body = { pdf: uint8ToBase64(pdf) };
    const res = await this.request('POST', '/v1/split', body);
    const json = await res.json() as { pages: string[]; page_count: number };
    return {
      pages: json.pages.map((b64: string) => base64ToUint8(b64)),
      pageCount: json.page_count,
    };
  }

  // ── Internal ──

  protected async request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Response> {
    const url = `${this.baseURL}${path}`;

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${this.apiKey}`,
      'User-Agent': `pdfforge-node/${SDK_VERSION}`,
    };

    const init: RequestInit = { method, headers };

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    const res = await fetchWithRetry(url, init, {
      retries: this.retries,
      timeout: this.timeout,
      fetchFn: this._fetch,
    });

    if (!res.ok) {
      let errorBody: { error?: string; message?: string; hint?: string };
      try {
        errorBody = await res.json() as typeof errorBody;
      } catch {
        errorBody = { error: 'unknown_error', message: `HTTP ${res.status}` };
      }
      throw parseErrorBody(res.status, errorBody);
    }

    return res;
  }

  protected parsePDFResponse(res: Response, buffer: Uint8Array): PDFResult {
    return {
      buffer,
      pages: parseInt(res.headers.get('X-PDF-Pages') || '0', 10),
      size: parseInt(res.headers.get('X-PDF-Size') || String(buffer.length), 10),
      duration: parseInt(res.headers.get('X-Generation-Time-Ms') || '0', 10),
    };
  }

  private buildHTMLBody(
    html: string,
    options?: GenerateHTMLOptions,
  ): Record<string, unknown> {
    const body: Record<string, unknown> = { html };

    if (!options) return body;

    // Separate PDFOptions (nested) from top-level fields
    const pdfOpts = this.extractPDFOptions(options);
    if (pdfOpts) body.options = pdfOpts;

    // Top-level fields
    if (options.tailwind !== undefined) body.tailwind = options.tailwind;
    if (options.pageBreaks !== undefined) body.pageBreaks = options.pageBreaks;
    if (options.css !== undefined) body.css = options.css;
    if (options.cssUrl !== undefined) body.cssUrl = options.cssUrl;
    if (options.fonts !== undefined) body.fonts = options.fonts;
    if (options.header !== undefined) body.header = options.header;
    if (options.footer !== undefined) body.footer = options.footer;
    if (options.watermark !== undefined) body.watermark = options.watermark;
    if (options.password !== undefined) body.password = options.password;
    if (options.webhook !== undefined) body.webhook = options.webhook;
    if (options.async !== undefined) body.async = options.async;

    return body;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private extractPDFOptions(options?: any): PDFOptions | undefined {
    if (!options) return undefined;
    const result: Record<string, unknown> = {};
    let hasKey = false;
    for (const key of PDF_OPTION_KEYS) {
      if (key in options && options[key] !== undefined) {
        result[key] = options[key];
        hasKey = true;
      }
    }
    return hasKey ? (result as PDFOptions) : undefined;
  }
}

// ── Sub-resources ──

/** The PDF toolkit: perception layer + in-place actions (/v1/pdf/*). */
class PdfResource {
  constructor(private client: PDFForge) {}

  private async post(path: string, body: unknown): Promise<Response> {
    return this.client['request']('POST', path, body);
  }

  private async postPDF(path: string, body: unknown): Promise<PDFResult> {
    const res = await this.post(path, body);
    const buffer = new Uint8Array(await res.arrayBuffer());
    return this.client['parsePDFResponse'](res, buffer);
  }

  /** Perceive FIRST: structured, semantically-labelled map (elements + regions)
   *  in the exact coordinate frame the action methods below accept. */
  async perceive(pdf: Uint8Array, options?: PerceiveOptions): Promise<PerceiveResult> {
    const res = await this.post('/v1/pdf/perceive', { pdf: uint8ToBase64(pdf), ...options });
    return await res.json() as PerceiveResult;
  }

  /** Rewrite text objects in place by perceived element id — design stays intact. */
  async editText(pdf: Uint8Array, edits: TextEdit[]): Promise<PDFResult> {
    return this.postPDF('/v1/pdf/edit-text', { pdf: uint8ToBase64(pdf), edits });
  }

  /** TRUE redaction: text physically removed under each region, then boxed. */
  async redact(pdf: Uint8Array, regions: RedactRegion[]): Promise<PDFResult> {
    return this.postPDF('/v1/pdf/redact', { pdf: uint8ToBase64(pdf), regions });
  }

  /** Burn editor-style objects (text, image/signature, rect, stamp…) into the pages. */
  async annotate(pdf: Uint8Array, objects: AnnotateObject[]): Promise<PDFResult> {
    return this.postPDF('/v1/pdf/annotate', { pdf: uint8ToBase64(pdf), objects });
  }

  /** Structurally remove overlay watermarks (no white patches). */
  async stripWatermark(pdf: Uint8Array, minFont?: number): Promise<PDFResult> {
    return this.postPDF('/v1/pdf/strip-watermark', { pdf: uint8ToBase64(pdf), minFont });
  }

  /** Rasterize pages to PNG (how an agent "looks at" the document). */
  async toImage(pdf: Uint8Array, options?: { dpi?: number; pages?: string[] }): Promise<ToImageResult> {
    const res = await this.post('/v1/pdf/to-image', { pdf: uint8ToBase64(pdf), ...options });
    const json = await res.json() as {
      pages: { page: number; width: number; height: number; image: string }[];
      page_count: number;
    };
    return {
      pages: json.pages.map((p) => ({ page: p.page, width: p.width, height: p.height, png: base64ToUint8(p.image) })),
      pageCount: json.page_count,
    };
  }

  /** Same design, new data: replace matching text objects across the document. */
  async restamp(pdf: Uint8Array, replacements: Replacement[]): Promise<PDFResult> {
    return this.postPDF('/v1/pdf/import', { pdf: uint8ToBase64(pdf), replacements });
  }

  /** Build a PDF from PNG/JPG pages (one page per image). */
  async fromImages(images: Uint8Array[]): Promise<PDFResult> {
    return this.postPDF('/v1/pdf/from-images', { images: images.map((i) => uint8ToBase64(i)) });
  }
}

/** Imported-PDF templates: a designed PDF + {{variables}} → mass generation. */
class PDFTemplatesResource {
  constructor(private client: PDFForge) {}

  async list(): Promise<PDFTemplateInfo[]> {
    const res = await this.client['request']('GET', '/v1/pdf-templates');
    const json = await res.json() as { templates: PDFTemplateInfo[] };
    return json.templates;
  }

  async get(id: string): Promise<PDFTemplateInfo & { pdf: Uint8Array }> {
    const res = await this.client['request']('GET', `/v1/pdf-templates/${id}`);
    const json = await res.json() as PDFTemplateInfo & { pdf: string };
    return { ...json, pdf: base64ToUint8(json.pdf) };
  }

  async create(params: { name: string; pdf: Uint8Array; variables: PDFTemplateVariable[] }): Promise<{ id: string; slug: string }> {
    const res = await this.client['request']('POST', '/v1/pdf-templates', {
      name: params.name,
      pdf: uint8ToBase64(params.pdf),
      variables: params.variables,
    });
    return await res.json() as { id: string; slug: string };
  }

  /** Fill the template's variables and get the finished PDF. */
  async render(id: string, variables: Record<string, unknown>): Promise<PDFResult> {
    const res = await this.client['request']('POST', `/v1/pdf-templates/${id}/render`, { variables });
    const buffer = new Uint8Array(await res.arrayBuffer());
    return this.client['parsePDFResponse'](res, buffer);
  }
}

class TemplatesResource {
  constructor(private client: PDFForge) {}

  async list(): Promise<Template[]> {
    const res = await this.client['request']('GET', '/v1/templates');
    const json = await res.json() as { templates: Template[] };
    return json.templates;
  }

  async create(params: CreateTemplateParams): Promise<Template> {
    const res = await this.client['request']('POST', '/v1/templates', params);
    return await res.json() as Template;
  }

  async get(id: string): Promise<Template> {
    const res = await this.client['request']('GET', `/v1/templates/${id}`);
    return await res.json() as Template;
  }

  async update(id: string, params: UpdateTemplateParams): Promise<Template> {
    const res = await this.client['request']('PUT', `/v1/templates/${id}`, params);
    return await res.json() as Template;
  }

  async delete(id: string): Promise<void> {
    await this.client['request']('DELETE', `/v1/templates/${id}`);
  }
}

class JobsResource {
  constructor(private client: PDFForge) {}

  async get(id: string): Promise<Job> {
    const res = await this.client['request']('GET', `/v1/jobs/${id}`);
    return await res.json() as Job;
  }

  async list(): Promise<Job[]> {
    const res = await this.client['request']('GET', '/v1/jobs');
    const json = await res.json() as { jobs: Job[] };
    return json.jobs;
  }

  async waitFor(id: string, opts?: { intervalMs?: number; maxAttempts?: number }): Promise<Job> {
    const interval = opts?.intervalMs ?? 1000;
    const maxAttempts = opts?.maxAttempts ?? 60;

    for (let i = 0; i < maxAttempts; i++) {
      const job = await this.get(id);
      if (job.status === 'completed' || job.status === 'failed') return job;
      await new Promise((r) => setTimeout(r, interval));
    }

    throw new PDFForgeError('timeout', `Job ${id} did not complete within timeout`, 0);
  }
}

// ── Base64 helpers ──

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
