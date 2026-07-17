// Dev driver: talk to the pdfforge MCP server over stdio, exactly like an AI
// agent would — useful to test tools end-to-end without an MCP host.
//   PDFFORGE_API_KEY=pf_... [PDFFORGE_BASE_URL=https://api.pdf-forge.dev] \
//   node dogfood-client.mjs <tool> '<json-args>' [<tool> '<json-args>' ...]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const transport = new StdioClientTransport({
  command: 'node',
  args: [path.join(here, 'dist/index.js')],
  env: { ...process.env },
});

const client = new Client({ name: 'dogfood', version: '0.0.1' });
await client.connect(transport);

const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) {
  const name = argv[i];
  const args = JSON.parse(argv[i + 1] || '{}');
  const res = await client.callTool({ name, arguments: args });
  console.log(`\n=== ${name} ===`);
  for (const c of res.content ?? []) console.log(c.text ?? c);
  if (res.isError) process.exitCode = 1;
}
await client.close();
