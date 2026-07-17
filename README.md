# pdfforge — JavaScript SDK

Official JavaScript/TypeScript packages for [**pdfforge**](https://pdf-forge.dev) — a developer-first PDF engine: generate pixel-perfect PDFs from HTML, URLs and templates, plus a full toolkit (merge, split, compress, redact, fill forms, perceive…).

The **server-side engine is closed-source** (hosted API). These **client packages are open-source** — audit them, read how they call the API, open issues and PRs.

## Packages

| Package | npm | What it is |
|---|---|---|
| [`@pdfforge/core`](packages/core) | `@pdfforge/core` | TypeScript client for the pdfforge API |
| [`@pdfforge/react`](packages/react) | `@pdfforge/react` | React components — render PDFs from JSX |
| [`@pdfforge/mcp`](packages/mcp) | `@pdfforge/mcp` | MCP server — give AI agents eyes & hands on PDFs |
| [`n8n-nodes-pdfforge`](packages/n8n-nodes-pdfforge) | `n8n-nodes-pdfforge` | n8n community node (22 PDF operations) |

## Quick start

```bash
npm i @pdfforge/core
```

```ts
import { PDFForge } from '@pdfforge/core';
const forge = new PDFForge({ apiKey: process.env.PDFFORGE_API_KEY! });
const { buffer } = await forge.html('<h1>Invoice</h1>', { format: 'A4' });
```

Get an API key at [pdf-forge.dev](https://pdf-forge.dev).

## Development

This is a pnpm + turbo monorepo.

```bash
pnpm install
pnpm build
```

## License

MIT © pdfforge
