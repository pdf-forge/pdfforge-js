# @pdfforge/mcp

**The MCP server for pdfforge — let your AI agent generate pixel-perfect PDFs.**

A [Model Context Protocol](https://modelcontextprotocol.io) server that gives Claude, Cursor, and other MCP clients the ability to turn HTML or stored templates into real, print-quality PDFs (managed headless Chrome, smart page breaks, Tailwind). The agent describes the document; it gets a PDF file back.

## Setup

Get an API key at [pdf-forge.dev](https://pdf-forge.dev), then add the server to your client.

**Claude Desktop** — `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "pdfforge": {
      "command": "npx",
      "args": ["-y", "@pdfforge/mcp"],
      "env": {
        "PDFFORGE_API_KEY": "pf_live_xxxxxxxx",
        "PDFFORGE_OUTPUT_DIR": "~/Documents/pdfs"
      }
    }
  }
}
```

**Cursor** — Settings → MCP → Add new global MCP server, then paste the same block.

## Tools

| Tool | What it does |
|---|---|
| `generate_pdf_from_html` | Render an HTML string (Tailwind supported) → PDF file. |
| `generate_pdf_from_template` | Render a stored template by id/slug with JSON data → PDF file. |
| `list_templates` | List the templates available to your key (so the agent can discover them). |
| `get_template` | Get a template's data schema (so the agent knows which fields to pass). |
| `merge_pdfs` | Merge several PDF files into one. |
| `split_pdf` | Split a PDF into one file per page. |

Generated PDFs are written to `PDFFORGE_OUTPUT_DIR` (defaults to your temp dir) and the tool returns the file path.

## Configuration (env)

| Variable | Required | Description |
|---|---|---|
| `PDFFORGE_API_KEY` | ✅ | Your pdfforge API key (`pf_live_…` / `pf_test_…`). |
| `PDFFORGE_OUTPUT_DIR` | — | Where PDFs are written. Default: the OS temp dir. |
| `PDFFORGE_BASE_URL` | — | Override the API base URL (self-hosted / staging). |

## Example prompts

> "Generate an A4 PDF from this HTML invoice and save it to my desktop."

> "List my pdfforge templates, then render the `invoice` template with this order data."

## License

MIT
