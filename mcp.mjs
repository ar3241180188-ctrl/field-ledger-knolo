import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Minimal stdio client. Send one request at a time, waiting for the matching ID.
export async function withMount(configPath, callback) {
  const child = spawn(process.execPath, [
    'node_modules/@knolo/mcp/bin/knolo-mcp.mjs', '--config', resolve(configPath)
  ], {stdio:['pipe','pipe','inherit'], windowsHide:true});
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const timeout = setTimeout(() => child.kill(), 45000);
  const send = data => child.stdin.write(JSON.stringify({jsonrpc:'2.0', ...data}) + '\n');
  let id = 0;
  async function rpc(method, params) {
    send({method, params, id:++id});
    while (true) {
      const {value,done} = await lines.next();
      if (done) throw new Error('MCP server stopped before replying to ' + method);
      const msg = JSON.parse(value);
      if (msg.id !== id) continue;
      if (msg.error) throw new Error(msg.error.message);
      if (msg.result.isError) throw new Error(JSON.stringify(msg.result.content));
      return msg.result;
    }
  }
  const call = async (name,args={}) => (await rpc('tools/call',{name,arguments:args})).structuredContent;
  try {
    const hello = await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},
      clientInfo:{name:'field-ledger',version:'1.0.0'}});
    assert.equal(hello.serverInfo.name,'knolo');
    send({method:'notifications/initialized'});
    return await callback(call);
  } finally {
    clearTimeout(timeout);
    child.stdin.end();
    child.kill();
  }
}
