import {
  NodeOperationError,
  type IDataObject,
  type IExecuteFunctions,
  type IHttpRequestOptions,
  type INodeExecutionData,
  type INodeType,
  type INodeTypeDescription,
} from 'n8n-workflow';

// ── Output kind per operation ───────────────────────────────────────────────
// pdf/png  → single binary out;  json → structured out;
// pagesPdf/pagesPng → the API returns {pages:[…]} and we emit ONE item per page.
type OutKind = 'pdf' | 'png' | 'json' | 'pagesPdf' | 'pagesPng';

const OUTPUT: Record<string, OutKind> = {
  fromHtml: 'pdf', fromTemplate: 'pdf', fromUrl: 'pdf',
  merge: 'pdf', split: 'pagesPdf', extractPages: 'pdf', removePages: 'pdf', rotate: 'pdf',
  compress: 'pdf', toImage: 'pagesPng', thumbnail: 'png',
  watermark: 'pdf', stripWatermark: 'pdf', pageNumbers: 'pdf', redact: 'pdf',
  protect: 'pdf', unlock: 'pdf',
  fill: 'pdf', inspectForm: 'json',
  render: 'pdf',
  info: 'json', report: 'json',
};

const DEFAULT_NAME: Record<string, string> = {
  fromHtml: 'document.pdf', fromTemplate: 'document.pdf', fromUrl: 'document.pdf',
  merge: 'merged.pdf', extractPages: 'extracted.pdf', removePages: 'removed.pdf',
  rotate: 'rotated.pdf', compress: 'compressed.pdf', thumbnail: 'thumbnail.png',
  watermark: 'watermarked.pdf', stripWatermark: 'clean.pdf', pageNumbers: 'numbered.pdf',
  redact: 'redacted.pdf', protect: 'protected.pdf', unlock: 'unlocked.pdf',
  fill: 'filled.pdf', render: 'document.pdf',
};

export class PdfForge implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'PDFForge',
    name: 'pdfForge',
    icon: 'file:pdfforge.svg',
    group: ['transform'],
    version: 2,
    subtitle: '={{$parameter["operation"] + " (" + $parameter["resource"] + ")"}}',
    description: 'Generate, organize, convert, secure and fill PDFs with the pdfforge engine',
    defaults: { name: 'PDFForge' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'pdfForgeApi', required: true }],
    properties: [
      // ── Resource ──────────────────────────────────────────────────────────
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          { name: 'Convert', value: 'convert' },
          { name: 'Edit', value: 'edit' },
          { name: 'Form', value: 'form' },
          { name: 'Generate', value: 'generate' },
          { name: 'Inspect', value: 'inspect' },
          { name: 'Organize', value: 'organize' },
          { name: 'PDF Template', value: 'template' },
          { name: 'Secure', value: 'secure' },
        ],
        default: 'generate',
      },

      // ── Operation dropdowns, one per resource ─────────────────────────────
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['generate'] } },
        options: [
          { name: 'From HTML', value: 'fromHtml', action: 'Generate a PDF from HTML' },
          { name: 'From Stored Template', value: 'fromTemplate', action: 'Render a stored HTML template' },
          { name: 'From URL', value: 'fromUrl', action: 'Convert a web page to PDF' },
        ],
        default: 'fromHtml',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['organize'] } },
        options: [
          { name: 'Extract Pages', value: 'extractPages', action: 'Keep only the selected pages' },
          { name: 'Merge', value: 'merge', action: 'Merge input files into one PDF' },
          { name: 'Remove Pages', value: 'removePages', action: 'Drop the selected pages' },
          { name: 'Rotate', value: 'rotate', action: 'Rotate pages' },
          { name: 'Split Into Pages', value: 'split', action: 'Split a PDF into one file per page' },
        ],
        default: 'merge',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['convert'] } },
        options: [
          { name: 'Compress', value: 'compress', action: 'Shrink the file size' },
          { name: 'To Images', value: 'toImage', action: 'Render each page to a PNG' },
          { name: 'Thumbnail', value: 'thumbnail', action: 'Render page 1 to a small PNG' },
        ],
        default: 'compress',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['edit'] } },
        options: [
          { name: 'Add Watermark', value: 'watermark', action: 'Stamp a text or image watermark' },
          { name: 'Remove Watermark', value: 'stripWatermark', action: 'Strip a watermark layer' },
          { name: 'Add Page Numbers', value: 'pageNumbers', action: 'Number the pages' },
          { name: 'Redact', value: 'redact', action: 'Permanently black out regions' },
        ],
        default: 'watermark',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['secure'] } },
        options: [
          { name: 'Protect (Password)', value: 'protect', action: 'Encrypt with a password' },
          { name: 'Unlock', value: 'unlock', action: 'Remove a known password' },
        ],
        default: 'protect',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['form'] } },
        options: [
          { name: 'Fill', value: 'fill', action: 'Fill form fields' },
          { name: 'Inspect Fields', value: 'inspectForm', action: 'List the fillable fields' },
        ],
        default: 'fill',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['template'] } },
        options: [
          { name: 'Render', value: 'render', action: 'Render an imported PDF template with variables' },
        ],
        default: 'render',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['inspect'] } },
        options: [
          { name: 'Info', value: 'info', action: 'Get page count and metadata' },
          { name: 'Quality Report', value: 'report', action: 'Structural quality report' },
        ],
        default: 'info',
      },

      // ── Input binary (every op that consumes a PDF) ───────────────────────
      {
        displayName: 'Input PDF Field',
        name: 'binaryProperty',
        type: 'string',
        default: 'data',
        description: 'Name of the input binary property holding the source PDF',
        displayOptions: { hide: { resource: ['generate', 'template'] } },
      },

      // ── Generate: From HTML ───────────────────────────────────────────────
      {
        displayName: 'HTML',
        name: 'html',
        type: 'string',
        typeOptions: { rows: 6 },
        default: '',
        required: true,
        displayOptions: { show: { resource: ['generate'], operation: ['fromHtml'] } },
        description: 'The HTML to render. Tailwind classes are supported (enable JIT for arbitrary classes).',
      },
      {
        displayName: 'Compile Tailwind (JIT)',
        name: 'tailwindJit',
        type: 'boolean',
        default: false,
        displayOptions: { show: { resource: ['generate'], operation: ['fromHtml'] } },
        description: 'Whether to compile the exact Tailwind CSS server-side (needed for arbitrary/custom classes)',
      },
      // ── Generate: From Template ───────────────────────────────────────────
      {
        displayName: 'Template ID or Slug',
        name: 'template',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['generate'], operation: ['fromTemplate'] } },
      },
      {
        displayName: 'Data (JSON)',
        name: 'data',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['generate'], operation: ['fromTemplate'] } },
        description: 'Data object injected into the template variables',
      },
      // ── Generate: From URL ────────────────────────────────────────────────
      {
        displayName: 'URL',
        name: 'url',
        type: 'string',
        default: '',
        required: true,
        placeholder: 'https://example.com',
        displayOptions: { show: { resource: ['generate'], operation: ['fromUrl'] } },
      },

      // ── Page format & margin (all Generate ops) ───────────────────────────
      {
        displayName: 'Format',
        name: 'format',
        type: 'string',
        default: 'A4',
        description: 'Page format: A4, A5, Letter, Legal…',
        displayOptions: { show: { resource: ['generate'] } },
      },
      {
        displayName: 'Margin',
        name: 'margin',
        type: 'string',
        default: '1.6cm',
        description: 'Uniform page margin, e.g. "1.6cm" (applied to all four sides)',
        displayOptions: { show: { resource: ['generate'] } },
      },

      // ── Page selection (extract / remove / rotate / watermark / numbers / toImage) ──
      {
        displayName: 'Pages',
        name: 'pages',
        type: 'string',
        default: '',
        placeholder: '1,3,5-8',
        description: 'Comma-separated pages and ranges (1-based). Leave empty for all pages.',
        displayOptions: { show: { operation: ['rotate', 'watermark', 'pageNumbers', 'toImage'] } },
      },
      // extract/remove require an explicit selection
      {
        displayName: 'Pages',
        name: 'pagesRequired',
        type: 'string',
        default: '',
        required: true,
        placeholder: '1,3,5-8',
        description: 'Comma-separated pages and ranges (1-based)',
        displayOptions: { show: { operation: ['extractPages', 'removePages'] } },
      },

      // ── Rotate ────────────────────────────────────────────────────────────
      {
        displayName: 'Rotation',
        name: 'rotation',
        type: 'options',
        default: 90,
        options: [
          { name: '90° Clockwise', value: 90 },
          { name: '180°', value: 180 },
          { name: '270° (90° CCW)', value: 270 },
        ],
        displayOptions: { show: { operation: ['rotate'] } },
      },

      // ── Convert: DPI ──────────────────────────────────────────────────────
      {
        displayName: 'DPI',
        name: 'dpi',
        type: 'number',
        default: 150,
        description: 'Render resolution in dots per inch',
        displayOptions: { show: { operation: ['toImage', 'thumbnail'] } },
      },

      // ── Watermark ─────────────────────────────────────────────────────────
      {
        displayName: 'Text',
        name: 'watermarkText',
        type: 'string',
        default: '',
        required: true,
        placeholder: 'PAYÉ',
        displayOptions: { show: { operation: ['watermark'] } },
      },
      {
        displayName: 'Watermark Options',
        name: 'watermarkOptions',
        type: 'collection',
        placeholder: 'Add option',
        default: {},
        displayOptions: { show: { operation: ['watermark'] } },
        options: [
          { displayName: 'Color (Hex)', name: 'color', type: 'color', default: '#888888' },
          { displayName: 'Diagonal', name: 'diagonal', type: 'boolean', default: true },
          { displayName: 'Font Size', name: 'size', type: 'number', default: 48 },
          { displayName: 'Opacity', name: 'opacity', type: 'number', default: 0.3, typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 2 } },
          { displayName: 'Position', name: 'position', type: 'string', default: 'center', description: 'Center, top-left, bottom-right…' },
          { displayName: 'Rotation (Deg)', name: 'rotation', type: 'number', default: 45 },
        ],
      },

      // ── Page numbers ──────────────────────────────────────────────────────
      {
        displayName: 'Page Number Options',
        name: 'pageNumberOptions',
        type: 'collection',
        placeholder: 'Add option',
        default: {},
        displayOptions: { show: { operation: ['pageNumbers'] } },
        options: [
          { displayName: 'Font Size', name: 'size', type: 'number', default: 10 },
          { displayName: 'Format', name: 'format', type: 'string', default: 'Page %p / %P', description: 'Placeholders: %p = current page, %P = total pages' },
          { displayName: 'Position', name: 'position', type: 'string', default: 'bottom-center', description: 'Bottom-center, bottom-right…' },
        ],
      },

      // ── Redact ────────────────────────────────────────────────────────────
      {
        displayName: 'Regions (JSON)',
        name: 'regions',
        type: 'json',
        default: '[{"page":1,"x":0.1,"y":0.2,"width":0.3,"height":0.05}]',
        required: true,
        description: 'Array of regions, normalized 0..1, origin top-left',
        displayOptions: { show: { operation: ['redact'] } },
      },

      // ── Secure: password ──────────────────────────────────────────────────
      {
        displayName: 'Password',
        name: 'password',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        required: true,
        displayOptions: { show: { operation: ['protect', 'unlock'] } },
      },

      // ── Form: fill ────────────────────────────────────────────────────────
      {
        displayName: 'Values (JSON)',
        name: 'values',
        type: 'json',
        default: '{\n  "field_name": "value",\n  "checkbox_field": true\n}',
        required: true,
        description: 'Field name → value map. Works on native AcroForms and flat (dotted-line) forms.',
        displayOptions: { show: { operation: ['fill'] } },
      },
      {
        displayName: 'Flatten (Make Non-Editable)',
        name: 'flatten',
        type: 'boolean',
        default: false,
        displayOptions: { show: { operation: ['fill'] } },
      },

      // ── PDF Template: render ──────────────────────────────────────────────
      {
        displayName: 'Template ID',
        name: 'templateId',
        type: 'string',
        default: '',
        required: true,
        description: 'ID of the imported PDF template (from list_pdf_templates / the dashboard)',
        displayOptions: { show: { resource: ['template'], operation: ['render'] } },
      },
      {
        displayName: 'Variables (JSON)',
        name: 'variables',
        type: 'json',
        default: '{}',
        description: 'Variable name → value. Table variables take an array of row objects.',
        displayOptions: { show: { resource: ['template'], operation: ['render'] } },
      },

      // ── Output binary field (all binary-out ops) ──────────────────────────
      {
        displayName: 'Output PDF Field',
        name: 'outputField',
        type: 'string',
        default: 'data',
        description: 'Name of the output binary property to write the result to',
        displayOptions: { hide: { operation: ['inspectForm', 'info', 'report'] } },
      },
      {
        displayName: 'Output File Name',
        name: 'fileName',
        type: 'string',
        default: '',
        placeholder: 'leave empty for a sensible default',
        displayOptions: { hide: { operation: ['inspectForm', 'info', 'report'] } },
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    const credentials = await this.getCredentials('pdfForgeApi');
    const baseUrl = ((credentials.baseUrl as string) || 'https://api.pdf-forge.dev').replace(/\/+$/, '');
    const operation = this.getNodeParameter('operation', 0) as string;

    // POST helper — binary=true → raw PDF/PNG buffer; else parsed JSON.
    const post = async (endpoint: string, body: IDataObject, binary: boolean): Promise<unknown> => {
      const opts: IHttpRequestOptions = {
        method: 'POST',
        url: `${baseUrl}${endpoint}`,
        headers: { 'Content-Type': 'application/json' },
        ...(binary
          ? { body: JSON.stringify(body), encoding: 'arraybuffer' as const }
          : { body, json: true }),
      };
      return this.helpers.httpRequestWithAuthentication.call(this, 'pdfForgeApi', opts);
    };

    const pagesOf = (i: number, name: string): string[] | undefined => {
      const raw = (this.getNodeParameter(name, i, '') as string).trim();
      if (!raw) return undefined;
      return raw.split(',').map((s) => s.trim()).filter(Boolean);
    };
    const jsonOf = (i: number, name: string): IDataObject => {
      const raw = this.getNodeParameter(name, i);
      return (typeof raw === 'string' ? JSON.parse(raw || 'null') : raw) as IDataObject;
    };
    const pdfB64 = async (i: number): Promise<string> => {
      const prop = this.getNodeParameter('binaryProperty', i) as string;
      const buf = await this.helpers.getBinaryDataBuffer(i, prop);
      return buf.toString('base64');
    };

    // ── Merge is special: it consumes ALL input items into one request ──
    if (operation === 'merge') {
      const prop = this.getNodeParameter('binaryProperty', 0) as string;
      const pdfs: string[] = [];
      for (let i = 0; i < items.length; i++) {
        pdfs.push((await this.helpers.getBinaryDataBuffer(i, prop)).toString('base64'));
      }
      if (pdfs.length < 2) {
        throw new NodeOperationError(this.getNode(), 'Merge needs at least 2 input items, each carrying a PDF.');
      }
      const res = await post('/v1/pdf/merge', { pdfs }, true);
      const buffer = Buffer.from(res as ArrayBuffer);
      const fileName = (this.getNodeParameter('fileName', 0, '') as string) || DEFAULT_NAME.merge;
      const outField = this.getNodeParameter('outputField', 0) as string;
      const bin = await this.helpers.prepareBinaryData(buffer, fileName, 'application/pdf');
      return [[{ json: { success: true, bytes: buffer.length, fileName, merged: pdfs.length }, binary: { [outField]: bin } }]];
    }

    for (let i = 0; i < items.length; i++) {
      try {
        const out = OUTPUT[operation];
        let endpoint = '';
        const body: IDataObject = {};

        // Build the request body per operation.
        switch (operation) {
          case 'fromHtml': {
            endpoint = '/v1/generate/html';
            body.html = this.getNodeParameter('html', i) as string;
            body.options = generateOptions(this, i);
            if (this.getNodeParameter('tailwindJit', i) as boolean) body.tailwindMode = 'jit';
            break;
          }
          case 'fromTemplate': {
            endpoint = '/v1/generate/template';
            body.template = this.getNodeParameter('template', i) as string;
            body.data = jsonOf(i, 'data') ?? {};
            body.options = generateOptions(this, i);
            break;
          }
          case 'fromUrl': {
            endpoint = '/v1/generate/url';
            body.url = this.getNodeParameter('url', i) as string;
            body.options = generateOptions(this, i);
            break;
          }
          case 'split':
            endpoint = '/v1/pdf/split';
            body.pdf = await pdfB64(i);
            break;
          case 'extractPages':
            endpoint = '/v1/pdf/extract-pages';
            body.pdf = await pdfB64(i);
            body.pages = pagesOf(i, 'pagesRequired') ?? [];
            break;
          case 'removePages':
            endpoint = '/v1/pdf/remove-pages';
            body.pdf = await pdfB64(i);
            body.pages = pagesOf(i, 'pagesRequired') ?? [];
            break;
          case 'rotate':
            endpoint = '/v1/pdf/rotate';
            body.pdf = await pdfB64(i);
            body.rotation = this.getNodeParameter('rotation', i) as number;
            { const p = pagesOf(i, 'pages'); if (p) body.pages = p; }
            break;
          case 'compress':
            endpoint = '/v1/pdf/compress';
            body.pdf = await pdfB64(i);
            break;
          case 'toImage':
            endpoint = '/v1/pdf/to-image';
            body.pdf = await pdfB64(i);
            body.dpi = this.getNodeParameter('dpi', i) as number;
            { const p = pagesOf(i, 'pages'); if (p) body.pages = p; }
            break;
          case 'thumbnail':
            endpoint = '/v1/pdf/thumbnail';
            body.pdf = await pdfB64(i);
            body.dpi = this.getNodeParameter('dpi', i) as number;
            break;
          case 'watermark': {
            endpoint = '/v1/pdf/watermark';
            body.pdf = await pdfB64(i);
            body.text = this.getNodeParameter('watermarkText', i) as string;
            const o = this.getNodeParameter('watermarkOptions', i, {}) as IDataObject;
            Object.assign(body, o);
            const p = pagesOf(i, 'pages'); if (p) body.pages = p;
            break;
          }
          case 'stripWatermark':
            endpoint = '/v1/pdf/strip-watermark';
            body.pdf = await pdfB64(i);
            break;
          case 'pageNumbers': {
            endpoint = '/v1/pdf/page-numbers';
            body.pdf = await pdfB64(i);
            const o = this.getNodeParameter('pageNumberOptions', i, {}) as IDataObject;
            Object.assign(body, o);
            const p = pagesOf(i, 'pages'); if (p) body.pages = p;
            break;
          }
          case 'redact':
            endpoint = '/v1/pdf/redact';
            body.pdf = await pdfB64(i);
            body.regions = jsonOf(i, 'regions');
            break;
          case 'protect':
            endpoint = '/v1/pdf/protect';
            body.pdf = await pdfB64(i);
            body.password = this.getNodeParameter('password', i) as string;
            break;
          case 'unlock':
            endpoint = '/v1/pdf/unlock';
            body.pdf = await pdfB64(i);
            body.password = this.getNodeParameter('password', i) as string;
            break;
          case 'fill':
            endpoint = '/v1/pdf/form/fill';
            body.pdf = await pdfB64(i);
            body.values = jsonOf(i, 'values');
            body.flatten = this.getNodeParameter('flatten', i) as boolean;
            break;
          case 'inspectForm':
            endpoint = '/v1/pdf/form/inspect';
            body.pdf = await pdfB64(i);
            break;
          case 'render': {
            const id = this.getNodeParameter('templateId', i) as string;
            endpoint = `/v1/pdf-templates/${encodeURIComponent(id)}/render`;
            body.variables = jsonOf(i, 'variables') ?? {};
            break;
          }
          case 'info':
            endpoint = '/v1/pdf/info';
            body.pdf = await pdfB64(i);
            break;
          case 'report':
            endpoint = '/v1/pdf/inspect';
            body.pdf = await pdfB64(i);
            break;
          default:
            throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
        }

        const binaryCall = out === 'pdf' || out === 'png';
        const res = await post(endpoint, body, binaryCall);

        if (out === 'json') {
          returnData.push({ json: res as IDataObject, pairedItem: { item: i } });
          continue;
        }

        if (out === 'pdf' || out === 'png') {
          const buffer = Buffer.from(res as ArrayBuffer);
          const mime = out === 'png' ? 'image/png' : 'application/pdf';
          const ext = out === 'png' ? 'png' : 'pdf';
          const fileName = (this.getNodeParameter('fileName', i, '') as string)
            || DEFAULT_NAME[operation] || `output.${ext}`;
          const outField = this.getNodeParameter('outputField', i) as string;
          const bin = await this.helpers.prepareBinaryData(buffer, fileName, mime);
          returnData.push({
            json: { success: true, bytes: buffer.length, fileName },
            binary: { [outField]: bin },
            pairedItem: { item: i },
          });
          continue;
        }

        // pagesPdf / pagesPng → one item per page.
        const pages = ((res as IDataObject).pages ?? []) as IDataObject[];
        const outField = this.getNodeParameter('outputField', i) as string;
        const baseName = (this.getNodeParameter('fileName', i, '') as string).replace(/\.[^.]+$/, '');
        for (let p = 0; p < pages.length; p++) {
          const isPng = out === 'pagesPng';
          const b64 = (isPng ? pages[p].image : pages[p]) as string;
          const buffer = Buffer.from(b64, 'base64');
          const num = (pages[p].page as number) ?? p + 1;
          const fileName = `${baseName || 'page'}-${num}.${isPng ? 'png' : 'pdf'}`;
          const bin = await this.helpers.prepareBinaryData(buffer, fileName, isPng ? 'image/png' : 'application/pdf');
          returnData.push({
            json: { success: true, page: num, bytes: buffer.length, fileName },
            binary: { [outField]: bin },
            pairedItem: { item: i },
          });
        }
      } catch (error) {
        if (this.continueOnFail()) {
          returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
          continue;
        }
        throw error;
      }
    }

    return [returnData];
  }
}

// Uniform margin → the four side keys the API expects (fixes the v1 no-op bug).
function generateOptions(ctx: IExecuteFunctions, i: number): IDataObject {
  const format = ctx.getNodeParameter('format', i, 'A4') as string;
  const margin = ctx.getNodeParameter('margin', i, '') as string;
  const options: IDataObject = {};
  if (format) options.format = format;
  if (margin) {
    options.marginTop = margin;
    options.marginBottom = margin;
    options.marginLeft = margin;
    options.marginRight = margin;
  }
  return options;
}
