// Payroll engine of the iPayroll System: salary computation, tax, statutory deductions, attendance and the
// helpers every screen shares. All functions read the data through S (see shared/store/state.js).
import { S } from '../store/state.js';
import { OFFICES, USERS, UNITS, LTYPES, HOLI } from '../../data/constants.js';
import { curYM, fyOf, fyMonths, hash, lastDay, nowStamp, pad, sumBy, today, ymAdd, ymDiff, amt } from './format.js';

/* ---------- session ---------- */
export const U = () => USERS[S?.session?.role] || USERS.init;
export const siteUnit = (code) => OFFICES.find((o) => o.code === code)?.n || '';
// The unit the user works in: Unit HR is fixed to its unit, an employee to their own office, others choose in the header ('' = all units).
export const curUnit = () => {
  const u = U();
  if (u.units && u.units.length === 1) return u.units[0];
  if (u.role === 'Employee') { const e = S.emps.find((x) => x.empNo === u.empNo); return e ? e.offName : ''; }
  return siteUnit(S.session.site);
};
export const inUnit = (e) => { const c = curUnit(); return !c || !e || e.offName === c; };
export { UNITS };

/* ---------- lookups ---------- */
// The approved version of every record of a master: an approved record, or the live copy kept while a change is in approval.
export const approved = (k) => (S.data[k] || []).map((r) => (r.status === 'Approved' ? r : r.live)).filter((r) => r && (r.isActive || 'Active') === 'Active');
export const emp = (n) => S.emps.find((e) => e.empNo === n);
export const fyOpts = () => approved('finYear').map((f) => f.fy);
export const ptOpts = () => approved('payrollType').map((p) => ({ v: p.code, l: `${p.code} · ${p.name}` }));
export const stOpts = (r) => approved('salaryType').filter((s) => !r || !r.payrollTypeCode || s.payrollTypeCode === r.payrollTypeCode).map((s) => s.salaryType);
export const pcOpts = () => approved('paycode').map((p) => ({ v: p.paycode, l: `${p.paycode} · ${p.name}` }));
export const pcName = (c) => approved('paycode').find((p) => p.paycode === c)?.name || '';
export const ccOpts = () => approved('costCenter').map((c) => ({ v: c.code, l: `${c.code} · ${c.name}` }));
export const ccName = (c) => approved('costCenter').find((x) => x.code === c)?.name || '';
export const empOpts = () => S.emps.filter(inUnit).map((e) => ({ v: e.empNo, l: `${e.empNo} · ${e.name}` }));
export const offTypes = () => [...new Set(OFFICES.map((o) => o.t))];
export const offNames = (t) => OFFICES.filter((o) => (!t || o.t === t) && (!curUnit() || o.n === curUnit())).map((o) => o.n);
export const uniq = (a) => [...new Set(a.filter(Boolean))];
// Employee filter used by the transaction screens (office, division, section, designation, number, name).
export const empMatch = (e, s) => inUnit(e) && (!s.offType || e.offType === s.offType) && (!s.offName || e.offName === s.offName) && (!s.div || e.div === s.div) && (!s.section || e.section === s.section) && (!s.desig || e.desig === s.desig) && (!s.empNo || e.empNo === s.empNo) && (!s.empName || e.name === s.empName);
// UI kit compatibility (employee picker): employees of the unit with a `no` field.
export const inScope = () => (S?.emps || []).filter(inUnit).map((e) => ({ ...e, no: e.empNo }));

/* ---------- notifications (bell) ---------- */
export function addNote(m) { S.notes.unshift({ t: nowStamp(), m }); S.notes = S.notes.slice(0, 40); }

/* ---------- payroll type dates ---------- */
export function ptInfo(code, ym) {
  const p = approved('payrollType').find((x) => x.code === code) || approved('payrollType')[0];
  if (!p) return { cut: '', pay: '' };
  const cut = `${ym}-${pad(Math.min(Number(p.cutOff), Number(lastDay(ym).slice(8))))}`;
  const pay = p.payout.startsWith('Start') ? `${ymAdd(ym, 1)}-01` : lastDay(ym);
  return { cut, pay, p };
}

/* ---------- tax ---------- */
export function annualTax(annual, ym, regime, age) {
  age = age || 40;
  const fy = fyOf(ym); const fyr = approved('finYear').find((f) => f.fy === fy); const std = Number(fyr?.stdDed || 75000);
  const slabs = approved('itSlab').filter((s) => s.fy === fy && s.regime === (regime || 'New Regime') && Number(s.fromAge) <= age && Number(s.toAge) >= age).sort((a, b) => a.fromAmt - b.fromAmt);
  const taxable = Math.max(0, annual - std); let tax = 0;
  for (const s of slabs) { const lo = Number(s.fromAmt), hi = Number(s.toAmt); if (taxable > lo) tax += (Math.min(taxable, hi) - Math.max(lo - 1, 0)) * Number(s.taxPct) / 100; }
  const rebateCap = (regime || 'New Regime') === 'New Regime' ? 1200000 : 500000;
  if (taxable <= rebateCap) tax = 0;
  return Math.round(tax * 1.04);
}
export function slabTax(taxable, fy, regime, age) {
  age = age || 40;
  const sl = approved('itSlab').filter((s) => s.fy === fy && s.regime === regime && Number(s.fromAge) <= age && Number(s.toAge) >= age).sort((a, b) => a.fromAmt - b.fromAmt);
  let tax = 0;
  for (const s of sl) { const lo = Number(s.fromAmt), hi = Number(s.toAmt); if (taxable > lo) tax += (Math.min(taxable, hi) - Math.max(lo - 1, 0)) * Number(s.taxPct) / 100; }
  const cap = regime === 'New Regime' ? 1200000 : 500000, rmax = regime === 'New Regime' ? 60000 : 12500;
  const rebate = taxable <= cap ? Math.min(tax, rmax) : 0; const after = tax - rebate;
  const sur = taxable > 5000000 ? Math.round(after * 0.1) : 0; const cess = Math.round((after + sur) * 0.04);
  return { tax: Math.round(tax), rebate: Math.round(rebate), sur, cess, total: Math.round(after + sur + cess) };
}
export function profTax(state, gross) { const p = approved('profTax').find((x) => x.state === state && gross >= Number(x.from) && gross <= Number(x.to)); return p ? Number(p.amount) : 0; }

/* ---------- attendance, stops ---------- */
export const isStopped = (no, ym) => S.stops.some((s) => s.empNo === no && s.from <= ym && (!s.to || s.to >= ym));
export function absOf(ym, no) {
  const a = S.absent[ym]?.[no]; if (a) return a;
  const h = hash(no + ym);
  return { LWP: h % 9 === 0 ? 2 : 0, EL: h % 4, HPL: h % 3 === 0 ? 1 : 0, CHCL: h % 5 === 0 ? 1 : 0, PL: 0, ML: 0 };
}
export function wdays(ym) { const [y, m] = ym.split('-').map(Number); const n = new Date(y, m, 0).getDate(); let w = 0; for (let d = 1; d <= n; d += 1) { const dw = new Date(y, m - 1, d).getDay(); if (dw > 0 && dw < 6 && !HOLI.includes(`${pad(m)}-${pad(d)}`)) w += 1; } return w; }
export function leaveApps(ym, no) {
  const a = absOf(ym, no); const out = [];
  Object.keys(LTYPES).forEach((t) => {
    const d = Number(a[t]) || 0; if (!d) return;
    const id = `LA${ym.replace('-', '')}${no.slice(-3)}${t}`;
    const st = (S.leaveAct && S.leaveAct[id]) || (hash(id) % 3 === 0 ? 'Pending' : 'Approved');
    const from = 3 + hash(id) % 18;
    out.push({ id, type: t, days: d, from: `${ym}-${pad(from)}`, to: `${ym}-${pad(Math.min(28, from + d - 1))}`, status: st, bal: Math.max(0, (t === 'EL' ? 42 : t === 'HPL' ? 20 : 8) - hash(no + t) % 12) });
  });
  return out;
}
export function attOf(ym, no) {
  const a = absOf(ym, no); const h = hash(`${no}${ym}att`); const W = wdays(ym);
  const leave = Object.keys(LTYPES).reduce((s, t) => s + (Number(a[t]) || 0), 0);
  const lwpBase = (Number(a.LWP) || 0) - (Number(a._conv) || 0);
  const miss = h % 5 === 0 ? 1 + h % 3 : 0; const fixed = !!(S.attFix && S.attFix[ym] && S.attFix[ym][no]);
  return { W, leave, lwp: lwpBase, present: Math.max(0, W - leave - lwpBase), miss, fixed, late: h % 4 };
}
export function lwpFinal(ym, no) { const at = attOf(ym, no); const conv = leaveApps(ym, no).filter((l) => l.status === 'LWP').reduce((s, l) => s + l.days, 0); return { base: at.lwp, conv, total: at.lwp + conv, payable: 30 - (at.lwp + conv) }; }

/* ---------- salary ---------- */
export function pcVal(code, cityClass) {
  const p = approved('paycode').find((x) => x.paycode === code); if (!p) return null;
  const l = p.lines.find((x) => x.city === cityClass) || p.lines.find((x) => x.city === 'All') || p.lines[0];
  return Number(l?.value) || 0;
}
// One employee's salary for a month: earnings with LWP proration, adhoc lines, arrears, CPF, PT, TDS and advance EMIs.
export function salaryFor(e, ym) {
  const m = S.empSal[e.empNo]; if (!m) return null;
  const lwp = Number(absOf(ym, e.empNo).LWP) || 0; const f = (30 - lwp) / 30;
  const daPct = m.salaryType === 'CDA' ? 50 : (pcVal('102') ?? 46.2);
  const hraPct = pcVal('110', e.cityClass) ?? (e.cityClass === 'X' ? 27 : e.cityClass === 'Y' ? 18 : 9);
  const basic = Math.round(e.basic * f), da = Math.round(basic * daPct / 100), hra = Math.round(basic * hraPct / 100);
  const earn = [['Basic Pay', basic], ['Dearness Allowance', da], ['House Rent Allowance', hra]];
  const ta = pcVal('115'); if (ta !== null) earn.push(['Transport Allowance', Math.round((e.cityClass === 'X' ? ta : ta / 2) * f)]);
  const wa = pcVal('118'); if (wa !== null && !e.grade.startsWith('E')) earn.push(['Washing Allowance', wa]);
  const ded = [];
  approved('adhoc').forEach((r) => r.lines.forEach((l) => { if (l.empNo === e.empNo && l.from <= ym && l.to >= ym) (l.compType === 'Deduction' ? ded : earn).push([`${l.pcName} (Adhoc)`, Number(l.value)]); }));
  let arrear = 0;
  approved('arrears').forEach((r) => {
    if (r.payable === ym && r.salaryType === m.salaryType && (!r.unit || r.unit === 'All Units' || r.unit === e.offName)) {
      const months = ymDiff(r.periodFrom, r.periodTo) + 1; r.lines.forEach(() => { arrear += Math.round(e.basic * 0.03 * months); });
    }
  });
  const grossE = earn.reduce((a, b) => a + b[1], 0);
  const cpf = Math.round((basic + da) * 0.12); ded.unshift(['CPF Deduction', cpf]);
  const pt = profTax(e.state, grossE); if (pt) ded.push(['Professional Tax', pt]);
  const decl = S.itDecl.find((d) => d.empNo === e.empNo && d.status === 'Approved');
  const regime = decl ? decl.regime : 'New Regime';
  let annual = grossE * 12 + arrear;
  if (regime === 'Old Regime' && decl) annual -= decl.items.reduce((a, i) => a + Number(i.approved || 0), 0) + cpf * 12;
  const age = Number(ym.slice(0, 4)) - Number(e.dob.slice(0, 4)); const it = Math.round(annualTax(annual, ym, regime, age) / 12);
  if (it) ded.push(['Income Tax (TDS)', it]);
  const adv = [];
  approved('advReq').forEach((a) => {
    if (a.empNo !== e.empNo || a.closed) return; const paid = S.advPaid[a.id]; if (!paid || ym <= paid) return;
    const k = ymDiff(paid, ym); if (k > Number(a.inst)) return;
    const emi = Math.round(Number(a.amount) / Number(a.inst)); ded.push([`${a.advName} Advance (${k}/${a.inst})`, emi]); adv.push({ type: a.advName, paid: k, total: a.inst, emi });
  });
  const totDed = ded.reduce((a, b) => a + b[1], 0);
  return { earn, ded, arrear, gross: grossE + arrear, totDed, net: grossE + arrear - totDed, lwp, salaryType: m.salaryType, payrollType: m.payrollType, adv, regime };
}
// Process payroll for a month and filter: every mapped employee in scope; stopped salaries are held.
export function processRun(ym, flt) {
  const rows = [];
  S.emps.forEach((e) => {
    if (flt.offType && e.offType !== flt.offType) return; if (flt.offName && e.offName !== flt.offName) return;
    const m = S.empSal[e.empNo]; if (!m) return; if (flt.payrollType && m.payrollType !== flt.payrollType) return;
    if (flt.salTypes && flt.salTypes.length && !flt.salTypes.includes(m.salaryType)) return;
    if (isStopped(e.empNo, ym)) { rows.push({ empNo: e.empNo, status: 'Stopped', net: 0, gross: 0, totDed: 0 }); return; }
    rows.push({ empNo: e.empNo, status: 'Processed', ...salaryFor(e, ym) });
  });
  return { ym, rows, status: 'Processed', processedOn: nowStamp(), filters: flt };
}
// Merge a fresh processing result into the month's run, keeping authorised rows.
export function mergeRun(ym, nr) {
  const ex = S.runs[ym];
  if (ex) {
    const keep = ex.rows.filter((r) => !nr.rows.some((n) => n.empNo === r.empNo) || r.status === 'Authorized');
    const fresh = nr.rows.filter((n) => !keep.some((k) => k.empNo === n.empNo));
    ex.rows = keep.concat(fresh); ex.processedOn = nr.processedOn; ex.status = 'Processed';
  } else S.runs[ym] = nr;
}
export function runRowsFor(st) {
  const run = S.runs[st.ym]; if (!run) return [];
  return run.rows.filter((r) => { const e = emp(r.empNo), m = S.empSal[r.empNo] || {}; return empMatch(e, st) && (!st.payrollType || m.payrollType === st.payrollType) && (!(st.salTypes || []).length || st.salTypes.includes(m.salaryType)); });
}

/* ---------- advances, arrears, readiness ---------- */
export function outstandingOf(a) {
  const paid = S.advPaid[a.id]; if (!paid) return Number(a.amount);
  const k = Math.max(0, Math.min(Number(a.inst), ymDiff(paid, curYM()))); const emi = Math.round(Number(a.amount) / Number(a.inst));
  return Math.max(0, Number(a.amount) - emi * k);
}
export function arrearRows(r) {
  const out = []; if (!r.periodFrom || !r.periodTo) return out; const months = ymDiff(r.periodFrom, r.periodTo) + 1;
  S.emps.forEach((e) => {
    const m = S.empSal[e.empNo]; if (!m || m.salaryType !== r.salaryType) return; if (r.unit && r.unit !== 'All Units' && e.offName !== r.unit) return;
    (r.lines || []).forEach((l) => out.push({ empNo: e.empNo, name: e.name, on: `${l.arrearOn} · ${l.arrearName}`, by: `${l.payBy} · ${l.payByName}`, months, amt: Math.round(e.basic * 0.03 * months) }));
  });
  return out;
}
export function issuesOf(e, ym) {
  const out = []; const banks = S.emps.map((x) => x.bank).filter(Boolean);
  if (!e.bank) out.push('Bank detail missing'); else if (banks.filter((b) => b === e.bank).length > 1) out.push('Duplicate account number');
  if (!S.empSal[e.empNo]) out.push('Salary type not mapped'); if (!S.empCC[e.empNo]) out.push('Cost center not mapped'); if (!e.pan) out.push('PAN missing');
  if (isStopped(e.empNo, ym)) out.push('Salary stopped for the month');
  return out;
}
export const encAmt = (x) => { const e = emp(x.empNo); return Math.round((e.basic * (1 + (S.empSal[e.empNo]?.salaryType === 'CDA' ? 0.5 : 0.462))) / 30 * x.days); };

/* ---------- run results ---------- */
export const E_ = (r, l) => (r?.earn || []).filter((x) => x[0] === l).reduce((a, x) => a + x[1], 0);
export const D_ = (r, l) => (r?.ded || []).filter((x) => x[0].startsWith(l)).reduce((a, x) => a + x[1], 0);
export const rowOf = (ym, no) => { const r = S.runs[ym]?.rows.find((x) => x.empNo === no); return r && r.earn ? r : null; };
export const uRows = (unit, ym) => (S.runs[ym]?.rows || []).filter((r) => r.earn && (!unit || emp(r.empNo).offName === unit));
export const uEmps = (unit) => S.emps.filter((e) => !unit || e.offName === unit);
export const lastRunYm = () => Object.keys(S.runs).sort().pop() || curYM();
export const chal = (ym, unit) => { const d = `${ymAdd(ym, 1)}-07`; return { bsr: '0510308', no: String(10000 + hash(ym + (unit || '')) % 89999), date: d, dep: d <= today() }; };
// Paycode-level explanation of the difference between two months.
export function reasonOf(a, b) {
  const r = []; const m = (x, k) => (x.earn || []).concat(x.ded || []).filter((e) => e[0] === k).reduce((s, e) => s + e[1], 0);
  const keys = [...new Set([...(a.earn || []), ...(a.ded || []), ...(b.earn || []), ...(b.ded || [])].map((e) => e[0]))];
  keys.forEach((k) => { const d = m(b, k) - m(a, k); if (d) r.push(`${k} ${d > 0 ? '+' : ''}${amt(d)}`); });
  if ((b.arrear || 0) !== (a.arrear || 0)) r.push(`Arrears ${amt((b.arrear || 0) - (a.arrear || 0))}`);
  if (b.status === 'Stopped') r.push('Salary stopped');
  return r.join('; ');
}

/* ---------- annual tax computation (Form 16, projection) ---------- */
export function taxComp(no, fy) {
  const e = emp(no); const M = fyMonths(fy);
  const months = M.map((ym) => {
    const r = rowOf(ym, no); if (r) return { ym, r, proj: false };
    if (ym >= curYM() && ym <= e.dor.slice(0, 7)) { const p = salaryFor(e, ym); return p ? { ym, r: p, proj: true } : null; }
    return null;
  }).filter(Boolean);
  const decl = S.itDecl.find((d) => d.empNo === no && d.fy === fy && d.status === 'Approved'); const regime = decl?.regime || 'New Regime'; const old = regime === 'Old Regime';
  const R = months.map((m) => m.r);
  const gross = sumBy(R, (r) => r.gross), basic = sumBy(R, (r) => E_(r, 'Basic Pay')), da = sumBy(R, (r) => E_(r, 'Dearness Allowance')), hra = sumBy(R, (r) => E_(r, 'House Rent Allowance')), arrear = sumBy(R, (r) => r.arrear);
  const pt = sumBy(R, (r) => D_(r, 'Professional Tax')), cpf = sumBy(R, (r) => D_(r, 'CPF'));
  const tdsDed = sumBy(months.filter((m) => !m.proj), (m) => D_(m.r, 'Income Tax')), tdsProj = sumBy(months.filter((m) => m.proj), (m) => D_(m.r, 'Income Tax'));
  const ap = (sec) => (decl ? decl.items.filter((i) => i.sec === sec && i.status === 'Approved') : []);
  const hraEx = old && decl ? Math.min(Number(decl.hraApproved || 0), hra) : 0;
  const s10 = old ? sumBy(ap('Section 10'), (i) => i.approved) : 0; const ltc = old ? sumBy(ap('Section 10').filter((i) => i.code === '10(5)'), (i) => i.approved) : 0;
  const fyr = approved('finYear').find((f) => f.fy === fy); const std = Math.min(gross, Number(fyr?.stdDed || 75000)); const pt16 = old ? pt : 0;
  const incSal = Math.max(0, gross - hraEx - s10 - std - pt16); const hp = old ? -Math.min(200000, sumBy(ap('Section 24'), (i) => i.approved)) : 0; const gti = Math.max(0, incSal + hp);
  const via = ap('Chapter VI A');
  const c80 = old ? Math.min(150000, cpf + sumBy(via.filter((i) => /^C/.test(i.code)), (i) => i.approved)) : 0;
  const ccd = old ? Math.min(50000, sumBy(via.filter((i) => /^N/.test(i.code)), (i) => i.approved)) : 0;
  const d80 = old ? Math.min(25000, sumBy(via.filter((i) => /^D/.test(i.code)), (i) => i.approved)) : 0;
  const e80 = old ? sumBy(via.filter((i) => /^E/.test(i.code)), (i) => i.approved) : 0;
  const viaTot = c80 + ccd + d80 + e80; const taxable = Math.max(0, Math.round((gti - viaTot) / 10) * 10);
  const t = slabTax(taxable, fy, regime, Number(fy.slice(0, 4)) - Number(e.dob.slice(0, 4)));
  return { e, fy, regime, months, gross, basic, da, hra, arrear, other: gross - basic - da - hra - arrear, pt, cpf, hraEx, s10, ltc, std, pt16, incSal, hp, gti, c80, ccd, d80, e80, viaTot, taxable, tdsDed, tdsProj, decl, ...t, balance: t.total - tdsDed - tdsProj };
}

// Login site lookup (orgUnits by code).
export const unit = (db, code) => db.orgUnits.find((u) => u.code === code);
