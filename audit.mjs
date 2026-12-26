import {readFileSync} from 'node:fs';
import {auditCSV} from './ledger.mjs';

try {
  const audit = auditCSV(readFileSync(process.argv[2] || 'sample.csv','utf8'));
  const rows = audit.rows.map((r,i)=>({record:i+1,...r,ruleSource:'rules/'+r.rule.toLowerCase()+'.md'}));
  console.log(JSON.stringify({...audit,rows},null,2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
