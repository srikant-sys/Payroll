// File output helpers. Everything is generated in the browser.
const save = (name, content, type) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Guards against spreadsheet formula injection from free-text fields.
const safe = (v) => { const s = String(v ?? ''); return /^[=+@-]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s; };
const csvCell = (v) => { const s = safe(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const esc = (v) => safe(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const downloadCsv = (name, head, rows) => save(`${name}.csv`, `﻿${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');

// An HTML table with an .xls extension opens in Excel without a spreadsheet library.
export const downloadXls = (name, head, rows) => save(`${name}.xls`,
  `<html><head><meta charset="utf-8"></head><body><table border="1"><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></body></html>`,
  'application/vnd.ms-excel;charset=utf-8');

export const downloadText = (name, text) => save(name, text, 'text/plain;charset=utf-8');

// Several titled tables in one Excel sheet: [{ title, head, rows, foot }]. Used by the Reports centre.
export const downloadXlsSections = (name, heading, sections) => save(`${name}.xls`,
  `<html><head><meta charset="utf-8"></head><body>${heading.map((h) => `<div><b>${esc(h)}</b></div>`).join('')}${sections.map((s) => `${s.title ? `<p><b>${esc(s.title)}</b></p>` : '<p></p>'}<table border="1"><tr>${s.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${s.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}${s.foot ? `<tr>${s.foot.map((v) => `<td><b>${esc(v)}</b></td>`).join('')}</tr>` : ''}</table>`).join('')}</body></html>`,
  'application/vnd.ms-excel;charset=utf-8');

export function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const split = (line) => {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === ',' && !q) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const head = split(lines[0] || '').map((h) => h.trim());
  return lines.slice(1).map((l) => { const c = split(l); return Object.fromEntries(head.map((h, i) => [h, (c[i] ?? '').trim()])); });
}
