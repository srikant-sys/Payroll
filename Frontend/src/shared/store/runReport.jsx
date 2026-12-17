// Report registry of the Reports Hub (salary, tax, statutory and payroll reports).
// Each report: { id, cat, n (name), d (description), f (frequency), gov (government format), ess (open to employees),
//   p (filters), go (screen to open instead), doc (statutory form, drawn by modules/Reports/pages/StatutoryForms.jsx),
//   run(P) → { cols, rows, foot?(rows), text?(rows) } }.
// cols: [label, value(row) for search/sort/export, { num, node(row) }]. foot(rows) gives one cell per column.
import { Link } from 'react-router-dom';
import { S } from './state.js';
import { STEPS } from './payrun.js';
import { LWF, TAN } from '../../data/constants.js';
import {
  approved, ccName, chal, curUnit, D_, E_, emp, encAmt, issuesOf, ptInfo, reasonOf, rowOf, salaryFor, taxComp, uEmps, uRows, UNITS,
} from '../utils/engine.js';
import { curYM, fD, fM, fyMonths, fyOf, num, qMonths, sumBy, ymAdd, ymDiff } from '../utils/format.js';
import { Chip } from '../components/ui/ui.jsx';
import { statusChip } from '../components/ui/Workflow.jsx';

/* ---------- filters ---------- */
export const P_UNIT = { k: 'unit', l: 'Unit', t: 'unit' };
export const P_YM = { k: 'ym', l: 'Payroll Month', t: 'month' };
export const P_FY = { k: 'fy', l: 'Financial Year', t: 'fy' };
export const P_Q = { k: 'q', l: 'Quarter', t: 'q' };
export const P_EMP = { k: 'emp', l: 'Employee', t: 'emp' };
export const P_VEN = { k: 'ven', l: 'Deductee', t: 'ven' };
export const Q_OPTS = [{ v: '1', l: 'Q1 (Apr–Jun)' }, { v: '2', l: 'Q2 (Jul–Sep)' }, { v: '3', l: 'Q3 (Oct–Dec)' }, { v: '4', l: 'Q4 (Jan–Mar)' }];

/* ---------- cell helpers ---------- */
const N = { num: 1 };
const nm = (no) => emp(no)?.name || '';
const who = (no) => `${no} · ${nm(no)}`;
const issue = (t) => <Chip s={t} k="b" />;
const badge = (s) => (s === 'Authorized' || s === 'Paid' ? <Chip s={s} k="ok" /> : s === 'Stopped' || s === 'Rejected' ? <Chip s={s} k="b" /> : ['Pending', 'Processed'].includes(s) ? <Chip s={s} k="w" /> : statusChip(s));
const cycLink = (c) => <Link to={`/cycles?id=${c.id}`}>{c.id}</Link>;
const strip = (l) => l.replace(/ \(\d+\/\d+\)$/, '');
// Total row: label first, blanks up to the first figure (span counts the S.No. column, as in the wireframe), then the sums.
const tot = (rows, fns, span) => [`Total (${rows.length})`, ...Array(Math.max(0, span - 2)).fill(''), ...fns.map((f) => (f === null ? '' : num(sumBy(rows, f))))];

export const RCAT = {
  all: { l: 'Total Reports', icon: 'file', sub: (L) => `${L.filter((r) => r.gov).length} government formats` },
  salary: { l: 'Salary Reports', icon: 'wallet', sub: () => 'Statements, payslip, CTC' },
  tax: { l: 'Tax Reports', icon: 'receipt', sub: () => 'Form 16, 12BA, TDS' },
  stat: { l: 'Statutory Reports', icon: 'shield', sub: () => 'PF, ESI, PT, gratuity' },
  payroll: { l: 'Payroll Reports', icon: 'list', sub: () => 'Registers, status, exceptions' },
};

export const REPORTS = [
  // ---------- salary
  { id: 'payslip', cat: 'salary', n: 'Payslip', d: 'Monthly salary slip for an employee, printable and downloadable.', f: 'Monthly', ess: 1, go: '/slip' },
  { id: 'salstmt', cat: 'salary', n: 'Salary Statement', d: 'Employee-wise gross, deductions and net pay for the month.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => ({ cols: [['Employee Number', (x) => x.empNo], ['Employee Name', (x) => nm(x.empNo)], ['Designation', (x) => emp(x.empNo).desig], ['Unit', (x) => emp(x.empNo).offName], ['Days Paid', (x) => 30 - (x.lwp || 0)], ['Gross', (x) => num(x.gross), N], ['Deductions', (x) => num(x.totDed), N], ['Net Pay', (x) => num(x.net), N], ['Status', (x) => x.status, { node: (x) => badge(x.status) }]],
      rows: uRows(P.unit, P.ym), foot: (rs) => tot(rs, [(x) => x.gross, (x) => x.totDed, (x) => x.net, null], 6) }) },
  { id: 'salreg', cat: 'salary', n: 'Salary Register', d: 'Paycode-wise register with every earning and deduction column.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const r = uRows(P.unit, P.ym);
      const eL = [...new Set(r.flatMap((x) => x.earn.map((e) => e[0])))], dL = [...new Set(r.flatMap((x) => x.ded.map((e) => strip(e[0]))))];
      const g = (x, l, d) => (d ? x.ded : x.earn).filter((e) => strip(e[0]) === l).reduce((a, e) => a + e[1], 0);
      return { cols: [['Emp No', (x) => x.empNo], ['Name', (x) => nm(x.empNo)], ...eL.map((l) => [l, (x) => num(g(x, l)), N]), ['Arrears', (x) => num(x.arrear), N], ['Gross', (x) => num(x.gross), N], ...dL.map((l) => [l, (x) => num(g(x, l, 1)), N]), ['Total Ded.', (x) => num(x.totDed), N], ['Net', (x) => num(x.net), N]],
        rows: r, foot: (rs) => tot(rs, [...eL.map((l) => (x) => g(x, l)), (x) => x.arrear, (x) => x.gross, ...dL.map((l) => (x) => g(x, l, 1)), (x) => x.totDed, (x) => x.net], 3) };
    } },
  { id: 'ctc', cat: 'salary', n: 'CTC Statement', d: 'Annual cost to company with employer CPF and gratuity provision.', f: 'Annual', p: [P_UNIT],
    run: (P) => {
      const ym = curYM();
      const r = uEmps(P.unit).map((e) => { const s = salaryFor(e, ym); if (!s) return null; const w = E_(s, 'Basic Pay') + E_(s, 'Dearness Allowance'); return { e, g: s.gross - s.arrear, er: Math.round(w * 0.12), gr: Math.round(w * 0.0481) }; }).filter(Boolean);
      const m = (x) => x.g + x.er + x.gr;
      return { cols: [['Employee', (x) => `${x.e.empNo} · ${x.e.name}`], ['Grade', (x) => x.e.grade], ['Monthly Gross', (x) => num(x.g), N], ['Employer CPF (12%)', (x) => num(x.er), N], ['Gratuity Provision (4.81%)', (x) => num(x.gr), N], ['Monthly CTC', (x) => num(m(x)), N], ['Annual CTC', (x) => num(m(x) * 12), N]],
        rows: r, foot: (rs) => tot(rs, [(x) => x.g, (x) => x.er, (x) => x.gr, m, (x) => m(x) * 12], 3) };
    } },
  { id: 'bankadv', cat: 'salary', n: 'Bank Advice / Transfer Statement', d: 'Account-wise net salary credit file for authorised payroll.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => ({ cols: [['Employee Number', (x) => x.empNo], ['Beneficiary Name', (x) => nm(x.empNo)], ['Account Number', (x) => emp(x.empNo).bank || 'MISSING', { node: (x) => emp(x.empNo).bank || issue('MISSING') }], ['IFSC', (x) => emp(x.empNo).ifsc], ['Amount', (x) => num(x.net), N], ['Mode', () => 'NEFT'], ['Narration', () => `SALARY ${fM(P.ym)}`]],
      rows: uRows(P.unit, P.ym).filter((x) => x.status === 'Authorized'), foot: (rs) => tot(rs, [(x) => x.net, null, null], 5) }) },
  { id: 'arrstmt', cat: 'salary', n: 'Arrear Statement', d: 'Arrears paid with the month\'s salary, employee-wise.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => ({ cols: [['Employee', (x) => who(x.empNo)], ['Salary Type', (x) => x.salaryType], ['Arrear Amount', (x) => num(x.arrear), N], ['Batches', (x) => approved('arrears').filter((a) => a.payable === P.ym && a.salaryType === x.salaryType).map((a) => `${a.id} (${a.desc})`).join(', ')]],
      rows: uRows(P.unit, P.ym).filter((x) => x.arrear > 0), foot: (rs) => tot(rs, [(x) => x.arrear, null], 3) }) },
  { id: 'ytd', cat: 'salary', n: 'YTD Earnings Statement', d: 'Financial-year-to-date gross, CPF, TDS and net per employee.', f: 'Annual', p: [P_UNIT, P_FY],
    run: (P) => {
      const M = fyMonths(P.fy);
      const r = uEmps(P.unit).map((e) => { const R = M.map((m) => rowOf(m, e.empNo)).filter(Boolean); return { e, n: R.length, g: sumBy(R, (x) => x.gross), c: sumBy(R, (x) => D_(x, 'CPF')), t: sumBy(R, (x) => D_(x, 'Income Tax')), net: sumBy(R, (x) => x.net) }; }).filter((x) => x.n);
      return { cols: [['Employee', (x) => `${x.e.empNo} · ${x.e.name}`], ['Months Paid', (x) => x.n], ['Gross YTD', (x) => num(x.g), N], ['CPF YTD', (x) => num(x.c), N], ['TDS YTD', (x) => num(x.t), N], ['Net YTD', (x) => num(x.net), N]],
        rows: r, foot: (rs) => tot(rs, [(x) => x.n, (x) => x.g, (x) => x.c, (x) => x.t, (x) => x.net], 2) };
    } },
  { id: 'encstmt', cat: 'salary', n: 'Leave Encashment Statement', d: 'Leave encashment requests with days and amount.', f: 'On demand', p: [P_UNIT],
    run: (P) => ({ cols: [['Request', (x) => x.id], ['Employee', (x) => who(x.empNo)], ['Leave Type', (x) => x.leaveType], ['Days', (x) => x.days], ['Amount', (x) => num(encAmt(x)), N], ['Status', (x) => x.status, { node: (x) => badge(x.status) }]],
      rows: S.encash.filter((x) => !P.unit || emp(x.empNo).offName === P.unit), foot: (rs) => tot(rs, [(x) => x.days, (x) => encAmt(x), null], 4) }) },
  // ---------- tax
  { id: 'f16a', cat: 'tax', gov: 1, n: 'Form 16 – Part A', d: 'TDS certificate on salary u/s 203: quarter-wise TDS and challans.', f: 'Annual', ess: 1, p: [P_UNIT, P_FY, P_EMP], doc: 'f16a' },
  { id: 'f16b', cat: 'tax', gov: 1, n: 'Form 16 – Part B', d: 'Annexure: salary, exemptions, deductions and tax computation.', f: 'Annual', ess: 1, p: [P_UNIT, P_FY, P_EMP], doc: 'f16b' },
  { id: 'f16av', cat: 'tax', gov: 1, n: 'Form 16A (Non-salary TDS)', d: 'Quarterly TDS certificate for professionals and contractors (194J/194C).', f: 'Quarterly', p: [P_UNIT, P_FY, P_Q, P_VEN], doc: 'f16av' },
  { id: 'f12ba', cat: 'tax', n: 'Form 12BA', d: 'Statement of perquisites and profits in lieu of salary.', f: 'Annual', ess: 1, p: [P_UNIT, P_FY, P_EMP], doc: 'f12ba' },
  { id: 'f12bb', cat: 'tax', n: 'Form 12BB', d: 'Employee\'s statement of claims (HRA, LTC, Sec 24, VI-A).', f: 'Annual', ess: 1, p: [P_UNIT, P_FY, P_EMP], doc: 'f12bb' },
  { id: 'tdsreg', cat: 'tax', n: 'Monthly TDS Register', d: 'Employee-wise TDS deducted in the month with YTD and projection.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const fy = fyOf(P.ym);
      const r = uRows(P.unit, P.ym).map((x) => ({ x, t: taxComp(x.empNo, fy) }));
      return { cols: [['Employee', (o) => who(o.x.empNo)], ['PAN', (o) => emp(o.x.empNo).pan || 'Missing', { node: (o) => emp(o.x.empNo).pan || issue('Missing') }], ['Regime', (o) => o.t.regime], ['Gross (Month)', (o) => num(o.x.gross), N], ['TDS (Month)', (o) => num(D_(o.x, 'Income Tax')), N], ['TDS YTD', (o) => num(o.t.tdsDed), N], ['Projected Annual Tax', (o) => num(o.t.total), N], ['Balance', (o) => num(o.t.balance), N]],
        rows: r, foot: (rs) => tot(rs, [(o) => o.x.gross, (o) => D_(o.x, 'Income Tax'), (o) => o.t.tdsDed, (o) => o.t.total, (o) => o.t.balance], 4) };
    } },
  { id: 'f24q', cat: 'tax', gov: 1, n: 'Form 24Q – Annexure I (Quarterly)', d: 'Deductee-wise salary TDS for the quarter as filed in the TDS return.', f: 'Quarterly', p: [P_UNIT, P_FY, P_Q],
    run: (P) => {
      const r = []; qMonths(P.fy, Number(P.q)).forEach((m) => uRows(P.unit, m).forEach((x) => r.push({ m, x, c: chal(m, emp(x.empNo).offName) })));
      return { cols: [['PAN', (o) => emp(o.x.empNo).pan || 'PANNOTAVBL'], ['Employee Ref', (o) => o.x.empNo], ['Name', (o) => nm(o.x.empNo)], ['Section', () => '192'], ['Date of Payment', (o) => fD(ptInfo('PT01', o.m).pay)], ['Amount Paid', (o) => num(o.x.gross), N], ['TDS', (o) => num(D_(o.x, 'Income Tax')), N], ['Date of Deduction', (o) => fD(ptInfo('PT01', o.m).pay)], ['BSR Code', (o) => o.c.bsr], ['Challan Serial', (o) => o.c.no], ['Deposited', (o) => (o.c.dep ? 'Yes' : 'Due')]],
        rows: r, foot: (rs) => [`Total (${rs.length} entries)`, '', '', '', '', num(sumBy(rs, (o) => o.x.gross)), num(sumBy(rs, (o) => D_(o.x, 'Income Tax'))), '', '', '', ''] };
    } },
  { id: 'f24q2', cat: 'tax', gov: 1, n: 'Form 24Q – Annexure II (Annual)', d: 'Annual salary details per employee filed with the Q4 return.', f: 'Annual', p: [P_UNIT, P_FY],
    run: (P) => ({ cols: [['PAN', (t) => t.e.pan || 'PANNOTAVBL'], ['Name', (t) => t.e.name], ['Regime', (t) => t.regime], ['Gross Salary', (t) => num(t.gross), N], ['Exempt u/s 10', (t) => num(t.hraEx + t.s10), N], ['Std. Deduction', (t) => num(t.std), N], ['Prof. Tax', (t) => num(t.pt16), N], ['House Property', (t) => num(t.hp), N], ['VI-A', (t) => num(t.viaTot), N], ['Taxable Income', (t) => num(t.taxable), N], ['Tax + Cess', (t) => num(t.total), N], ['TDS (incl. projected)', (t) => num(t.tdsDed + t.tdsProj), N], ['Shortfall/(Excess)', (t) => num(t.balance), N]],
      rows: uEmps(P.unit).filter((e) => S.empSal[e.empNo]).map((e) => taxComp(e.empNo, P.fy)).filter((t) => t.months.length) }) },
  { id: 'ch281', cat: 'tax', gov: 1, n: 'TDS Challan (ITNS 281) Summary', d: 'Month-wise TDS deposited per unit with BSR code and challan number.', f: 'Monthly', p: [P_UNIT, P_FY],
    run: (P) => {
      const r = []; fyMonths(P.fy).filter((m) => S.runs[m]).forEach((m) => (P.unit ? [P.unit] : UNITS()).forEach((u) => r.push({ m, u, t: sumBy(uRows(u, m), (x) => D_(x, 'Income Tax')), c: chal(m, u) })));
      return { cols: [['Month', (o) => fM(o.m)], ['Unit', (o) => o.u], ['TAN', (o) => TAN[o.u]], ['Nature', () => '192 – Salary'], ['TDS Amount', (o) => num(o.t), N], ['BSR Code', (o) => o.c.bsr], ['Challan Serial', (o) => o.c.no], ['Due / Deposit Date', (o) => fD(o.c.date)], ['Status', (o) => (o.c.dep ? 'Paid' : 'Pending'), { node: (o) => badge(o.c.dep ? 'Paid' : 'Pending') }]],
        rows: r, foot: (rs) => ['Total', '', '', '', num(sumBy(rs, (o) => o.t)), '', '', '', ''] };
    } },
  { id: 'itcomp', cat: 'tax', n: 'Income Tax Computation Sheet', d: 'Month-wise actual + projected income with full tax working.', f: 'Annual', ess: 1, p: [P_UNIT, P_FY, P_EMP], doc: 'itcomp' },
  // ---------- statutory
  { id: 'ecr', cat: 'stat', gov: 1, n: 'PF ECR (Electronic Challan cum Return)', d: 'Member-wise EPF/EPS/EDLI wages and contributions for upload.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const r = uRows(P.unit, P.ym).map((x) => { const w = E_(x, 'Basic Pay') + E_(x, 'Dearness Allowance'); const eps = Math.round(Math.min(15000, w) * 0.0833); return { x, w, ew: Math.min(15000, w), ee: D_(x, 'CPF'), eps, er: Math.round(w * 0.12) - eps }; });
      const uan = (o) => `1001${o.x.empNo}01`;
      return { cols: [['UAN', uan], ['Member Name', (o) => nm(o.x.empNo).toUpperCase()], ['Gross Wages', (o) => num(o.x.gross), N], ['EPF Wages', (o) => num(o.w), N], ['EPS Wages', (o) => num(o.ew), N], ['EDLI Wages', (o) => num(o.ew), N], ['EPF Contri (EE)', (o) => num(o.ee), N], ['EPS Contri', (o) => num(o.eps), N], ['EPF-EPS Diff (ER)', (o) => num(o.er), N], ['NCP Days', (o) => o.x.lwp || 0], ['Refund of Advances', () => 0]],
        rows: r, foot: (rs) => tot(rs, [(o) => o.x.gross, (o) => o.w, (o) => o.ew, (o) => o.ew, (o) => o.ee, (o) => o.eps, (o) => o.er, (o) => o.x.lwp || 0, null], 3),
        text: (rs) => rs.map((o) => [uan(o), nm(o.x.empNo).toUpperCase(), o.x.gross, o.w, o.ew, o.ew, o.ee, o.eps, o.er, o.x.lwp || 0, 0].join('#~#')).join('\n') };
    } },
  { id: 'cpfreg', cat: 'stat', n: 'CPF Contribution Register', d: 'Month-wise employee and employer contribution with challan dates.', f: 'Annual', p: [P_UNIT, P_FY],
    run: (P) => {
      const r = fyMonths(P.fy).filter((m) => S.runs[m]).map((m) => { const R = uRows(P.unit, m); const w = sumBy(R, (x) => E_(x, 'Basic Pay') + E_(x, 'Dearness Allowance')); return { m, n: R.length, w, ee: sumBy(R, (x) => D_(x, 'CPF')), er: Math.round(w * 0.12) }; });
      return { cols: [['Month', (o) => fM(o.m)], ['Members', (o) => o.n], ['CPF Wages', (o) => num(o.w), N], ['Employee Share', (o) => num(o.ee), N], ['Employer Share', (o) => num(o.er), N], ['Total', (o) => num(o.ee + o.er), N], ['Remitted On', (o) => fD(`${ymAdd(o.m, 1)}-15`)]],
        rows: r, foot: (rs) => tot(rs, [(o) => o.n, (o) => o.w, (o) => o.ee, (o) => o.er, (o) => o.ee + o.er, null], 2) };
    } },
  { id: 'esi', cat: 'stat', n: 'ESI Contribution Register', d: 'ESI eligibility (gross ≤ ₹21,000) with 0.75% / 3.25% contribution.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const ee = (o) => (o.el ? Math.ceil(o.x.gross * 0.0075) : 0), er = (o) => (o.el ? Math.ceil(o.x.gross * 0.0325) : 0);
      return { cols: [['IP Number', (o) => `31${o.x.empNo}0`], ['Employee', (o) => who(o.x.empNo)], ['Gross Wages', (o) => num(o.x.gross), N], ['Eligible', (o) => (o.el ? 'Yes' : 'No (above ceiling)')], ['EE 0.75%', (o) => num(ee(o)), N], ['ER 3.25%', (o) => num(er(o)), N], ['Days Worked', (o) => 30 - (o.x.lwp || 0)]],
        rows: uRows(P.unit, P.ym).map((x) => ({ x, el: x.gross <= 21000 })), foot: (rs) => tot(rs, [(o) => o.x.gross, null, ee, er, null], 3) };
    } },
  { id: 'ptreg', cat: 'stat', n: 'Professional Tax Register', d: 'State-wise PT deducted per employee against the PT master slabs.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const mg = (x) => x.gross - x.arrear;
      const slab = (x) => { const p = approved('profTax').find((q) => q.state === emp(x.empNo).state && mg(x) >= Number(q.from) && mg(x) <= Number(q.to)); return p ? `${num(p.from)} – ${Number(p.to) >= 99999999 ? 'above' : num(p.to)}` : 'Not applicable'; };
      return { cols: [['State', (x) => emp(x.empNo).state], ['Employee', (x) => who(x.empNo)], ['Monthly Gross', (x) => num(mg(x)), N], ['Slab', slab], ['PT Deducted', (x) => num(D_(x, 'Professional Tax')), N]],
        rows: uRows(P.unit, P.ym), foot: (rs) => tot(rs, [mg, null, (x) => D_(x, 'Professional Tax')], 3) };
    } },
  { id: 'grat', cat: 'stat', n: 'Gratuity Statement', d: 'Gratuity liability = 15/26 × (Basic + DA) × completed years, capped at ₹20 lakh.', f: 'As on date', p: [P_UNIT],
    run: (P) => {
      const r = uEmps(P.unit).map((e) => {
        const s = salaryFor(e, curYM()) || { earn: [] }; const w = E_(s, 'Basic Pay') + E_(s, 'Dearness Allowance') || Math.round(e.basic * 1.462);
        const mo = ymDiff(e.doj.slice(0, 7), curYM()); const yrs = Math.floor(mo / 12) + (mo % 12 >= 6 ? 1 : 0);
        return { e, w, yrs, g: Math.min(2000000, Math.round((15 / 26) * w * yrs)), el: yrs >= 5 };
      });
      return { cols: [['Employee', (o) => `${o.e.empNo} · ${o.e.name}`], ['Date of Joining', (o) => fD(o.e.doj)], ['Years (rounded)', (o) => o.yrs], ['Last Basic + DA', (o) => num(o.w), N], ['Eligible (≥5 yrs)', (o) => (o.el ? 'Yes' : 'No')], ['Gratuity Liability', (o) => num(o.g), N]],
        rows: r, foot: (rs) => tot(rs, [(o) => o.w, null, (o) => o.g], 4) };
    } },
  { id: 'lwf', cat: 'stat', n: 'Labour Welfare Fund Register', d: 'State LWF contributions for the applicable deduction months.', f: 'Half-yearly', p: [P_UNIT, P_YM],
    run: (P) => {
      const mm = P.ym.slice(5);
      const r = uEmps(P.unit).map((e) => { const l = LWF[e.state]; return { e, l, ap: !!(l && l.m.includes(mm)) }; });
      return { cols: [['State', (o) => o.e.state], ['Employee', (o) => `${o.e.empNo} · ${o.e.name}`], ['LWF Applicable', (o) => (o.l ? (o.ap ? 'Yes – this month' : 'Not a deduction month') : 'No LWF in state')], ['Employee Share', (o) => (o.ap ? o.l.ee : 0), N], ['Employer Share', (o) => (o.ap ? o.l.er : 0), N]],
        rows: r, foot: (rs) => ['Total', '', '', String(sumBy(rs, (o) => (o.ap ? o.l.ee : 0))), String(sumBy(rs, (o) => (o.ap ? o.l.er : 0)))] };
    } },
  { id: 'f3a', cat: 'stat', gov: 1, n: 'Form 3A – PF Contribution Card', d: 'Annual member-wise contribution card for provident fund.', f: 'Annual', ess: 1, p: [P_UNIT, P_FY, P_EMP], doc: 'f3a' },
  // ---------- payroll
  { id: 'unitsum', cat: 'payroll', n: 'Payroll Register – Unit Summary', d: 'Unit-wise headcount, gross, deductions, net and cycle status.', f: 'Monthly', p: [P_YM],
    run: (P) => {
      const r = (curUnit() ? [curUnit()] : UNITS()).map((u) => ({ u, R: (S.runs[P.ym]?.rows || []).filter((x) => emp(x.empNo).offName === u), c: S.cycles.find((x) => x.ym === P.ym && x.unit === u) }));
      const proc = (o) => o.R.filter((x) => x.earn).length, held = (o) => o.R.filter((x) => x.status === 'Stopped').length;
      return { cols: [['Unit', (o) => o.u], ['TAN', (o) => TAN[o.u]], ['Processed', proc], ['Held', held], ['Gross', (o) => num(sumBy(o.R, (x) => x.gross)), N], ['Deductions', (o) => num(sumBy(o.R, (x) => x.totDed)), N], ['Net Pay', (o) => num(sumBy(o.R, (x) => x.net)), N], ['Cycle', (o) => (o.c ? `${o.c.id} · ${o.c.status}` : 'Not started'), { node: (o) => (o.c ? <>{cycLink(o.c)} · {o.c.status}</> : 'Not started') }]],
        rows: r, foot: (rs) => tot(rs, [proc, held, (o) => sumBy(o.R, (x) => x.gross), (o) => sumBy(o.R, (x) => x.totDed), (o) => sumBy(o.R, (x) => x.net), null], 3) };
    } },
  { id: 'pcsum', cat: 'payroll', n: 'Paycode-wise Summary', d: 'Total amount and headcount for every earning and deduction paycode.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const m = {};
      uRows(P.unit, P.ym).forEach((x) => {
        x.earn.forEach((e) => { const k = `E|${e[0]}`; m[k] = m[k] || { t: 'Earning', l: e[0], n: 0, a: 0 }; m[k].n += 1; m[k].a += e[1]; });
        x.ded.forEach((e) => { const l = strip(e[0]); const k = `D|${l}`; m[k] = m[k] || { t: 'Deduction', l, n: 0, a: 0 }; m[k].n += 1; m[k].a += e[1]; });
      });
      return { cols: [['Component', (o) => o.t], ['Paycode Name', (o) => o.l], ['Paycode', (o) => approved('paycode').find((p) => o.l.startsWith(p.name.replace(' (TDS)', '')))?.paycode || '—'], ['Employees', (o) => o.n], ['Amount', (o) => num(o.a), N]], rows: Object.values(m) };
    } },
  { id: 'ccsum', cat: 'payroll', n: 'Cost Center Summary', d: 'Salary cost booked to each cost center and natural account.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const m = {};
      uRows(P.unit, P.ym).forEach((x) => { const cc = S.empCC[x.empNo]?.code || 'Unmapped'; m[cc] = m[cc] || { cc, n: 0, g: 0, d: 0, net: 0 }; const o = m[cc]; o.n += 1; o.g += x.gross; o.d += x.totDed; o.net += x.net; });
      return { cols: [['Cost Center', (o) => o.cc], ['Name', (o) => ccName(o.cc) || 'Unmapped'], ['Natural Account', (o) => approved('costCenter').find((c) => c.code === o.cc)?.natAcc || '—'], ['Employees', (o) => o.n], ['Gross', (o) => num(o.g), N], ['Deductions', (o) => num(o.d), N], ['Net', (o) => num(o.net), N]],
        rows: Object.values(m), foot: (rs) => tot(rs, [(o) => o.n, (o) => o.g, (o) => o.d, (o) => o.net], 4) };
    } },
  { id: 'jv', cat: 'payroll', n: 'Payroll JV / GL Posting', d: 'Journal voucher: salary expense debits and statutory payable credits.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const R = uRows(P.unit, P.ym); const ex = {};
      R.forEach((x) => x.earn.forEach((e) => { ex[e[0]] = (ex[e[0]] || 0) + e[1]; }));
      const arr = sumBy(R, (x) => x.arrear);
      const na = (l) => approved('paycode').find((p) => l.startsWith(p.name))?.natAcc || '6051';
      const dsum = (f) => sumBy(R, (x) => x.ded.filter((d) => f(d[0])).reduce((a, d) => a + d[1], 0));
      const L = [
        ...Object.entries(ex).map(([l, a]) => ({ g: na(l), d: `Salary expense – ${l}`, dr: a, cr: 0 })),
        ...(arr ? [{ g: '6052', d: 'Salary arrears expense', dr: arr, cr: 0 }] : []),
        { g: '2101', d: 'CPF payable (employee share)', dr: 0, cr: sumBy(R, (x) => D_(x, 'CPF')) },
        { g: '2105', d: 'TDS on salary payable (192)', dr: 0, cr: sumBy(R, (x) => D_(x, 'Income Tax')) },
        { g: '2107', d: 'Professional tax payable', dr: 0, cr: sumBy(R, (x) => D_(x, 'Professional Tax')) },
        { g: '1405', d: 'Advances recovered', dr: 0, cr: dsum((l) => l.includes('Advance')) },
        { g: '2110', d: 'Other deductions (adhoc)', dr: 0, cr: dsum((l) => l.includes('(Adhoc)')) },
        { g: '2201', d: 'Net salary payable – bank', dr: 0, cr: sumBy(R, (x) => x.net) },
      ].filter((l) => l.dr || l.cr);
      return { cols: [['GL / Natural Account', (o) => o.g], ['Description', (o) => o.d], ['Debit', (o) => (o.dr ? num(o.dr) : ''), N], ['Credit', (o) => (o.cr ? num(o.cr) : ''), N]],
        rows: L, foot: (rs) => tot(rs, [(o) => o.dr, (o) => o.cr], 3) };
    } },
  { id: 'variance', cat: 'payroll', n: 'Variance Report', d: 'Month-on-month net pay change per employee with reasons.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const prev = ymAdd(P.ym, -1);
      const r = uRows(P.unit, P.ym).map((x) => { const p = rowOf(prev, x.empNo); return { x, p, d: x.net - (p?.net || 0) }; });
      return { cols: [['Employee', (o) => who(o.x.empNo)], [`Previous Net (${fM(prev)})`, (o) => num(o.p?.net || 0), N], ['Current Net', (o) => num(o.x.net), N], ['Difference', (o) => num(o.d), N], ['Change %', (o) => (o.p?.net ? `${Math.round((o.d / o.p.net) * 1000) / 10}%` : 'New')], ['Reason', (o) => (o.p ? reasonOf(o.p, o.x) : 'Not paid last month')]],
        rows: r, foot: (rs) => tot(rs, [(o) => o.p?.net || 0, (o) => o.x.net, (o) => o.d, null, null], 2) };
    } },
  { id: 'status', cat: 'payroll', n: 'Payroll Status Report', d: 'Cycle progress per unit: which checks are done and what is pending.', f: 'Monthly', p: [P_YM],
    run: (P) => {
      const mark = (s) => (s === 'Done' ? '✓' : s === 'Warning' ? '!' : '·');
      const st = (o) => (o.c ? (o.c.status === 'In Progress' ? 'Pending' : o.c.status) : 'Not started');
      return { cols: [['Unit', (o) => o.u], ['Cycle', (o) => o.c?.id || '—', { node: (o) => (o.c ? cycLink(o.c) : '—') }], ...STEPS.map((s, i) => [String(i + 1), (o) => (o.c ? mark(o.c.steps[i].status) : '')]), ['Status', st, { node: (o) => (o.c ? badge(st(o) === 'Closed' ? 'Approved' : st(o)) : 'Not started') }]],
        rows: (curUnit() ? [curUnit()] : UNITS()).map((u) => ({ u, c: S.cycles.find((x) => x.ym === P.ym && x.unit === u) })) };
    } },
  { id: 'except', cat: 'payroll', n: 'Exception Report', d: 'Missing bank/PAN, unmapped employees, held salary, LWP, high TDS.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const r = [];
      uEmps(P.unit).forEach((e) => {
        const x = (S.runs[P.ym]?.rows || []).find((y) => y.empNo === e.empNo); const ex = issuesOf(e, P.ym);
        if (x?.lwp) ex.push(`LWP ${x.lwp} day(s)`);
        if (x && x.earn && x.net <= 0) ex.push('Zero/negative net pay');
        if (x && x.earn && D_(x, 'Income Tax') > x.gross * 0.2) ex.push('TDS above 20% of gross');
        if (!x && S.empSal[e.empNo] && S.runs[P.ym]) ex.push('Not processed in this month');
        ex.forEach((m) => r.push({ e, m }));
      });
      return { cols: [['Employee', (o) => `${o.e.empNo} · ${o.e.name}`], ['Unit', (o) => o.e.offName], ['Exception', (o) => o.m, { node: (o) => issue(o.m) }], ['Severity', (o) => (/missing|not mapped|stopped|negative/i.test(o.m) ? 'High' : 'Medium')]], rows: r };
    } },
  { id: 'loanreg', cat: 'payroll', n: 'Loan & Advance Recovery Register', d: 'EMIs recovered through payroll with outstanding balance.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => {
      const r = []; uRows(P.unit, P.ym).forEach((x) => (x.adv || []).forEach((a) => r.push({ x, a, adv: approved('advReq').find((q) => q.empNo === x.empNo && q.advName === a.type) })));
      const out = (o) => Math.max(0, Number(o.adv?.amount || 0) - o.a.emi * o.a.paid);
      return { cols: [['Employee', (o) => who(o.x.empNo)], ['Advance Id', (o) => o.adv?.id || ''], ['Type', (o) => o.a.type], ['Sanctioned', (o) => num(o.adv?.amount), N], ['Installment', (o) => `${o.a.paid} / ${o.a.total}`], ['EMI Recovered', (o) => num(o.a.emi), N], ['Outstanding', (o) => num(out(o)), N]],
        rows: r, foot: (rs) => tot(rs, [(o) => Number(o.adv?.amount || 0), null, (o) => o.a.emi, out], 4) };
    } },
  { id: 'held', cat: 'payroll', n: 'Held Salary / Stop Payment Report', d: 'Employees whose salary is on hold with reason and period.', f: 'Monthly', p: [P_UNIT, P_YM],
    run: (P) => ({ cols: [['Employee', (s) => who(s.empNo)], ['Unit', (s) => emp(s.empNo).offName], ['From', (s) => fM(s.from)], ['To', (s) => (s.to ? fM(s.to) : '')], ['Reason', (s) => s.reason], ['Ref. Document No.', (s) => s.refNo], ['Approx. Monthly Net Held', (s) => num(salaryFor(emp(s.empNo), P.ym)?.net || 0), N]],
      rows: S.stops.filter((s) => (!P.unit || emp(s.empNo).offName === P.unit) && s.from <= P.ym && (!s.to || s.to >= P.ym)) }) },
];

export const reportById = (id) => REPORTS.find((r) => r.id === id);
