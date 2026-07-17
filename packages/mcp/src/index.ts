import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { PDFForge } from '@pdfforge/core';
import type {
  GenerateHTMLOptions,
  PDFOptions,
  PerceiveResult,
  PerceiveElement,
  PerceivePage,
  TextEdit,
  RedactRegion,
  AnnotateObject,
  PDFTemplateVariable,
} from '@pdfforge/core';

/* ── Config (from env) ─────────────────────────────────────── */

const API_KEY = process.env.PDFFORGE_API_KEY;
const BASE_URL = process.env.PDFFORGE_BASE_URL; // optional override
const OUTPUT_DIR = process.env.PDFFORGE_OUTPUT_DIR || os.tmpdir();

/** Lazily build the client so the server still starts without a key (tools then
 *  return a clear error instead of crashing the whole MCP connection). */
function getForge(): PDFForge {
  if (!API_KEY) {
    throw new Error(
      'PDFFORGE_API_KEY is not set. Add it to the MCP server env — get a key at https://pdf-forge.dev.',
    );
  }
  return new PDFForge(BASE_URL ? { apiKey: API_KEY, baseURL: BASE_URL } : API_KEY);
}

/** Write PDF bytes to the output dir, return the absolute path. */
function writePdf(bytes: Uint8Array, filename?: string): string {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  let name = filename?.trim() || `pdfforge-${Date.now()}.pdf`;
  if (!name.toLowerCase().endsWith('.pdf')) name += '.pdf';
  const full = path.join(OUTPUT_DIR, path.basename(name));
  fs.writeFileSync(full, bytes);
  return full;
}

const ok = (text: string) => ({ content: [{ type: 'text' as const, text }] });
const fail = (e: unknown) => ({
  content: [{ type: 'text' as const, text: `Error: ${e instanceof Error ? e.message : String(e)}` }],
  isError: true,
});

/* ── Shared option schema ──────────────────────────────────── */

const optionsSchema = z
  .object({
    format: z.string().optional().describe('Page format: A4, A5, Letter, Legal…'),
    width: z.string().optional().describe('Custom page width, e.g. "8cm" (overrides format).'),
    height: z.string().optional().describe('Custom page height, e.g. "3cm".'),
    margin: z.string().optional().describe('Uniform margin, e.g. "1.6cm"'),
    marginTop: z.string().optional(),
    marginBottom: z.string().optional(),
    marginLeft: z.string().optional(),
    marginRight: z.string().optional(),
    landscape: z.boolean().optional(),
  })
  .optional();

/** Expand the convenience `margin` into the four margins the API accepts. */
function normalizeOptions(options?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!options) return undefined;
  const { margin, ...rest } = options;
  if (typeof margin === 'string' && margin) {
    for (const k of ['marginTop', 'marginBottom', 'marginLeft', 'marginRight']) {
      rest[k] = rest[k] ?? margin;
    }
  }
  return rest;
}

/* ── Server + tools ────────────────────────────────────────── */

const server = new McpServer({ name: 'pdfforge', version: '0.1.0' });

server.registerTool(
  'generate_pdf_from_html',
  {
    title: 'Generate PDF from HTML',
    description:
      'Create a NEW PDF from an HTML string (managed headless Chrome, smart page breaks, Tailwind classes ' +
      'supported). Use this to author a document from scratch — invoices, letters, certificates, a signature ' +
      'image (render a small SVG at a custom width/height). Returns the path to the written PDF.\n' +
      'When NOT to use: to modify an EXISTING PDF (edit text, redact, sign) use pdf_perceive + the action ' +
      'tools instead; to reuse a saved design with new data use generate_pdf_from_template (HTML templates) ' +
      'or fill_pdf_template (imported-PDF templates).\n' +
      'Tip: for a tight-cropped asset (e.g. a signature) set body{margin:0} and pass options.width/height in cm.',
    inputSchema: {
      html: z.string().describe('The full HTML (or a fragment) to render.'),
      options: optionsSchema,
      filename: z.string().optional().describe('Output filename (defaults to a timestamped name).'),
    },
  },
  async ({ html, options, filename }) => {
    try {
      const res = await getForge().html(html, normalizeOptions(options) as GenerateHTMLOptions | undefined);
      const p = writePdf(res.buffer, filename);
      return ok(`PDF written to ${p} (${res.buffer.length} bytes).`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'generate_pdf_from_template',
  {
    title: 'Generate PDF from a stored HTML template',
    description:
      'Render a stored HTML/blocks template (authored in the pdfforge dashboard) with JSON data. This is the ' +
      'HTML template system — the design is HTML you built. First call list_templates to find the template, ' +
      'then get_template to see the exact field names it expects, then call this with matching data. ' +
      'Returns the PDF path.\n' +
      'When NOT to use: this does NOT fill a design imported from an existing PDF — for that (take any PDF, ' +
      'mark {{variables}}, mass-fill) use create_pdf_template + fill_pdf_template.',
    inputSchema: {
      template: z.string().describe('Template id or slug.'),
      data: z.record(z.string(), z.unknown()).optional().describe('Data object for the template variables.'),
      options: optionsSchema,
      filename: z.string().optional(),
    },
  },
  async ({ template, data, options, filename }) => {
    try {
      const res = await getForge().template(template, data ?? {}, normalizeOptions(options) as PDFOptions | undefined);
      const p = writePdf(res.buffer, filename);
      return ok(`PDF written to ${p} (${res.buffer.length} bytes).`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'list_templates',
  {
    title: 'List HTML templates',
    description:
      'List the stored HTML/blocks templates for this API key (id, slug, name). These are designs authored ' +
      'in the dashboard and filled via generate_pdf_from_template.\n' +
      'Not the same as list_pdf_templates, which lists templates made by importing an existing PDF (the ' +
      'moat flow). Returns an empty list if the account has no HTML templates yet.',
    inputSchema: {},
  },
  async () => {
    try {
      const templates = await getForge().templates.list();
      const rows = templates.map((t) => ({ id: t.id, slug: t.slug, name: t.name, description: t.description }));
      return ok(JSON.stringify(rows, null, 2));
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'get_template',
  {
    title: 'Get an HTML template schema',
    description:
      "Get a stored HTML template's details and its data schema — the exact field names and types to pass as " +
      'the `data` object to generate_pdf_from_template. Call this before generating so you never guess field ' +
      'names (guessing → missing values in the output).',
    inputSchema: { id: z.string().describe('Template id or slug (from list_templates).') },
  },
  async ({ id }) => {
    try {
      const t = await getForge().templates.get(id);
      return ok(JSON.stringify({ id: t.id, slug: t.slug, name: t.name, schema: t.schema }, null, 2));
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'merge_pdfs',
  {
    title: 'Merge PDFs',
    description:
      'Concatenate several existing PDF files into one, in the order given. Returns the merged PDF path.\n' +
      'The order of `paths` IS the page order of the result — arrange them deliberately. To reorder or drop ' +
      'pages of a SINGLE file, use split_pdf first, then merge the pages you want in the order you want.',
    inputSchema: {
      paths: z.array(z.string()).min(2).describe('Absolute paths to the PDF files to merge, in final page order.'),
      filename: z.string().optional(),
    },
  },
  async ({ paths, filename }) => {
    try {
      const buffers = paths.map((p) => new Uint8Array(fs.readFileSync(p)));
      const res = await getForge().merge(buffers);
      const out = writePdf(res.buffer, filename);
      return ok(`Merged ${paths.length} PDFs → ${out} (${res.buffer.length} bytes).`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'split_pdf',
  {
    title: 'Split a PDF',
    description:
      'Explode a PDF into one file per page (page-1.pdf, page-2.pdf …). Returns the produced page paths in ' +
      'order. Combine with merge_pdfs to reorder or drop pages: split, then merge back only the pages you ' +
      'want. Returns a single path if the input is one page.',
    inputSchema: { path: z.string().describe('Absolute path to the PDF to split.') },
  },
  async ({ path: input }) => {
    try {
      const res = await getForge().split(new Uint8Array(fs.readFileSync(input)));
      const base = path.basename(input).replace(/\.pdf$/i, '');
      const outPaths = res.pages.map((page, i) => writePdf(page, `${base}-p${i + 1}`));
      return ok(`Split into ${outPaths.length} pages:\n${outPaths.join('\n')}`);
    } catch (e) {
      return fail(e);
    }
  },
);

/* ── Perception layer + smart actions ──────────────────────── */
/* The loop: PERCEIVE → REASON → ACT. pdf_perceive returns the map (elements
 * with stable ids + semantic labels + regions, bbox normalized 0..1 top-left);
 * the action tools below accept those SAME ids/bboxes. A per-file cache of the
 * full perception lets actions resolve id → geometry without the agent ever
 * doing coordinate math. */

const perceiveCache = new Map<string, { mtimeMs: number; doc: PerceiveResult }>();

async function getPerception(file: string, ocr?: string): Promise<PerceiveResult> {
  const full = path.resolve(file);
  const mtimeMs = fs.statSync(full).mtimeMs;
  const hit = perceiveCache.get(full);
  if (hit && hit.mtimeMs === mtimeMs) return hit.doc;
  const bytes = new Uint8Array(fs.readFileSync(full));
  const doc = await getForge().pdf.perceive(bytes, {
    detail: 'full',
    ocr: (ocr as 'auto' | 'off' | 'force' | undefined) ?? 'auto',
  });
  perceiveCache.set(full, { mtimeMs, doc });
  return doc;
}

function findElement(doc: PerceiveResult, id: string): { el: PerceiveElement; page: PerceivePage } | undefined {
  for (const page of doc.pages) {
    const el = page.elements.find((e) => e.id === id);
    if (el) return { el, page };
  }
  return undefined;
}

/** bbox (normalized, top-left) → PDF points, bottom-left origin (pdfedit OCR frame). */
function bboxToPoints(bbox: [number, number, number, number], page: PerceivePage) {
  return {
    x: bbox[0] * page.width,
    y: (1 - bbox[1] - bbox[3]) * page.height,
    w: bbox[2] * page.width,
    h: bbox[3] * page.height,
  };
}

/** Map an extracted font name onto a pdfedit built-in redraw face. */
function builtinFont(name?: string): string {
  const n = (name || '').toLowerCase();
  const bold = n.includes('bold');
  const italic = n.includes('italic') || n.includes('oblique');
  const base = n.includes('times') ? 'times' : n.includes('courier') ? 'courier' : 'helvetica';
  if (base === 'times') return bold && italic ? 'times-bolditalic' : bold ? 'times-bold' : italic ? 'times-italic' : 'times';
  const suffix = bold && italic ? '-boldoblique' : bold ? '-bold' : italic ? '-oblique' : '';
  return base + suffix;
}

/** Reduce a full perception to the compact form (what detail:"summary" shows). */
function reducePerception(doc: PerceiveResult): PerceiveResult {
  return {
    ...doc,
    pages: doc.pages.map((p) => {
      const inRegion = new Set(p.regions.flatMap((r) => r.element_ids));
      return {
        ...p,
        elements: p.elements
          .filter((e) => e.semantic || e.watermark || inRegion.has(e.id))
          .map(({ font: _f, color: _c, size: _s, member_ids: _m, ...rest }) => rest as PerceiveElement),
      };
    }),
  };
}

/** Ratio of text elements surviving in `buffer` vs the original perception.
 *  Guard for a pdfium double-pass defect: regenerating a page of a PDF that
 *  pdfedit already saved can silently drop base-layer text (embedded subset
 *  fonts). Anything well below 1 - expectedLossRatio means the op destroyed
 *  content it wasn't asked to touch. */
async function textSurvivalRatio(before: PerceiveResult, buffer: Uint8Array): Promise<number> {
  const count = (d: PerceiveResult) => d.pages.reduce((n, p) => n + p.elements.length, 0);
  const total = count(before);
  if (total === 0) return 1; // image-only document: nothing to lose
  const after = await getForge().pdf.perceive(buffer, { detail: 'full', ocr: 'off' });
  return count(after) / total;
}

/** PNG pixel size (signatures are usually PNG); undefined for other formats. */
function pngSize(bytes: Buffer): { w: number; h: number } | undefined {
  if (bytes.length < 24 || bytes.readUInt32BE(0) !== 0x89504e47) return undefined;
  return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
}

server.registerTool(
  'pdf_perceive',
  {
    title: 'Perceive a PDF — the eyes (call this FIRST)',
    description:
      'Give the AI eyes on a PDF: a structured map you reason over BEFORE acting. Returns, per page: elements ' +
      '(stable id, text, bbox [x,y,w,h] normalized 0..1 origin top-left, font/size/color, and a semantic label ' +
      'when detected — email, phone, iban, date, amount, total, doc_number, signature_label), logical regions ' +
      '(header, footer, line_items_table, totals, signature_area), vector rules/lines and images, plus a natural-' +
      'language summary. Scanned/Canva pages are OCRed automatically (source:"ocr" + confidence).\n' +
      'THE CONTRACT: every id and bbox returned here is directly consumable by the action tools — pdf_redact, ' +
      'pdf_edit_text (by id), place_signature (by anchor/region/bbox). You never compute coordinates yourself.\n' +
      'ALWAYS call this first, and AGAIN after any edit/redact/sign — ids are recomputed each time and go stale ' +
      'after a mutation.\n' +
      'Verbosity: default returns only high-signal elements (those with a semantic label or inside a region) to ' +
      'save tokens; pass detail:"full" for every element (needed to pick a specific plain-text span, or to read ' +
      'font/member_ids). On a dense doc, prefer full + a `pages` filter over full on the whole file.',
    inputSchema: {
      path: z.string().describe('Absolute path to the PDF.'),
      detail: z.enum(['summary', 'full']).optional().describe('"summary" (default): semantic/region elements only. "full": every element + font/color/member_ids.'),
      ocr: z.enum(['auto', 'off', 'force']).optional().describe('"auto" (default): OCR only pages with no vector text (scans). "force": OCR every page. "off": vector text only — faster, use to re-audit that a redaction left nothing extractable.'),
      pages: z.array(z.number().int().min(1)).optional().describe('1-based page filter — narrow a dense document to keep the response small.'),
    },
  },
  async ({ path: file, detail, ocr, pages }) => {
    try {
      let doc = await getPerception(file, ocr);
      if (pages?.length) doc = { ...doc, pages: doc.pages.filter((p) => pages.includes(p.page)) };
      const out = detail === 'full' ? doc : reducePerception(doc);
      return ok(JSON.stringify(out, null, 1));
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'pdf_to_image',
  {
    title: 'Render PDF pages to PNG — look at it',
    description:
      'Rasterize pages to PNG so you can actually SEE the document (a visual channel; pdf_perceive is the ' +
      'text/structure channel). Two main uses: (1) verify an action landed — after pdf_redact/pdf_edit_text/' +
      'place_signature, render the page and confirm visually; (2) inspect layout perceive can’t convey (logos, ' +
      'colors, exact placement). Returns the written image paths (one per page).\n' +
      'Make a habit of verifying edits here before telling the user they are done.',
    inputSchema: {
      path: z.string().describe('Absolute path to the PDF.'),
      pages: z.array(z.number().int().min(1)).optional().describe('1-based pages (default: all).'),
      dpi: z.number().int().min(30).max(300).optional().describe('Default 100. Use 60–80 for a quick full-page glance, 150+ to read small text or inspect a detail.'),
    },
  },
  async ({ path: file, pages, dpi }) => {
    try {
      const bytes = new Uint8Array(fs.readFileSync(file));
      const res = await getForge().pdf.toImage(bytes, {
        dpi: dpi ?? 100,
        pages: pages?.map(String),
      });
      const base = path.basename(file).replace(/\.pdf$/i, '');
      fs.mkdirSync(OUTPUT_DIR, { recursive: true });
      const outPaths = res.pages.map((p) => {
        const dest = path.join(OUTPUT_DIR, `${base}-p${p.page}.png`);
        fs.writeFileSync(dest, p.png);
        return dest;
      });
      return ok(`Rendered ${outPaths.length} page(s):\n${outPaths.join('\n')}`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'edit_pdf_text',
  {
    title: 'Edit PDF text in place',
    description:
      'Rewrite or restyle specific text elements by their pdf_perceive ids — the rest of the design is untouched. ' +
      'Just pass {id, text}; merged fragments, OCR geometry, and subset/Type3 fonts are handled automatically ' +
      '(the tool preserves the real font when it can, otherwise masks the original and redraws in a matching ' +
      'built-in face). You can also change color/size, or set delete:true to remove an element.\n' +
      'Precondition: call pdf_perceive first to get current ids (they change after every edit — re-perceive ' +
      'between successive edits). After editing, verify with pdf_to_image.\n' +
      'When NOT to use: to permanently remove sensitive data use pdf_redact (edit only rewrites the visible ' +
      'text; it is not a redaction). To fill the same design repeatedly with different data, build a template ' +
      '(create_pdf_template) instead of editing each copy.\n' +
      'Safety: the tool aborts rather than return a document where the edit corrupted unrelated text.',
    inputSchema: {
      path: z.string().describe('Absolute path to the PDF.'),
      edits: z
        .array(
          z.object({
            id: z.string().describe('Element id from a fresh pdf_perceive of THIS file.'),
            text: z.string().optional().describe('Replacement text. Omit to keep the text and only change color/size.'),
            color: z.string().optional().describe('#rrggbb'),
            size: z.number().optional().describe('New font size in points.'),
            delete: z.boolean().optional().describe('Remove the element entirely (ignores text/color/size).'),
          }),
        )
        .min(1),
      filename: z.string().optional(),
    },
  },
  async ({ path: file, edits, filename }) => {
    try {
      const doc = await getPerception(file);
      const payload: TextEdit[] = edits.map((e) => {
        const hit = findElement(doc, e.id);
        if (!hit) throw new Error(`Element id "${e.id}" is not in the current perception of this PDF. Ids are recomputed on every pass and go stale after any edit. Fix: call pdf_perceive on "${file}" again (use detail:"full" to see plain-text spans), then retry with an id from that fresh result.`);
        const { el, page } = hit;
        if (el.id.includes(':ocr:')) {
          const pt = bboxToPoints(el.bbox, page);
          return {
            id: e.id, ocr: true, text: e.delete ? '' : e.text,
            delete: e.delete, ...pt,
            bg: el.bg || '#ffffff',
            color: e.color || el.color,
            size: e.size || el.size,
            font: builtinFont(el.font),
          };
        }
        return { id: e.id, text: e.text, color: e.color, size: e.size, delete: e.delete, member_ids: el.member_ids };
      });
      const bytes = new Uint8Array(fs.readFileSync(file));
      const res = await getForge().pdf.editText(bytes, payload);
      // Integrity guard — never hand back a silently gutted document.
      const survival = await textSurvivalRatio(doc, res.buffer);
      if (survival < 0.7) {
        throw new Error(
          `Aborted: editing destroyed ~${Math.round((1 - survival) * 100)}% of the document's text ` +
          '(this PDF was itself generated by an edit/fill pass and cannot be re-edited in place yet). '
          + 'Options: edit the ORIGINAL source PDF, or re-render the template with new values.',
        );
      }
      const out = writePdf(res.buffer, filename || path.basename(file).replace(/\.pdf$/i, '-edited'));
      return ok(`Edited ${edits.length} element(s) → ${out}`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'redact_pdf',
  {
    title: 'Redact a PDF — permanently remove sensitive data',
    description:
      'TRUE redaction: the targeted text is physically deleted from the file (not recoverable), then a black ' +
      'box is painted over its place. Use this to remove confidential data — IBANs, account numbers, emails, ' +
      'phones, names, amounts — before sharing a document.\n' +
      'Four ways to target, combine freely: semantics (["iban","email","phone",…] — the usual choice, let the ' +
      'perception decide), pattern (case-insensitive regex over element text, matched raw AND space-condensed ' +
      'so fragmented values still hit), element_ids (from a fresh pdf_perceive, for surgical control), or raw ' +
      'regions (normalized 0..1 top-left). At least one is required.\n' +
      'When NOT to use: to correct/replace text (not hide it) use pdf_edit_text; to cover with a white box ' +
      'rather than remove, that is not redaction — use edit delete instead.\n' +
      'Scanned/generated PDFs: the tool auto-detects when it cannot delete text in place (scans, Type3/subset ' +
      'fonts, template outputs) and falls back to rasterize+flatten so nothing survives under the box — you do ' +
      'not need to set flatten yourself, but you may force it. ALWAYS verify afterwards: re-run pdf_perceive ' +
      'with ocr:"force" on the output and confirm the sensitive text no longer appears (an OCR re-read is the ' +
      'real proof of irrecoverability). Returns the output path and exactly which texts were removed.',
    inputSchema: {
      path: z.string().describe('Absolute path to the PDF.'),
      semantics: z.array(z.string()).optional().describe('Semantic labels to redact, e.g. ["iban","email","phone"]. The high-level, recommended target — matches whatever pdf_perceive labelled.'),
      pattern: z.string().optional().describe('Case-insensitive regex over element text (tested raw and space-condensed). Use for values without a semantic label (e.g. "NIF ?:", a specific name).'),
      element_ids: z.array(z.string()).optional().describe('Exact ids from a fresh pdf_perceive — for surgical, hand-picked targets.'),
      regions: z
        .array(z.object({ page: z.number().int().min(1), x: z.number(), y: z.number(), width: z.number(), height: z.number() }))
        .optional()
        .describe('Raw rectangles, normalized 0..1 origin top-left — last resort when the value has no element/label (e.g. a blank area to cover).'),
      flatten: z
        .boolean()
        .optional()
        .describe('Force rasterize+flatten (200dpi). Usually unnecessary — the tool auto-flattens when in-place deletion is unsafe. Set true only to be certain a scan/image page leaves nothing under the boxes.'),
      filename: z.string().optional(),
    },
  },
  async ({ path: file, element_ids, pattern, semantics, regions, flatten, filename }) => {
    try {
      const doc = await getPerception(file);
      const targets: { page: number; el: PerceiveElement }[] = [];
      const re = pattern ? new RegExp(pattern, 'i') : undefined;
      for (const p of doc.pages) {
        for (const el of p.elements) {
          const byId = element_ids?.includes(el.id);
          // Test raw AND condensed text: extraction fragments values with
          // stray inner spaces ("BF-B BD-2023-A-0099") that defeat raw regexes.
          const byPattern = re ? re.test(el.text) || re.test(el.text.replace(/\s+/g, '')) : false;
          const bySemantic = semantics?.includes(el.semantic || '');
          if (byId || byPattern || bySemantic) targets.push({ page: p.page, el });
        }
      }
      const pad = 0.004;
      const all: RedactRegion[] = targets.map(({ page, el }) => ({
        page,
        x: Math.max(0, el.bbox[0] - pad),
        y: Math.max(0, el.bbox[1] - pad),
        width: el.bbox[2] + 2 * pad,
        height: el.bbox[3] + 2 * pad,
      }));
      for (const r of regions ?? []) all.push(r);
      if (!all.length) {
        const present = [...new Set(doc.pages.flatMap((p) => p.elements.map((e) => e.semantic).filter(Boolean)))];
        return fail(new Error(
          `Nothing matched, so nothing was redacted. Your target hit zero elements. ` +
          `Semantic labels actually present in this PDF: [${present.join(', ') || 'none'}]. ` +
          `Fix: call pdf_perceive (detail:"full") to see the real element texts/labels, then retry — ` +
          `use \`semantics\` for labelled data, or \`pattern\` (regex) for values without a label. ` +
          `If the doc is a scan with no labels, perceive already OCRs it; target by pattern or element_ids.`,
        ));
      }
      const bytes = new Uint8Array(fs.readFileSync(file));
      let res = await getForge().pdf.redact(bytes, all);
      let note = '';
      // Integrity + completeness guard. Corruption: far more text vanished
      // than we targeted (pdfium couldn't safely regenerate this file). Leak:
      // a targeted text is STILL extractable — e.g. Type3-font spans, which
      // the engine cannot blank (type3_skipped) and only covers with a box.
      // Either way: fall back to the raster path (rasterize the ORIGINAL,
      // redact the raster, flatten).
      const targeted = targets.length / Math.max(1, doc.pages.reduce((n, p) => n + p.elements.length, 0));
      const after = await getForge().pdf.perceive(res.buffer, { detail: 'full', ocr: 'off' });
      const countEls = (d: PerceiveResult) => d.pages.reduce((n, p) => n + p.elements.length, 0);
      const survival = countEls(doc) === 0 ? 1 : countEls(after) / countEls(doc);
      const cond = (s: string) => s.replace(/\s+/g, '');
      const afterTexts = new Set(after.pages.flatMap((p) => p.elements.map((e) => cond(e.text))));
      const leaked = targets.some((t) => t.el.text.trim().length > 2 && afterTexts.has(cond(t.el.text)));
      let mustFlatten = flatten ?? false;
      if (survival < 0.9 - targeted || leaked) {
        const imgs = await getForge().pdf.toImage(bytes, { dpi: 200 });
        const raster = await getForge().pdf.fromImages(imgs.pages.map((p) => p.png));
        res = await getForge().pdf.redact(new Uint8Array(raster.buffer), all);
        mustFlatten = true; // pixels survive under boxes on a raster — always flatten
        note = '\nNote: source is a generated/edited PDF that cannot be redacted in place (text layer would corrupt); pages were rasterized first (200dpi).';
      }
      if (mustFlatten) {
        const imgs = await getForge().pdf.toImage(res.buffer, { dpi: 200 });
        res = await getForge().pdf.fromImages(imgs.pages.map((p) => p.png));
        note += '\nFlattened: pages rasterized, no pixels survive under the boxes.';
      }
      const out = writePdf(res.buffer, filename || path.basename(file).replace(/\.pdf$/i, '-redacted'));
      const what = targets.map((t) => `p.${t.page} ${JSON.stringify(t.el.text)}`).join('\n');
      return ok(`Redacted ${all.length} region(s) → ${out}\n${what || '(raw regions only)'}${note}`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'place_signature',
  {
    title: 'Place a signature / stamp / logo image',
    description:
      'Burn an image (a signature, a stamp, a logo) onto the page at the right spot. Three ways to position, ' +
      'in order of preference:\n' +
      '1. anchor_text — the robust choice: name the label to sign under/at ("Signature", "Le Directeur", ' +
      '"Fait à"). The tool finds it via pdf_perceive and places the image relative to that line (the bottom-' +
      'most match wins, so a closing name beats a letterhead).\n' +
      '2. nothing — defaults to the perceived signature_area region if the document has one.\n' +
      '3. bbox — explicit [x,y,w,h] normalized 0..1 top-left, when you have looked at the page (pdf_to_image) ' +
      'and want pixel control.\n' +
      'IMAGE FORMAT MATTERS: use a PNG with a TRANSPARENT background. A white-background image will paint an ' +
      'opaque rectangle that hides the signature line and any text beneath it. Aspect ratio is preserved from ' +
      'the PNG. After placing, verify with pdf_to_image.\n' +
      'When NOT to use: to add free text (a typed name, a date) use pdf_edit_text or generate the text into a ' +
      'small PDF; this tool is for images.',
    inputSchema: {
      path: z.string().describe('Absolute path to the PDF to sign.'),
      image_path: z.string().describe('Absolute path to the image. PNG with transparent background strongly preferred.'),
      anchor_text: z.string().optional().describe('Preferred: label to anchor at, case-insensitive substring (e.g. "Directeur"). Bottom-most match wins.'),
      page: z.number().int().min(1).optional().describe("1-based page. Default: the anchor's page, else the last page."),
      bbox: z.array(z.number()).length(4).optional().describe('Explicit [x,y,w,h] normalized 0..1 top-left. Use after inspecting the page with pdf_to_image.'),
      width: z.number().optional().describe('Signature width as a fraction of page width (default 0.18 ≈ 18%). Height follows the image aspect ratio.'),
      filename: z.string().optional(),
    },
  },
  async ({ path: file, image_path, anchor_text, page, bbox, width, filename }) => {
    try {
      const doc = await getPerception(file);
      const imgBuf = fs.readFileSync(image_path);
      const dims = pngSize(imgBuf);
      const aspect = dims ? dims.h / dims.w : 1 / 3;
      const w = width ?? 0.18;
      let target: { page: number; x: number; y: number } | undefined;
      let anchorDesc = '';
      const condensed = (s: string) => s.replace(/\s+/g, '').toLowerCase();

      const sigH = (p: PerceivePage) =>
        w * (pngSize(imgBuf) ? pngSize(imgBuf)!.h / pngSize(imgBuf)!.w : 1 / 3) * (p.width / p.height);

      /** Place relative to a label line: certificates sign ABOVE a bottom-of-page
       *  title ("DIRECTEUR GÉNÉRAL"), forms sign BELOW a mid-page "Signature:". */
      const aroundLine = (p: PerceivePage, line: [number, number, number, number]) => {
        const cy = line[1] + line[3] / 2;
        const y = cy > 0.82 ? line[1] - sigH(p) - 0.012 : line[1] + line[3] + 0.008;
        return { page: p.page, x: line[0], y: Math.max(0, y) };
      };

      /** Signature blocks often stack "Title / (rule) / Name": the signature
       *  belongs in the largest INTERNAL gap between the block's own lines.
       *  Single-line blocks fall back to aroundLine. */
      const placeInBlock = (p: PerceivePage, ids: string[]) => {
        const els = ids.map((id) => p.elements.find((e) => e.id === id)).filter(Boolean) as PerceiveElement[];
        const lines: [number, number, number, number][] = [];
        for (const el of els.sort((a, b) => a.bbox[1] - b.bbox[1])) {
          const last = lines[lines.length - 1];
          if (last && Math.abs(el.bbox[1] + el.bbox[3] / 2 - (last[1] + last[3] / 2)) < Math.max(last[3], el.bbox[3])) {
            const x0 = Math.min(last[0], el.bbox[0]);
            const y0 = Math.min(last[1], el.bbox[1]);
            const x1 = Math.max(last[0] + last[2], el.bbox[0] + el.bbox[2]);
            const y1 = Math.max(last[1] + last[3], el.bbox[1] + el.bbox[3]);
            lines[lines.length - 1] = [x0, y0, x1 - x0, y1 - y0];
          } else {
            lines.push([...el.bbox] as [number, number, number, number]);
          }
        }
        if (lines.length < 2) return aroundLine(p, lines[0]);
        let gap = { top: 0, size: -1, x: lines[0][0], width: lines[0][2] };
        for (let i = 0; i < lines.length - 1; i++) {
          const top = lines[i][1] + lines[i][3];
          const size = lines[i + 1][1] - top;
          if (size > gap.size) {
            gap = {
              top, size,
              x: Math.min(lines[i][0], lines[i + 1][0]),
              width: Math.max(lines[i][2], lines[i + 1][2]),
            };
          }
        }
        const h = sigH(p);
        return {
          page: p.page,
          x: gap.x + Math.max(0, (gap.width - w) / 2),
          y: Math.max(0, gap.top + (gap.size - h) / 2),
        };
      };

      if (bbox) {
        target = { page: page ?? doc.pages[doc.pages.length - 1]?.page ?? 1, x: bbox[0], y: bbox[1] };
        anchorDesc = 'explicit bbox';
      } else {
        const needle = anchor_text ? condensed(anchor_text) : undefined;
        // 1) signature_area regions (line-level detection survives letter-spacing);
        //    with an anchor, pick the region whose label text contains it.
        outer: for (const p of doc.pages) {
          if (page && p.page !== page) continue;
          for (const region of p.regions.filter((r) => r.label === 'signature_area')) {
            // Join in element_ids order (x-sorted by the perceiver): tiny y jitter
            // between letter-spaced shards scrambles any y-then-x resort.
            const byId = new Map(p.elements.map((e) => [e.id, e]));
            const labelText = condensed(region.element_ids.map((id) => byId.get(id)?.text ?? '').join(''));
            if (needle && !labelText.includes(needle)) continue;
            target = placeInBlock(p, region.element_ids);
            anchorDesc = `signature_area ${JSON.stringify(labelText.slice(0, 40))}`;
            break outer;
          }
        }
        // 2) fall back to a raw element-text anchor match. A name/label often
        //    appears several times (letterhead + closing) — signatures belong
        //    at the BOTTOM, so keep the last match in reading order.
        if (!target && needle) {
          let best: { p: PerceivePage; el: PerceiveElement } | undefined;
          for (const p of doc.pages) {
            if (page && p.page !== page) continue;
            for (const el of p.elements) {
              if (condensed(el.text).includes(needle)) best = { p, el };
            }
          }
          if (best) {
            target = aroundLine(best.p, best.el.bbox);
            anchorDesc = `anchored at ${JSON.stringify(best.el.text)} (p.${best.p.page})`;
          }
        }
        if (!target) {
          const labels = [...new Set(doc.pages.flatMap((p) => p.regions.map((r) => r.label)))];
          throw new Error(anchor_text
            ? `Anchor text "${anchor_text}" was not found on ${page ? `page ${page}` : 'any page'}. Fix: call pdf_perceive (detail:"full") to read the exact label near the signing spot and pass that as anchor_text, or look at the page with pdf_to_image and pass an explicit bbox [x,y,w,h].`
            : `No signature_area was detected in this document (regions found: [${labels.join(', ') || 'none'}]). Fix: pass anchor_text (the label to sign under, e.g. "Signature"), or pdf_to_image the page and pass an explicit bbox.`);
        }
      }

      const pg = doc.pages.find((p) => p.page === target!.page);
      const pageAspect = pg ? pg.width / pg.height : 1 / 1.414;
      const h = w * aspect * pageAspect; // keep the image's pixel aspect on the page
      const objects: AnnotateObject[] = [{
        type: 'image',
        page: target.page,
        x: Math.min(target.x, 1 - w),
        y: Math.min(target.y, 1 - h),
        w, h,
        src: imgBuf.toString('base64'),
      }];
      const bytes = new Uint8Array(fs.readFileSync(file));
      const res = await getForge().pdf.annotate(bytes, objects);
      const out = writePdf(res.buffer, filename || path.basename(file).replace(/\.pdf$/i, '-signed'));
      return ok(`Signature placed on p.${target.page} (${anchorDesc}) → ${out}`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'fill_pdf_form',
  {
    title: 'Fill a flat form by label (write text, tick checkboxes)',
    description:
      'Fill a printable / flat form — the kind with labels and dotted lines ("Nom : …………", "☐ Secteur privé") ' +
      'that is NOT a fillable AcroForm. You give {label, value} pairs and the tool finds each label via ' +
      'pdf_perceive and writes the value right after it (on the dotted line); pass check:true to tick the ' +
      "checkbox to the LEFT of a label. You never compute coordinates — the label is the anchor.\n" +
      'Workflow: pdf_perceive (or pdf_to_image) to read the exact field labels → call this with those labels → ' +
      'ALWAYS verify with pdf_to_image (checkbox placement is heuristic; nudge with dx/dy if a mark is off).\n' +
      'Disambiguation: a label that appears several times (e.g. "Adresse électronique") fills the first by ' +
      'reading order — pass a more specific label, or `occurrence` (2 = the second one), to target another.\n' +
      'When NOT to use: to change text that is ALREADY on the page use pdf_edit_text; to place a signature ' +
      'image use place_signature; for a real AcroForm with named fields this label-anchoring still works but is ' +
      'not needed.',
    inputSchema: {
      path: z.string().describe('Absolute path to the form PDF.'),
      fields: z
        .array(z.object({
          label: z.string().describe('The field label to anchor on, as it appears on the form (case-insensitive, spacing-tolerant), e.g. "Nom et Prénom", "Secteur privé".'),
          value: z.string().optional().describe('Text to write after the label. Omit when check:true.'),
          check: z.boolean().optional().describe('Tick a checkbox to the LEFT of this label (draws an ✗). Ignores value.'),
          occurrence: z.number().int().min(1).optional().describe('Which match to use when the label repeats (1 = first, default).'),
          dx: z.number().optional().describe('Nudge the placement right (+) / left (−), normalized 0..1. Use to correct a checkbox after looking at pdf_to_image.'),
          dy: z.number().optional().describe('Nudge the placement down (+) / up (−), normalized 0..1.'),
        }))
        .min(1),
      ink: z.string().optional().describe('Text/mark color #rrggbb (default #1a3566, a pen blue).'),
      filename: z.string().optional(),
    },
  },
  async ({ path: file, fields, ink, filename }) => {
    try {
      const doc = await getPerception(file);
      // Every element in reading order, with its page, for label anchoring.
      const flat: { el: PerceiveElement; page: PerceivePage }[] = [];
      for (const p of doc.pages) for (const el of p.elements) flat.push({ el, page: p });
      // Fold whitespace, case AND diacritics so "Secteur privé" matches the form's
      // "SECTEUR PRIVE" — French forms rarely accent their uppercase labels.
      const cond = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '').toLowerCase();
      const color = ink || '#1a3566';
      const objects: AnnotateObject[] = [];
      const done: string[] = [];
      const missing: string[] = [];
      // An element is consumed once filled, so a later field whose label is a
      // SUBSTRING of an earlier one (e.g. "Nom et prénom" ⊂ "Nom et Prénom/
      // raison sociale") skips the taken field and lands on its own — no need for
      // the agent to disambiguate the common case.
      const used = new Set<string>();
      // Dotted-line elements (a field's writing line is its own element, mostly
      // "…" / "."). They give the EXACT writable start-x and baseline — far more
      // reliable than deriving position from the label, whose width the perceiver
      // sometimes under-measures.
      const isDots = (t: string) => {
        const s = t.replace(/\s+/g, '');
        return s.length >= 3 && [...s].filter((c) => '.…·'.includes(c)).length / s.length > 0.6;
      };
      const dotted = flat.filter((h) => isDots(h.el.text));

      // Real glyph advances (AFM units/1000) so a redrawn label prefix and the
      // value that follows it sit at the true typeset width — a flat 0.5em/char
      // overshoots long labels ("Date de naissance :") and leaves a gap.
      const TIMES_W: Record<string, number> = { ' ': 250, '!': 333, '"': 408, '#': 500, $: 500, '%': 833, '&': 778, "'": 180, '(': 333, ')': 333, '*': 500, '+': 564, ',': 250, '-': 333, '.': 250, '/': 278, ':': 278, ';': 278, '?': 444, '@': 921, A: 722, B: 667, C: 667, D: 722, E: 611, F: 556, G: 722, H: 722, I: 333, J: 389, K: 722, L: 611, M: 889, N: 722, O: 722, P: 556, Q: 722, R: 667, S: 556, T: 611, U: 722, V: 722, W: 944, X: 722, Y: 722, Z: 611, a: 444, b: 500, c: 444, d: 500, e: 444, f: 333, g: 500, h: 500, i: 278, j: 278, k: 500, l: 278, m: 778, n: 500, o: 500, p: 500, q: 500, r: 333, s: 389, t: 278, u: 500, v: 500, w: 722, x: 500, y: 500, z: 444 };
      const HELV_W: Record<string, number> = { ' ': 278, '!': 278, '"': 355, '#': 556, $: 556, '%': 889, '&': 667, "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278, ':': 278, ';': 278, '?': 556, '@': 1015, A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611, a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500 };
      const DIGIT = { times: 500, courier: 600, helvetica: 556 } as const;
      // Advance width of `str` at `pt`, in normalized page-width units.
      const advW = (str: string, fam: 'times' | 'helvetica' | 'courier', pt: number, pageW: number) => {
        const map = fam === 'times' ? TIMES_W : HELV_W;
        let u = 0;
        for (const ch of str) {
          if (fam === 'courier') u += 600;
          else if (ch >= '0' && ch <= '9') u += DIGIT[fam];
          else u += map[ch] ?? map[ch.normalize('NFD')[0]] ?? 500; // strip accents, else avg
        }
        return (u / 1000) * pt / pageW;
      };

      for (const f of fields) {
        const needle = cond(f.label);
        const hits = flat.filter((h) => cond(h.el.text).includes(needle));
        const fresh = hits.filter((h) => !used.has(h.el.id));
        const pick = (fresh.length ? fresh : hits)[(f.occurrence ?? 1) - 1];
        if (!pick) { missing.push(f.label); continue; }
        used.add(pick.el.id);
        const { el, page } = pick;
        const [x, y, w, h] = el.bbox;
        // Match the LABEL's own typography so the fill reads as part of the form.
        const size = Math.min(14, Math.max(8, el.size && el.size > 0 ? el.size : 10));
        const fn = (el.font || '').toLowerCase();
        const fontFamily = /times|serif|roman|georgia|palatino|garamond|minion|book/.test(fn) ? 'times'
          : /courier|mono|consol/.test(fn) ? 'courier' : 'helvetica';
        const bold = /bold|black|heavy|semibold/.test(fn);
        const italic = /italic|oblique/.test(fn);
        const dx = f.dx ?? 0;
        const dy = f.dy ?? 0;
        if (f.check || f.value === undefined) {
          // Prefer the ACTUAL checkbox square perceive detected on the label's
          // row, just to its left — draw the X centered inside it (no guessing).
          // The built-in fonts have no ✗ (U+2717) glyph (renders as "ÿ"), so use
          // an ASCII "X". Fall back to a label-relative offset only if no box was
          // detected; dx/dy always nudge.
          const boxes = (page.checkboxes ?? [])
            .filter((b) => Math.abs((b.bbox[1] + b.bbox[3] / 2) - (y + h / 2)) < 0.02 && b.bbox[0] < x + 0.02)
            .sort((a, b) => b.bbox[0] - a.bbox[0]); // nearest to the left of the label
          const box = boxes[0];
          if (box) {
            const cx = box.bbox[0] + box.bbox[2] / 2;
            const cy = box.bbox[1] + box.bbox[3] / 2;
            const bs = box.bbox[3] * page.height; // box side in points
            const fs = Math.max(7, bs * 1.15);    // X sized to fill the box
            objects.push({
              type: 'text', page: page.page,
              x: cx - (0.3 * fs) / page.width + dx,        // centre the glyph horizontally
              y: cy - (0.60 * fs) / page.height + dy,      // centre it vertically in the box (measured)
              text: 'X', fontSize: fs, color, bold: true,
            });
          } else {
            objects.push({
              type: 'text', page: page.page,
              x: Math.max(0, x - (2.2 * size) / page.width + dx),
              y: Math.max(0, y - (0.16 * size) / page.height + dy),
              text: 'X', fontSize: size * 1.05, color, bold: true,
            });
          }
          done.push(`☑ ${f.label}${box ? '' : ' (no box detected — placed by label offset; nudge with dx/dy if off)'}`);
        } else {
          // Baseline anchor: label bbox TOP + a fixed offset scaled by FONT SIZE
          // (not bbox height, which varies with descenders and caused per-field
          // drift). Same size → same offset → consistent alignment everywhere.
          void h;
          // Baseline y (annotate draws the baseline at fy + size/H below the top).
          // The value-vs-label offset is NOT purely proportional to size — it also
          // depends on the font's ascent metrics — so a single ×size constant
          // drifts across fonts (Palatino 11pt vs Times 8.7pt). This 2-parameter
          // calibration (const + size term, in points) measures to ~0px on both;
          // size clamped to the 8–14pt range real form labels live in.
          const sz = Math.min(14, Math.max(8, size));
          const baselinePt = 0.95 * sz - 13.4;

          // Build the WRITING LINES for this field: the dotted line on the
          // label's row, then consecutive continuation dotted lines below it —
          // a value too long for one line WRAPS onto them. A continuation line
          // is a dotted element on an otherwise-empty row (nothing to its left);
          // a dotted line preceded by a label (e.g. "RCCM: …") belongs to the
          // NEXT field, so it stops the chain.
          type WLine = { sx: number; ex: number; top: number; h: number; ty: number };
          const startsWithDots = (t: string) => /^\s*[.…]/.test(t);
          const rowHasLabelLeft = (dtop: number, dstart: number) => flat.some((e) =>
            e.page.page === page.page && !isDots(e.el.text) && e.el.text.trim().length > 1
            && Math.abs(e.el.bbox[1] - dtop) < 0.008 && e.el.bbox[0] < dstart - 0.006);

          const wlines: WLine[] = [];
          const fy0 = y + baselinePt / page.height + dy;
          // A combined "label + …dots" element (case A) reports its bbox top
          // ~0.3em LOWER than a pure-label element (case B) — same font/size,
          // different reported top. baselinePt is calibrated on case A, so a
          // pure label needs the value pushed down ~0.3em to share its baseline.
          const fy0B = fy0 + (0.30 * sz) / page.height;

          // FIRST line — two layouts:
          //  A) the label element is ITSELF dotted ("Nom : ……") → the dots are
          //     the writing area; place the value after the label prefix.
          //  B) the label is a pure label ("Adresse :") → the writing line is a
          //     SEPARATE dotted element on the same row, to its right.
          if (isDots(el.text)) {
            // Keep the ORIGINAL label untouched (so it matches the pure-label
            // rows exactly), mask ONLY the dotted run, and place the value tight
            // after the label. advW gives the true typeset advance of the label
            // prefix, so the mask starts right where the dots begin — no stray
            // dot survives and the label's last glyph is never clipped.
            const prefixRaw = el.text.match(/^[^.…]*/)?.[0] ?? ''; // incl. trailing spaces
            const prefixVis = prefixRaw.replace(/\s+$/, '');
            const dotsStart = x + advW(prefixRaw, fontFamily, size, page.width);
            const mx = Math.max(0, dotsStart - 0.002);
            objects.push({
              type: 'rect', page: page.page,
              x: mx, y: Math.max(0, y - 0.004),
              w: Math.min((x + w) - mx + 0.004, 0.995 - mx), h: h + 0.008,
              color: '#ffffff', fill: '#ffffff', strokeWidth: 0,
            });
            objects.push({
              type: 'text', page: page.page,
              x: x + advW(prefixVis + ' ', fontFamily, size, page.width) + dx, y: Math.max(0, fy0),
              text: f.value, fontSize: size, color, fontFamily, bold, italic,
            });
            done.push(`${f.label} → ${JSON.stringify(f.value)}`);
            continue;
          } else {
            const first = dotted
              .filter((d) => d.page.page === page.page && !used.has(d.el.id)
                && Math.abs(d.el.bbox[1] - y) < 0.009 && d.el.bbox[0] >= x + w - 0.04)
              .sort((a, b) => a.el.bbox[0] - b.el.bbox[0])[0];
            if (first) {
              used.add(first.el.id);
              const [fx0, ft, fw, fhh] = first.el.bbox;
              // ty anchors on the LABEL's baseline (fy0), NOT the dotted line's
              // top — the label and its dotted line share a row but their bbox
              // tops differ slightly, and the eye aligns value-to-label.
              // A real dotted writing line is present: the value sits on it, and
              // baselinePt already lands the value on the label's baseline (0px on
              // the CIL Palatino form). No pure-label nudge here.
              wlines.push({ sx: fx0 + 0.001 + dx, ex: fx0 + fw, top: ft, h: fhh, ty: fy0 });
            } else {
              // No dotted line: the value floats on the label's own row. Here the
              // pure-label bbox-top nudge (fy0B) is needed to share the baseline
              // (verified on the fiche "Adresse" fallback row).
              wlines.push({ sx: Math.min(x + w + (0.4 * size) / page.width + dx, 0.98), ex: 0.985, top: y, h, ty: fy0B });
            }
          }

          // CONTINUATION lines below: PURE dotted elements (start with dots, no
          // label prefix) on an otherwise-empty row. A "Prénom : ……" line has a
          // label prefix → it's the NEXT field, not a continuation, so it stops
          // the chain.
          {
            let lastBottom = wlines[0].top + wlines[0].h;
            for (const d of dotted
              .filter((d) => d.page.page === page.page && !used.has(d.el.id)
                && d.el.bbox[1] > wlines[0].top + 0.003 && startsWithDots(d.el.text))
              .sort((a, b) => a.el.bbox[1] - b.el.bbox[1])) {
              const [dx0, dt, dw, dh] = d.el.bbox;
              if (dt - lastBottom > 0.014) break;
              if (dt - lastBottom < -0.004) continue;
              if (rowHasLabelLeft(dt, dx0)) break;
              used.add(d.el.id);
              // Continuation rows have no label: sit the value on the dots'
              // baseline (dotted bbox bottom), value baseline = ty + size/H.
              wlines.push({ sx: dx0 + 0.001, ex: dx0 + dw, top: dt, h: dh, ty: dt + dh - size / page.height });
              lastBottom = dt + dh;
            }
          }

          // Greedy word-wrap across the lines (conservative glyph width so text
          // never spills past a line's end).
          const words = f.value.split(/\s+/).filter(Boolean);
          const spaceW = advW(' ', fontFamily, size, page.width);
          let wi = 0, usedLines = 0;
          for (let li = 0; li < wlines.length && wi < words.length; li++) {
            const L = wlines[li];
            const avail = L.ex - L.sx;
            let text = '', cur = 0;
            while (wi < words.length) {
              const add = (text ? spaceW : 0) + advW(words[wi], fontFamily, size, page.width);
              if (text && cur + add > avail) break; // keep ≥1 word per line
              text += (text ? ' ' : '') + words[wi];
              cur += add; wi++;
            }
            objects.push({
              type: 'rect', page: page.page,
              x: Math.max(0, L.sx - 0.004), y: Math.max(0, L.top - 0.004),
              w: Math.min((L.ex - L.sx) + 0.008, 0.995 - Math.max(0, L.sx - 0.004)), h: L.h + 0.008,
              color: '#ffffff', fill: '#ffffff', strokeWidth: 0,
            });
            objects.push({
              type: 'text', page: page.page,
              x: L.sx, y: Math.max(0, L.ty), text, fontSize: size, color, fontFamily, bold, italic,
            });
            usedLines++;
          }
          const overflow = wi < words.length;
          done.push(`${f.label} → ${JSON.stringify(f.value)}`
            + (usedLines > 1 ? ` (wrapped on ${usedLines} lines)` : '')
            + (overflow ? ` ⚠ too long for the ${wlines.length} available line(s); tail not placed` : ''));
        }
      }

      if (!objects.length) {
        const labels = flat.filter((h) => h.el.text.trim().length > 2).map((h) => h.el.text.trim()).slice(0, 40);
        return fail(new Error(
          `No field label matched, so nothing was filled. Labels actually on this form: ` +
          `[${labels.join(' | ')}]. Fix: call pdf_perceive (detail:"full") to read exact labels, then retry ` +
          `with labels copied from there.`,
        ));
      }

      if (process.env.FILL_DEBUG) {
        for (const o of objects) if (o.type === 'text') console.error(`TEXT y=${(o.y as number).toFixed(4)} x=${(o.x as number).toFixed(4)} sz=${o.fontSize} ${JSON.stringify((o.text as string).slice(0, 24))}`);
      }
      const bytes = new Uint8Array(fs.readFileSync(file));
      const res = await getForge().pdf.annotate(bytes, objects);
      const out = writePdf(res.buffer, filename || path.basename(file).replace(/\.pdf$/i, '-filled'));
      let note = `Filled ${done.length} field(s) → ${out}\n${done.join('\n')}`;
      if (missing.length) note += `\n\n⚠ Not found (skipped): ${missing.join(', ')} — call pdf_perceive to see exact labels, then retry these.`;
      note += `\n\nVerify with pdf_to_image (adjust checkbox marks via dx/dy if needed).`;
      return ok(note);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'strip_pdf_watermark',
  {
    title: 'Strip a text watermark',
    description:
      'Remove overlay text watermarks (the big rotated "DRAFT" / "CONFIDENTIEL" / "Generated by…" blocks) at ' +
      'the structure level — no white patch, the rest of the page is untouched. It works by dropping text ' +
      'drawn above a font-size threshold; run pdf_perceive first and check which elements carry watermark:true ' +
      'to confirm what will go, and to read their font size if you need to tune minFont.\n' +
      'When NOT to use: for a raster/image watermark baked into a scan (no text layer) this cannot help — ' +
      'there is nothing structural to remove. For a small-font mark, lower minFont, but beware of deleting ' +
      'legitimate body text at the same size.',
    inputSchema: {
      path: z.string().describe('Absolute path to the PDF.'),
      minFont: z.number().int().optional().describe('Only text drawn at ≥ this size (points) is removed. Default 36 (watermarks are large). Lower it for a smaller mark — but too low deletes real text.'),
      filename: z.string().optional(),
    },
  },
  async ({ path: file, minFont, filename }) => {
    try {
      const bytes = new Uint8Array(fs.readFileSync(file));
      const res = await getForge().pdf.stripWatermark(bytes, minFont);
      const out = writePdf(res.buffer, filename || path.basename(file).replace(/\.pdf$/i, '-clean'));
      return ok(`Watermark stripped → ${out}`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'create_pdf_template',
  {
    title: 'Turn a designed PDF into a reusable template',
    description:
      'Take ANY already-designed PDF — an exported invoice, a Canva flyer, a scanned form — and turn it into a ' +
      'fillable template WITHOUT redesigning it. You mark existing perceived elements as named variables; the ' +
      'design stays byte-for-byte, only those spots become fillable. Then fill_pdf_template mass-produces copies ' +
      'with new data. This is the product\'s core capability ("templates from any PDF, not just ones we made").\n' +
      'Workflow: pdf_perceive the base PDF → pick the elements to make variable (e.g. the id of "Karim ' +
      'OUÉDRAOGO" → variable "beneficiary") → call this. Each variable = {name, element_id}; the element\'s ' +
      'current text becomes the default. Returns the template id (feed it to fill_pdf_template).\n' +
      'Note: this is the IMPORTED-PDF template system (the moat), distinct from the HTML/blocks templates ' +
      'managed by list_templates / generate_pdf_from_template.',
    inputSchema: {
      path: z.string().describe('Absolute path to the base PDF (the design to templatize).'),
      name: z.string().describe('A human name for the template, e.g. "Attestation de virement".'),
      variables: z
        .array(z.object({
          name: z.string().describe('Variable name you will fill by, e.g. "client_name", "amount".'),
          element_id: z.string().describe('Element id from a fresh pdf_perceive of the base PDF — the spot to make fillable.'),
          default: z.string().optional().describe("Default value; defaults to the element's current text."),
        }))
        .min(1),
    },
  },
  async ({ path: file, name, variables }) => {
    try {
      const doc = await getPerception(file);
      const vars: PDFTemplateVariable[] = variables.map((v) => {
        const hit = findElement(doc, v.element_id);
        if (!hit) throw new Error(`Element id "${v.element_id}" (for variable "${v.name}") is not in this PDF's current perception. Fix: call pdf_perceive (detail:"full") on "${file}", copy the exact id of the spot you want fillable, and retry.`);
        const { el, page } = hit;
        const pt = bboxToPoints(el.bbox, page);
        return {
          name: v.name,
          span_id: el.id,
          source: el.source,
          default: v.default ?? el.text,
          x: pt.x, y: pt.y, w: pt.w, h: pt.h,
          bg: el.bg || '#ffffff',
          color: el.color || '#111827',
          size: el.size,
          font: builtinFont(el.font),
          member_ids: el.member_ids,
        };
      });
      const bytes = new Uint8Array(fs.readFileSync(file));
      const created = await getForge().pdfTemplates.create({ name, pdf: bytes, variables: vars });
      return ok(`Template created: id=${created.id} slug=${created.slug} with ${vars.length} variable(s): ${vars.map((v) => v.name).join(', ')}`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'fill_pdf_template',
  {
    title: 'Fill an imported-PDF template',
    description:
      'Produce a finished PDF from an imported-PDF template (one made with create_pdf_template): same design, ' +
      'new data. This is how you mass-generate — call it once per record (per client, per invoice…). Text is ' +
      'drawn by mask+redraw in a matching built-in font, so every character renders correctly regardless of the ' +
      'original embedded font. Returns the generated PDF path.\n' +
      'First call list_pdf_templates to get the template id and its exact variable names; pass a value for each. ' +
      'Omitted variables keep their default.\n' +
      'When NOT to use: for a template you built from HTML in the dashboard, use generate_pdf_from_template.',
    inputSchema: {
      template: z.string().describe('Template id from create_pdf_template or list_pdf_templates.'),
      variables: z.record(z.string(), z.string()).describe('Values keyed by the template\'s variable names (see list_pdf_templates). Missing keys keep their default.'),
      filename: z.string().optional(),
    },
  },
  async ({ template, variables, filename }) => {
    try {
      const res = await getForge().pdfTemplates.render(template, variables);
      const out = writePdf(res.buffer, filename);
      return ok(`Filled template → ${out} (${res.buffer.length} bytes).`);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  'list_pdf_templates',
  {
    title: 'List imported-PDF templates',
    description:
      'List the imported-PDF templates for this account — each with its id, name, page count, and the exact ' +
      'variable names to fill. Call this before fill_pdf_template so you pass the right variable names (guessing ' +
      'a name silently leaves that field at its default).\n' +
      'These are templates made from existing PDFs (create_pdf_template). Not the HTML/blocks templates — those ' +
      'are list_templates. Returns an empty list if none exist yet.',
    inputSchema: {},
  },
  async () => {
    try {
      const rows = await getForge().pdfTemplates.list();
      const compact = rows.map((t) => ({
        id: t.id, name: t.name, slug: t.slug, pages: t.page_count,
        variables: (t.variables || []).map((v) => v.name),
      }));
      return ok(JSON.stringify(compact, null, 2));
    } catch (e) {
      return fail(e);
    }
  },
);

/* ── Start ─────────────────────────────────────────────────── */

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdout is reserved for the MCP protocol; log to stderr only.
  console.error(`pdfforge MCP server ready (output dir: ${OUTPUT_DIR})`);
}

main().catch((e) => {
  console.error('Fatal:', e);
  process.exit(1);
});
