import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';

export interface RenderOptions {
  /**
   * Compile Tailwind LOCALLY (in your app, with YOUR tailwind.config) and inline
   * the exact CSS before returning — so any class renders identically to your app.
   * Requires `tailwindcss` + `postcss` installed. Default: `true` when present.
   */
  compileTailwind?: boolean;
  /** Your Tailwind config object (theme, plugins…). Falls back to a bare config. */
  tailwindConfig?: Record<string, unknown>;
  /** Pre-compiled CSS string to inline as-is (skips local compilation). */
  css?: string;
}

/**
 * Internal: render a JSX element to HTML and report whether Tailwind was inlined
 * (i.e. the document is self-contained and the API should NOT inject its base).
 */
export async function buildDocumentHTML(
  element: ReactElement,
  options: RenderOptions = {},
): Promise<{ html: string; selfContained: boolean }> {
  const { compileTailwind = true, tailwindConfig, css: providedCss } = options;
  const markup = renderToStaticMarkup(element);

  let css = providedCss;
  if (!css && compileTailwind) {
    css = await compileTailwindForHtml(markup, tailwindConfig);
  }

  if (css) {
    return { html: `<style>${css}</style>\n${markup}`, selfContained: true };
  }
  return { html: markup, selfContained: false };
}

/**
 * Render a JSX element to a self-contained HTML string — the react-email pattern
 * for PDF. Tailwind is compiled locally and inlined when available, so the output
 * is a complete document you can send with `forge.html(html, { tailwind: false })`,
 * inspect, snapshot, or store.
 *
 * @example
 * ```tsx
 * import { render, Document } from '@pdfforge/react';
 * const html = await render(<Document><Invoice data={order} /></Document>);
 * ```
 */
export async function render(element: ReactElement, options: RenderOptions = {}): Promise<string> {
  const { html } = await buildDocumentHTML(element, options);
  return html;
}

/**
 * Compile the exact Tailwind CSS for an HTML string, using the host app's config.
 * Uses `tailwindcss` + `postcss` if installed (dynamic import → optional dep).
 * Returns `undefined` if they're absent, so callers can fall back gracefully.
 */
async function compileTailwindForHtml(
  html: string,
  config?: Record<string, unknown>,
): Promise<string | undefined> {
  try {
    // Indirect specifiers → TS treats these as optional runtime deps (no type
    // resolution needed). Declared as optional peerDependencies.
    const pcSpec = 'postcss';
    const twSpec = 'tailwindcss';
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const [pc, tw]: [any, any] = await Promise.all([import(pcSpec), import(twSpec)]);
    const postcss = pc.default ?? pc;
    const tailwindcss = tw.default ?? tw;
    const result = await postcss([
      tailwindcss({ content: [{ raw: html, extension: 'html' }], ...(config ?? {}) }),
    ]).process('@tailwind base;\n@tailwind components;\n@tailwind utilities;', {
      from: undefined,
    });
    /* eslint-enable @typescript-eslint/no-explicit-any */
    return result.css as string;
  } catch {
    return undefined; // tailwindcss/postcss not installed, or v4 API mismatch
  }
}
