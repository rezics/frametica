import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

async function readResponse(response, id) {
  if (!response.ok) throw new Error(`Neo MCP returned HTTP ${response.status}`);
  if (!response.headers.get('content-type')?.includes('text/event-stream')) return response.json();

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += value;
      for (let boundary = /\r?\n\r?\n/.exec(pending); boundary; boundary = /\r?\n\r?\n/.exec(pending)) {
        const data = pending
          .slice(0, boundary.index)
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        pending = pending.slice(boundary.index + boundary[0].length);
        if (!data.trim()) continue;
        const message = JSON.parse(data);
        if (message.id === id) return message;
      }
    }
    throw new Error('Neo closed the stream before responding');
  } finally {
    void reader.cancel().catch(() => {});
  }
}

export async function connectNeo(address = process.env.FRAMETICA_NEO_URL ?? 'http://127.0.0.1:9200/mcp') {
  const endpoint = new URL(address);
  if (
    !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) ||
    !['http:', 'https:'].includes(endpoint.protocol)
  ) {
    throw new Error('Use the local MCP URL shown in BrowserOS Neo');
  }
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  let nextId = 0;
  const send = (message) =>
    fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', ...message }),
      redirect: 'error',
      signal: AbortSignal.timeout(35000),
    });
  function unwrap(message) {
    if (message.error) throw new Error(message.error.message);
    return message.result;
  }
  const response = await send({
    id: ++nextId,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'frametica-dev', version: '1.0.0' },
    },
  });
  const init = unwrap(await readResponse(response, nextId));
  if (init.serverInfo?.name !== 'browseros-neo') throw new Error('The endpoint is not BrowserOS Neo');
  const session = response.headers.get('Mcp-Session-Id');
  if (session) headers['Mcp-Session-Id'] = session;
  headers['MCP-Protocol-Version'] = init.protocolVersion;
  const ready = await send({ method: 'notifications/initialized' });
  if (!ready.ok) throw new Error(`Neo MCP returned HTTP ${ready.status}`);

  async function request(method, params) {
    const id = ++nextId;
    return unwrap(await readResponse(await send({ id, method, params }), id));
  }

  return {
    list: () => request('tools/list', {}),
    async call(name, args = {}) {
      const result = await request('tools/call', { name, arguments: args });
      if (result.isError)
        throw new Error(
          result.content
            ?.map((item) => item.text)
            .filter(Boolean)
            .join('\n') || 'Neo tool failed',
        );
      return result;
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [tool = 'list', path, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error('Usage: pnpm neo [list | <tool> [JSON argument file]]');
  const client = await connectNeo();
  const result =
    tool === 'list'
      ? await client.list()
      : await client.call(tool, path ? JSON.parse(await readFile(path, 'utf8')) : {});
  console.log(JSON.stringify(result, null, 2));
}
