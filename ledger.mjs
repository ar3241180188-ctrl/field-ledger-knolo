// The same functions run in the offline page and in Node.
function parseCSV(text) {
  if (typeof text !== 'string' || text.length > 4_000_000)
    throw new Error('请使用 400 万字符以内的 UTF-8 CSV。');
  text = text.replace(/^\uFEFF/, '');
  if (/[\0\uFFFD]/.test(text)) throw new Error('无法正确读取，请另存为 UTF-8 CSV。');
  const rows = [];
  let row = [], cell = '', quoted = false, closed = false;
  const fail = () => { throw new Error('第 ' + (rows.length + 1) + ' 条记录的引号或列数不正确。'); };
  const endCell = () => {
    if (row.length >= 4) fail();
    row.push(cell.trim());
    closed = false; cell = '';
  };
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === undefined) fail();
      if (c !== '"') cell += c;
      else if (text[i+1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',') endCell();
    else if (c === '\n' || c === '\r' || c === undefined) {
      if (row.length || cell.length || closed) {
        endCell();
        if (row.length !== 4) fail();
        rows.push(row);
        if (rows.length > 10001) throw new Error('请分成每份不超过 10,000 条记录的文件。');
        row = [];
      }
      if (c === '\r' && text[i+1] === '\n') i++;
    } else if (closed) fail();
    else if (c === '"') {
      if (cell) fail();
      quoted = true;
    } else cell += c;
    if (cell.length > 512) throw new Error('单个字段请控制在 512 个字符以内。');
  }
  if (rows.shift()?.join(',') !== 'id,status,minutes,events')
    throw new Error('表头须为 id,status,minutes,events，请参考样表。');
  if (!rows.length) throw new Error('表头下没有观测记录。');
  return rows.map(([id,status,minutes,events]) => ({id,status,minutes,events}));
}

function classify({id, status, minutes, events}, occurrences) {
  if (id && occurrences > 1) return 'DUPLICATE';
  if (!id || !['complete','partial','skipped'].includes(status) ||
      (minutes && (!/^\d+(?:\.\d{1,2})?$/.test(minutes) || +minutes > 1440)) ||
      (events && (!/^\d+$/.test(events) || +events > 1_000_000_000))) return 'INVALID';
  if (status === 'skipped') return +minutes > 0 || events !== '' ? 'CONFLICT' : 'SKIPPED';
  if (!(+minutes > 0)) return 'CONFLICT';
  if (status === 'partial') return 'PARTIAL';
  if (events === '') return 'MISSING';
  return +events === 0 ? 'ZERO' : 'COUNT';
}

export function auditCSV(text) {
  const rows = parseCSV(text);
  const frequencies = new Map();
  for (const {id} of rows) frequencies.set(id, 1 + (frequencies.get(id) || 0));
  let centiminutes = 0, totalEvents = 0;
  for (const row of rows) {
    row.rule = classify(row, frequencies.get(row.id));
    if (row.rule === 'ZERO' || row.rule === 'COUNT') {
      centiminutes += Math.round(Number(row.minutes) * 100);
      totalEvents += Number(row.events);
    }
  }
  const totalMinutes = centiminutes / 100;
  return {rows, totalMinutes, totalEvents, rate: centiminutes ? totalEvents * 6000 / centiminutes : null};
}
