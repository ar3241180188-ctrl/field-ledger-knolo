import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditCSV} from './ledger.mjs';
const header = 'id,status,minutes,events\n';
const check = body => auditCSV(header+body);
const sample = readFileSync('sample.csv','utf8');
const assess = (...records) => check(records.join('\n')).rows.map(r=>r.rule);

test('fixture exercises eight actions in source order',()=>{
  const {rows,totalMinutes,totalEvents,rate}=auditCSV(sample);
  assert.deepEqual(rows.map(r=>r.rule),['COUNT','ZERO','SKIPPED','MISSING','PARTIAL','CONFLICT',
    'DUPLICATE','DUPLICATE','COUNT','INVALID','CONFLICT']);
  assert.deepEqual([totalMinutes,totalEvents,rate],[90,6,4]);
});
test('one-cell sensitivity changes the denominator only on confirmation',()=>{
  const before = 'a,complete,30,4\nb,complete,30,';
  assert.equal(check(before).rate,8);
  assert.equal(check(before+'0').rate,4);
  assert.equal(check(before+'4').rate,8);
});
test('pooled rate weights watches by duration',()=>{
  assert.equal(check('a,complete,15,3\nb,complete,45,1').rate,4);
  assert.equal(check('a,complete,0.10,0\nb,complete,0.20,1').totalMinutes,0.3);
});
test('zero rate and no defined estimate remain distinct',()=>{
  assert.equal(check('a,complete,1,0').rate,0);
  assert.equal(check('a,partial,1,0\nb,skipped,,\nc,complete,30,').rate,null);
});
test('exclude both members of a collision even if the later one is malformed',()=>{
  assert.deepEqual(assess(' A ,complete,30,1','A,unknown,-1,','a,complete,30,2',',complete,15,5'),
    ['DUPLICATE','DUPLICATE','COUNT','INVALID']);
});
test('require honest duration and cancellation fields',()=>{
  assert.deepEqual(assess('a,skipped,,0','b,skipped,1,','c,partial,,2','d,complete,0,0',
    'e,skipped,,','f,skipped,0,','g,partial,0.25,'),[
    'CONFLICT','CONFLICT','CONFLICT','CONFLICT','SKIPPED','SKIPPED','PARTIAL']);
});
test('do not convert malformed numbers',()=>{
  for (const invalid of ['NA','1e2','-1','0.5','NaN','0x1','1000000001','Infinity','+4'])
    assert.deepEqual(assess('a,complete,2,'+invalid),['INVALID']);
  for (const invalid of ['1.356','1440.01','-2','3e1','2min','0x10','NaN'])
    assert.deepEqual(assess('a,complete,'+invalid+',1'),['INVALID']);
  assert.deepEqual(assess('a,complete,1440,1000000000'),['COUNT']);
});
test('BOM, CRLF, quoted commas, quoted lines, escape pairs and leading zeros',()=>{
  const r = auditCSV('\uFEFFid,status,minutes,events\r\n"01,""oak""",complete,2,0\r\n"a\nb",partial,2,1\r\n01,skipped,,\r\n');
  assert.deepEqual(r.rows.map(r=>r.id),['01,"oak"','a\nb','01']);
});
test('reject malformed CSV before returning a partial result',()=>{
  for(const s of ['','x,complete,2','x,complete,1,3,4','x,complete,"1,3','x,comp"lete,2,4',
    '"x"extra,complete,5,1','\0,complete,5,1','a'.repeat(513)+',skipped,,'])
    assert.throws(()=>check(s));
  assert.throws(()=>auditCSV('events,status,minutes,id\n1,complete,5,a'));
});
test('reversing the input never changes eligibility or totals',()=>{
  const {rows,...stats}=auditCSV(sample);
  const reversed=check(sample.trim().split('\n').slice(1).reverse().join('\n'));
  assert.deepEqual(reversed,{...stats,rows:[...rows].reverse()});
});
test('bound the report length',()=>{
  const lines=Array.from({length:10000},(_,i)=>i+',complete,1,0\n').join('');
  assert.equal(check(lines).totalMinutes,10000);
  assert.throws(()=>check(lines+'x,complete,1,0'));
});
