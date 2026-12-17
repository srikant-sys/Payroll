// Formatting and calendar helpers. Dates are stored as ISO (YYYY-MM-DD), payroll months as YYYY-MM.

export const pad = (n) => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const TODAY = today();
export const curYM = () => today().slice(0, 7);
export const nowStamp = () => { const d = new Date(); return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };

export const num = (v) => {
  if (v === '' || v == null) return 0;
  const n = Number(String(v).replace(/[,₹\s]/g, ''));
  return Number.isNaN(n) ? 0 : n;
};
// Table / kit formatting (keeps paise when present).
export const inr = (n) => (n === '' || n == null ? '—' : Math.round(num(n) * 100 % 100) ? num(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : num(n).toLocaleString('en-IN'));
export const money = (n) => `₹ ${inr(n)}`;
export const crore = (n) => (Math.abs(n) >= 1e7 ? `₹ ${(n / 1e7).toFixed(2)} cr` : Math.abs(n) >= 1e5 ? `₹ ${(n / 1e5).toFixed(2)} lakh` : money(n));
// Payroll formatting: whole rupees, Indian grouping. rs() adds the ₹ sign.
export const rs = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const amt = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');

export const dmy = (iso) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : iso || '—');
// fD: 2026-12-05 → 05/12/2026 (time part kept). fM: 2026-12 → 12/2026.
export const fD = (v) => { if (!v) return ''; const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(.*)$/); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] || ''}` : v; };
export const fM = (v) => { if (!v) return ''; const m = String(v).match(/^(\d{4})-(\d{2})$/); return m ? `${m[2]}/${m[1]}` : v; };
export const isYm = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s));

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const ymAdd = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m > 12) { m -= 12; y += 1; } while (m < 1) { m += 12; y -= 1; } return `${y}-${pad(m)}`; };
export const ymDiff = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monName = (ym) => { const [y, m] = ym.split('-'); return `${MON[m - 1]} ${y}`; };
export const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad(new Date(y, m, 0).getDate())}`; };
// Deterministic small hash: dummy attendance, leave and challan numbers stay stable between renders.
export const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// Financial year (April–March) of a YYYY-MM month: 2026-12 → 2026-27.
export const fyOf = (ym) => { const [y, m] = ym.split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
export const fyMonths = (fy) => { const y = Number(fy.slice(0, 4)); return Array.from({ length: 12 }, (_, i) => ymAdd(`${y}-04`, i)); };
export const qMonths = (fy, q) => fyMonths(fy).slice((q - 1) * 3, q * 3);
export const ay = (fy) => { const y = Number(fy.slice(0, 4)) + 1; return `${y}-${String(y + 1).slice(2)}`; };

export const stamp = () => `${dmy(today())} ${new Date().toTimeString().slice(0, 5)}`;
export const empLabel = (e) => `${e.empNo || e.no} · ${e.name}`;
export const sumBy = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);

// Title Case for headings and labels ("Year month" → "Year Month", "Name in payslip" → "Name in Payslip").
// Acronyms and mixed-case words (EPF, DA, 12BA, eSign) and Hindi text are kept as written; short joining
// words (and, of, in, to…) stay lower case unless they start the text. Non-strings (JSX) pass through.
const TC_SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'nor', 'of', 'on', 'or', 'per', 'the', 'to', 'via', 'vs', 'with']);
export const titleCase = (s) => (typeof s !== 'string' ? s : s.replace(/[A-Za-z][A-Za-z']*/g, (w, i, all) => {
  if (/[A-Z]/.test(w.slice(1)) || /\d$/.test(all.slice(0, i))) return w;
  const lw = w.toLowerCase();
  if (TC_SMALL.has(lw) && /[A-Za-z]/.test(all.slice(0, i)) && /[A-Za-z]/.test(all.slice(i + w.length))) return lw;
  return w[0].toUpperCase() + w.slice(1);
}));
