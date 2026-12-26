import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, readFileSync, mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {auditCSV} from './ledger.mjs';
import {withMount} from './mcp.mjs';

const read = name => readFileSync(name,'utf8');
const load = name => JSON.parse(read(name));
const save = (name,data) => writeFileSync(name, JSON.stringify(data,null,2)+'\n');
const exec = (file,...args) => execFileSync(process.execPath, [file,...args],
  {encoding:'utf8',windowsHide:true,timeout:15000});
const receipt = (...args) => JSON.parse(exec('node_modules/@knolo/cli/bin/knolo.mjs','receipt',...args));
const image = 'pack/files.v5';
const pin = load('pack/pin.json');
const fresh = process.argv.includes('--record');
const run = mkdtempSync(resolve('.review-'));
const config = resolve(run,'mcp.json');
const lookup = {
  ZERO:'explicit zero completed watch',
  SKIPPED:'cancelled visit',
  MISSING:'blank count positive effort unresolved',
  CONFLICT:'inconsistent effort',
  DUPLICATE:'repeated identifier',
  INVALID:'input constraints',
  PARTIAL:'interrupted observation',
  COUNT:'positive event tally'
};
if (process.argv.includes('--build')) {
  const box = (...args) => exec('node_modules/@knolo/box/bin/knolo-box.mjs',...args,'--config','box.json');
  box('build');
  const out = resolve(run,'export');
  const report = JSON.parse(box('export','--out',out,'--license','Apache-2.0'));
  assert.equal(report.ok,true);
  assert.deepEqual(report.findings,[]);
  assert.deepEqual(report.images.map(i=>[i.scope,i.chunks]),[['files',8]]);
  assert.ok(readFileSync(resolve(out,'files.v5')).equals(readFileSync(image)), 'Image changed');
  assert.deepEqual(load('.build/policy.json'),load('pack/policy.json'));
  console.log('Rebuilt from rules/ and matched the shipped image byte for byte.');
}
mkdirSync(resolve(run,'audit'));
if (fresh) mkdirSync('proof',{recursive:true});
save(config, {agentId:'box',sessionId:'field-ledger',auditDir:resolve(run,'audit'),
  mounts:[{id:'files',path:resolve(image),...pin,policyPath:resolve('pack/policy.json'),
    agents:['box'],principal:'box:reader'}]});

const audit = auditCSV(read('sample.csv'));
const evidence = new Map();
await withMount(config,async call => {
  const {results} = await call('knolo_verify');
  assert.equal(results.length,1);
  assert.equal(results[0].valid,true);
  assert.equal(results[0].stateRoot,pin.stateRoot);
  assert.equal(results[0].byteSha256,pin.sha256);
  for (const [rule,query] of Object.entries(lookup)) {
    const {hits} = await call('knolo_search',{query});
    assert.equal(hits.length,1,rule+' needs exactly one hit');
    const [hit] = hits;
    const source = 'rules/'+rule.toLowerCase()+'.md';
    assert.equal(hit.match,'all');
    assert.equal(hit.stateRoot,pin.stateRoot);
    assert.ok(hit.excerpt.startsWith('source: '+source+'\n'),query);
    assert.equal(hit.excerpt.split('\n').slice(3).join('\n').trim(),read(source).trim());
    const base = 'proof/'+rule.toLowerCase();
    const bundle = base+'.json';
    if (fresh) receipt('export',hit.receiptId,'--config',config,'--out',bundle);
    const verified = receipt('verify',bundle,'--pack',image);
    const cited = receipt('cite',bundle,'--pack',image);
    assert.ok(verified.ok && verified.decision==='allow');
    assert.equal(cited.pack.byteSha256,pin.sha256);
    const record = load(bundle).receipt;
    assert.equal(record.query,query);
    assert.equal(record.hitCount,1);
    assert.equal(record.returned[0].objectId,hit.objectId);
    if (fresh) save(base+'.output.json',{verified,cited});
    assert.deepEqual(load(base+'.output.json'),{verified,cited});
    evidence.set(rule,{rule,source,bundle,objectId:hit.objectId,bundleSha256:cited.bundleSha256});
  }
  const noHit = await call('knolo_search',{query:'unrelatedsubmarines'});
  assert.deepEqual(noHit.hits,[]);
});
const decisions = audit.rows.map((row,i)=>{
  assert.ok(evidence.has(row.rule));
  return {record:i+1,id:row.id,...evidence.get(row.rule)};
});
assert.equal(new Set(decisions.map(r=>r.rule)).size,8);
const report = {decisions,totalMinutes:audit.totalMinutes,totalEvents:audit.totalEvents,rate:audit.rate};
if (fresh) save('proof/ledger.json',report);
assert.deepEqual(report,load('proof/ledger.json'));
console.table(decisions.map(({record,id,rule,source}) => ({record,id,rule,source})));
console.log('Eight query receipts verified and cited. Fresh MCP retrieval matched every source.');
console.log(audit.totalEvents+' events / '+audit.totalMinutes+' eligible min = '+audit.rate+' events/h');
console.log('Integrity applies to the queries. Judgment and field observations require independent review.');
