// Quoting alone does not neutralize spreadsheet expressions. Normalize for detection only,
// retaining original data and prefixing an apostrophe before any whitespace/control bytes.
export function csvCell(value:unknown):string {
  const raw=value instanceof Date?value.toISOString():String(value??'');
  const probe=raw.normalize('NFKC').replace(/^[\p{White_Space}\p{Cf}\p{Cc}]*/u,'');
  const safe=/^[=+\-@]/u.test(probe)||/^[\t\r\n]/u.test(raw)?"'"+raw:raw;
  return '"'+safe.replaceAll('"','""')+'"';
}
export function csv(columns:string[],items:Record<string,unknown>[]):string {
  return [columns.map(csvCell).join(','),...items.map(r=>columns.map(c=>csvCell(r[c])).join(','))].join('\r\n')+'\r\n';
}
