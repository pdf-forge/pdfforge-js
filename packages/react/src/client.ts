import { PDFForge as PDFForgeCore } from '@pdfforge/core';
import type { ReactElement } from 'react';
import type { PDFForgeConfig, PDFResult, GenerateHTMLOptions } from '@pdfforge/core';
import { buildDocumentHTML } from './render.js';

export interface FromJSXOptions extends GenerateHTMLOptions {
  /**
   * Compile Tailwind LOCALLY (in your app, with YOUR tailwind.config) and inline
   * the exact CSS before sending — so any class (custom theme, plugins, arbitrary
   * utilities) renders identically to your app. Requires `tailwindcss` + `postcss`
   * installed (peer deps). Default: `true` when those packages are present.
   */
  compileTailwind?: boolean;
  /** Your Tailwind config object (theme, plugins…). Falls back to a bare config. */
  tailwindConfig?: Record<string, unknown>;
  /** Pre-compiled CSS string to inline as-is (skips local compilation). */
  css?: string;
}

export class PDFForgeReact extends PDFForgeCore {
  constructor(apiKeyOrConfig: string | PDFForgeConfig) {
    super(apiKeyOrConfig);
  }

  /**
   * Generate a PDF from a React JSX element — reuse your real components + Tailwind.
   *
   * 1. `renderToStaticMarkup()` → HTML (no browser, no Chromium in your function).
   * 2. Tailwind is compiled LOCALLY against that HTML using your config, producing
   *    only the CSS actually used, and inlined → a self-contained document.
   * 3. The self-contained HTML is rendered to PDF by the API (real Chrome).
   *
   * @example
   * ```tsx
   * const forge = new PDFForge('pf_live_xxx');
   * const pdf = await forge.fromJSX(<Invoice order={order} />, { format: 'A4' });
   * ```
   */
  async fromJSX(element: ReactElement, options: FromJSXOptions = {}): Promise<PDFResult> {
    const { compileTailwind, tailwindConfig, css, ...gen } = options;
    const { html, selfContained } = await buildDocumentHTML(element, {
      compileTailwind,
      tailwindConfig,
      css,
    });

    if (selfContained) {
      // Tailwind already inlined → tell the API NOT to inject its base.
      return this.html(html, { ...gen, tailwind: false });
    }
    // Fallback: no local Tailwind available → let the API inject its base utilities.
    return this.html(html, { tailwind: true, ...gen });
  }
}

// Export as PDFForge for DX: import { PDFForge } from '@pdfforge/react'
export { PDFForgeReact as PDFForge };
