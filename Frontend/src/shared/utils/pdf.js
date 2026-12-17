// PDF from rendered A4 pages. Each element is one page (portrait or landscape); it is captured as an image and
// placed on its own PDF page, so the PDF matches the on-screen preview exactly, page numbers included.
// The libraries load only when a PDF is first downloaded, keeping them out of the main bundle.
export async function pagesToPdf(pages, fileName) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')]);
  let pdf = null;
  for (const el of pages) {
    const land = el.classList.contains('land');
    const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    const img = canvas.toDataURL('image/jpeg', 0.92);
    const [w, h] = land ? [297, 210] : [210, 297];
    if (!pdf) pdf = new jsPDF({ orientation: land ? 'landscape' : 'portrait', unit: 'mm', format: 'a4', compress: true });
    else pdf.addPage('a4', land ? 'landscape' : 'portrait');
    pdf.addImage(img, 'JPEG', 0, 0, w, h);
  }
  if (pdf) pdf.save(fileName);
}

// PDF of a list table (the Export ▸ PDF option on list screens). Rows are laid out on hidden A4 landscape pages,
// the header row repeats on each page, then the pages are captured like the report preview (Hindi text included).
export async function tableToPdf(name, cols, rows) {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const title = String(name).replace(/[-_]+/g, ' ').replace(/^./, (ch) => ch.toUpperCase());
  const stamp = new Date().toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-20000px;top:0;';
  document.body.appendChild(box);
  const td = 'border:1px solid #9aa7b3;padding:4px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere';
  const fs = cols.length > 14 ? 8.5 : cols.length > 10 ? 9.5 : 11;
  const head = `<tr>${cols.map((c) => `<th style="${td};background:#e9eef3;font-weight:700">${esc(c)}</th>`).join('')}</tr>`;
  const pages = [];
  const newPage = () => {
    const pg = document.createElement('div');
    pg.className = 'land';
    pg.style.cssText = `width:1123px;height:794px;box-sizing:border-box;padding:30px 34px;background:#fff;color:#111;font:${fs}px/1.4 Arial,Helvetica,sans-serif;display:flex;flex-direction:column;overflow:hidden`;
    pg.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1d2b38;padding-bottom:6px;margin-bottom:10px"><b style="font-size:14px">${esc(title)}</b><span style="color:#444">${rows.length} records · ${esc(stamp)}</span></div><div data-body style="flex:1;min-height:0;overflow:hidden"><table style="width:100%;border-collapse:collapse"><thead>${head}</thead><tbody></tbody></table></div><div data-foot style="border-top:1px solid #9aa7b3;padding-top:5px;margin-top:8px;text-align:right;color:#444"></div>`;
    box.appendChild(pg); pages.push(pg);
    return pg;
  };
  let pg = newPage();
  const fits = (p) => p.querySelector('table').offsetHeight <= p.querySelector('[data-body]').clientHeight - 4;
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.innerHTML = r.map((v) => `<td style="${td}">${esc(v)}</td>`).join('');
    pg.querySelector('tbody').appendChild(tr);
    if (!fits(pg) && pg.querySelector('tbody').children.length > 1) { tr.remove(); pg = newPage(); pg.querySelector('tbody').appendChild(tr); }
  }
  if (!rows.length) pg.querySelector('tbody').innerHTML = `<tr><td style="${td}" colspan="${cols.length}">No records</td></tr>`;
  pages.forEach((p, i) => { p.querySelector('[data-foot]').textContent = `Page ${i + 1} of ${pages.length}`; });
  try { await pagesToPdf(pages, `${name}.pdf`); } finally { box.remove(); }
}

// Print one element (payslip, statutory form, bank advice) in a hidden frame that carries the page's styles,
// so the printout or "Save as PDF" matches the screen without the app shell around it.
export function printElement(el, title = 'Print') {
  if (!el) return;
  const css = [...document.querySelectorAll('style,link[rel="stylesheet"]')].map((n) => n.outerHTML).join('\n');
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument;
  d.open();
  d.write(`<!doctype html><html data-theme="${document.documentElement.dataset.theme || 'blue'}"><head><meta charset="utf-8"><title>${String(title).replace(/</g, '&lt;')}</title>${css}<style>body{background:#fff!important;padding:18px;margin:0}.no-print{display:none!important}</style></head><body class="wf-print">${el.outerHTML}</body></html>`);
  d.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (_) { /* printing blocked */ } setTimeout(() => f.remove(), 1500); }, 400);
}
