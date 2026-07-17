# @pdfforge/core

TypeScript/JavaScript client for the [pdfforge](https://pdf-forge.dev) API — generate pixel-perfect PDFs from HTML, URLs and templates, plus a full PDF toolkit (merge, split, redact, fill forms, perceive…).

## Install

```bash
npm i @pdfforge/core
```

## Usage

```ts
import { PDFForge } from '@pdfforge/core';

const forge = new PDFForge({ apiKey: process.env.PDFFORGE_API_KEY! });
const { buffer } = await forge.html('<h1>Invoice</h1>', { format: 'A4' });
```

Get an API key at [pdf-forge.dev](https://pdf-forge.dev). MIT licensed.
