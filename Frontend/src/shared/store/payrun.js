// Monthly payroll cycle: 19 steps in 8 phases, run unit-wise. Each step's run() performs the checks and returns
// { checks: [[pass|warn|fail, title, detail]], kpis: [[label, value]], summary }. view() returns the details table
// as { h: [headings], rows: [[cell]] }; a cell is text/number or a tagged object rendered by the cycle screen:
// { chip, k } status pill · { b } bold · { s } struck-through · { slip: [empNo, ym] } payslip button · { to, l } link.
// Step actions (acts) and onDone change S, so they run inside mutate().
import { S } from './state.js';
import { OFFICES, LWF, TAN, LTYPES, USERS, UNITS } from '../../data/constants.js';
import { approved, emp, U, curUnit, isStopped, absOf, attOf, leaveApps, lwpFinal, wdays, issuesOf, ptInfo, pcVal, salaryFor, processRun, arrearRows, taxComp, E_, D_, reasonOf, addNote, outstandingOf } from '../utils/engine.js';
import { recUnits } from './workflow.js';
import { fD, fM, rs, amt, monName, nowStamp, today, ymAdd, ymDiff, fyOf, pad } from '../utils/format.js';

export const PHASES = ['Setup', 'Attendance & leave', 'Employee data', 'Payroll inputs', 'Statutory & tax', 'Processing', 'Approval & payment', 'Post-payroll'];
export const STEPS = [
  { k: 'create', ph: 0, t: 'Payroll cycle created', d: 'Scope of the run: unit, month, payroll type and the employees it covers.' },
  { k: 'att', ph: 1, t: 'Attendance check', d: 'Biometric attendance for the month: present days, missing punches and late marks.' },
  { k: 'leave', ph: 1, t: 'Leave check', d: 'Leave applications falling in the month: approved, pending and balances.' },
  { k: 'lwp', ph: 1, t: 'LWP & payable days', d: 'Finalise loss-of-pay and payable days, then lock attendance for payroll.' },
  { k: 'emp', ph: 2, t: 'Employee master check', d: 'Bank account, PAN, salary type and cost center for every employee.' },
  { k: 'sep', ph: 2, t: 'Joiners & separations', d: 'New joiners paid pro-rata and employees retiring this month.' },
  { k: 'rev', ph: 2, t: 'Pay revision & DA check', d: 'DA rate, HRA city class, annual increment and pay scale.' },
  { k: 'loan', ph: 3, t: 'Loan & advance check', d: 'EMIs due this month, undisbursed advances and pending foreclosures.' },
  { k: 'adhoc', ph: 3, t: 'Adhoc, overtime & arrears', d: 'Approved one-off items and arrears payable with this salary.' },
  { k: 'hold', ph: 3, t: 'Salary holds', d: 'Stop payments that will hold salary this month.' },
  { k: 'stat', ph: 4, t: 'Statutory deductions check', d: 'CPF wages, professional tax slab, ESI eligibility and labour welfare fund.' },
  { k: 'tax', ph: 4, t: 'Income tax (TDS) check', d: 'Projected tax, pending declarations and PAN status.' },
  { k: 'proc', ph: 5, t: 'Process payroll', d: 'Compute earnings, deductions and net pay for every employee in scope.' },
  { k: 'reg', ph: 5, t: 'Payroll register review', d: 'Paycode-wise totals and sanity checks on the processed result.' },
  { k: 'var', ph: 5, t: 'Variance review', d: "Compare each employee's net pay with the previous month." },
  { k: 'auth', ph: 6, t: 'Authorize payroll', d: 'Competent authority reviews the checks and signs off.' },
  { k: 'bank', ph: 6, t: 'Bank advice & disbursement', d: 'Generate the bank transfer file and release salary.' },
  { k: 'remit', ph: 7, t: 'Statutory remittance', d: 'CPF (ECR), TDS challan 281 and professional tax due for the month.' },
  { k: 'close', ph: 7, t: 'Publish payslips & close', d: 'Release payslips to employees and lock the cycle.' },
];
export const NST = STEPS.length;
export const PRECHECK_END = 11;
const P_ = 'pass', W_ = 'warn', X_ = 'fail';
const issue = (t) => ({ chip: t, k: 'b' });
const who = (e) => `${e.empNo} · ${e.name}`;

export const cycEmps = (c) => S.emps.filter((e) => e.offName === c.unit && S.empSal[e.empNo] && S.empSal[e.empNo].payrollType === c.payrollType && (!c.salTypes.length || c.salTypes.includes(S.empSal[e.empNo].salaryType)));
export const unitAll = (c) => S.emps.filter((e) => e.offName === c.unit);
export const cycRows = (c) => (S.runs[c.ym]?.rows || []).filter((r) => cycEmps(c).some((e) => e.empNo === r.empNo));
const authIdx = () => STEPS.findIndex((s) => s.k === 'auth');
const bankBatch = (c) => ({ id: c.id, on: today(), items: cycRows(c).filter((r) => r.status === 'Authorized').map((r) => ({ id: c.id, empNo: r.empNo, type: `Salary ${fM(c.ym)}`, amount: r.net })) });

export const IMPL = {
  create: { does: ['Confirm unit, month and payroll type', 'List employees in scope', 'Flag employees excluded because their salary type is not mapped'],
    run: (c) => { const E = cycEmps(c), A = unitAll(c); const ex = A.filter((e) => !E.includes(e)); const pi = ptInfo(c.payrollType, c.ym);
      return { checks: [[P_, 'Cycle scope set', `${c.unit} · ${monName(c.ym)} · ${c.payrollType} · ${c.salTypes.join(', ')}`], [P_, 'Employees in scope', `${E.length} employee(s)`], [ex.length ? W_ : P_, 'Employees outside this cycle', ex.length ? ex.map((e) => e.name).join(', ') : 'None'], [P_, 'Cut-off and payout dates', `${fD(pi.cut)} / ${fD(pi.pay)}`]], kpis: [['In scope', E.length], ['Excluded', ex.length], ['Cut-off', fD(pi.cut)], ['Payout', fD(pi.pay)]], summary: `${E.length} employees in scope` }; },
    view: (c) => { const E = cycEmps(c); return { h: ['Employee', 'Designation', 'Grade', 'Salary Type', 'In cycle'], rows: unitAll(c).map((e) => [who(e), e.desig, e.grade, S.empSal[e.empNo]?.salaryType || '—', E.includes(e) ? { chip: 'Yes', k: 'ok' } : issue('No – salary type not mapped')]) }; } },
  att: { does: ['Pull biometric attendance for every employee', 'Count working days, present days and leave', 'Flag missing punches and late marks'],
    run: (c) => { const R = cycEmps(c).map((e) => [e, attOf(c.ym, e.empNo)]); const miss = R.filter(([, a]) => a.miss && !a.fixed);
      return { checks: [[P_, 'Biometric data received', `${R.length}/${R.length} employees · ${wdays(c.ym)} working days in ${monName(c.ym)}`], [miss.length ? W_ : P_, 'Missing punches', miss.length ? miss.map(([e, a]) => `${e.name} (${a.miss})`).join(', ') : 'All punches complete'], [P_, 'Late marks recorded', `${R.reduce((s, [, a]) => s + a.late, 0)} late mark(s) – no pay impact`]], kpis: [['Working days', wdays(c.ym)], ['Avg. present', R.length ? Math.round(R.reduce((s, x) => s + x[1].present, 0) / R.length) : 0], ['Missing punches', miss.reduce((s, x) => s + x[1].miss, 0)], ['Late marks', R.reduce((s, x) => s + x[1].late, 0)]], summary: `${R.length} checked${miss.length ? `, ${miss.length} with missing punches` : ''}` }; },
    view: (c) => ({ h: ['Employee', 'Working Days', 'Present', 'On Leave', 'Absent (LWP)', 'Missing Punches', 'Late Marks', 'Status'], rows: cycEmps(c).map((e) => { const a = attOf(c.ym, e.empNo); return [who(e), a.W, a.present, a.leave, a.lwp, a.miss ? (a.fixed ? { s: a.miss, after: ' regularised' } : a.miss) : 0, a.late, a.miss && !a.fixed ? issue('Regularise') : { chip: 'OK', k: 'ok' }]; }) }),
    acts: [{ id: 'regAll', l: 'Regularise missing punches', fn: (c) => { S.attFix = S.attFix || {}; S.attFix[c.ym] = S.attFix[c.ym] || {}; cycEmps(c).forEach((e) => { if (attOf(c.ym, e.empNo).miss) S.attFix[c.ym][e.empNo] = true; }); return 'Missing punches regularised'; } }] },
  leave: { does: ['Collect leave applications falling in the month', 'Check approval status and leave balance', 'Pending leave must be approved or treated as LWP'],
    run: (c) => { const L = cycEmps(c).flatMap((e) => leaveApps(c.ym, e.empNo).map((l) => ({ e, ...l }))); const pend = L.filter((l) => l.status === 'Pending'); const low = L.filter((l) => l.days > l.bal); const appr = L.filter((l) => l.status === 'Approved');
      return { checks: [[P_, 'Approved leave', `${appr.length} application(s), ${appr.reduce((s, l) => s + l.days, 0)} day(s)`], [pend.length ? W_ : P_, 'Pending leave applications', pend.length ? pend.map((l) => `${l.e.name} – ${LTYPES[l.type]} ${l.days}d`).join(', ') : 'None'], [low.length ? W_ : P_, 'Leave balance', low.length ? `${low.length} application(s) exceed balance` : 'Sufficient for all'], [P_, 'Converted to LWP', `${L.filter((l) => l.status === 'LWP').reduce((s, l) => s + l.days, 0)} day(s)`]], kpis: [['Applications', L.length], ['Approved', appr.length], ['Pending', pend.length], ['Converted to LWP', L.filter((l) => l.status === 'LWP').length]], summary: `${L.length} applications${pend.length ? `, ${pend.length} pending` : ''}` }; },
    view: (c) => ({ h: ['Application', 'Employee', 'Leave Type', 'From', 'To', 'Days', 'Balance', 'Status'], rows: cycEmps(c).flatMap((e) => leaveApps(c.ym, e.empNo).map((l) => [l.id, who(e), LTYPES[l.type], fD(l.from), fD(l.to), l.days, l.bal, { chip: l.status === 'LWP' ? 'Converted to LWP' : l.status }])) }),
    acts: [{ id: 'lvApp', l: 'Approve all pending leave', fn: (c) => { S.leaveAct = S.leaveAct || {}; cycEmps(c).forEach((e) => leaveApps(c.ym, e.empNo).filter((l) => l.status === 'Pending').forEach((l) => { S.leaveAct[l.id] = 'Approved'; })); return 'Pending leave approved'; } },
      { id: 'lvLwp', l: 'Treat pending leave as LWP', cls: 'gh', fn: (c) => { S.leaveAct = S.leaveAct || {}; cycEmps(c).forEach((e) => leaveApps(c.ym, e.empNo).filter((l) => l.status === 'Pending').forEach((l) => { S.leaveAct[l.id] = 'LWP'; })); return 'Pending leave converted to LWP'; } }] },
  lwp: { does: ['Add absences and leave converted to LWP', 'Work out payable days (30 − LWP) per employee', 'Lock attendance so it cannot change during processing'],
    run: (c) => { const R = cycEmps(c).map((e) => [e, lwpFinal(c.ym, e.empNo)]); const z = R.filter((x) => x[1].payable <= 0);
      return { checks: [[P_, 'Payable days computed', `${R.length} employee(s)`], [P_, 'Employees with LWP', R.filter((x) => x[1].total).map(([e, l]) => `${e.name} (${l.total})`).join(', ') || 'None'], [z.length ? X_ : P_, 'Zero payable days', z.length ? z.map((x) => x[0].name).join(', ') : 'None'], [P_, 'Attendance lock', 'Will be locked on completion']], kpis: [['Employees', R.length], ['Total LWP days', R.reduce((s, x) => s + x[1].total, 0)], ['From leave conversion', R.reduce((s, x) => s + x[1].conv, 0)], ['Full-month pay', R.filter((x) => !x[1].total).length]], summary: `${R.reduce((s, x) => s + x[1].total, 0)} LWP day(s) · attendance locked` }; },
    view: (c) => ({ h: ['Employee', 'Absent LWP', 'Leave → LWP', 'Total LWP', 'Payable Days'], rows: cycEmps(c).map((e) => { const l = lwpFinal(c.ym, e.empNo); return [who(e), l.base, l.conv, l.total, { b: l.payable }]; }) }),
    onDone: (c) => { S.absent[c.ym] = S.absent[c.ym] || {}; cycEmps(c).forEach((e) => { const a = absOf(c.ym, e.empNo); const l = lwpFinal(c.ym, e.empNo); S.absent[c.ym][e.empNo] = { ...a, LWP: l.total, _conv: l.conv }; }); S.absent[c.ym]._meta = { ...(S.absent[c.ym]._meta || {}), [c.unit]: { on: today(), by: U().name, refNo: `ATT/${c.id}`, refDoc: `attendance_${c.id}.csv`, remarks: 'Locked by payroll cycle' } }; } },
  emp: { does: ['Check bank account and duplicates', 'Check PAN, salary type and cost center', 'Link each problem to its fix screen'],
    run: (c) => { const A = unitAll(c); const I = A.map((e) => [e, issuesOf(e, c.ym).filter((x) => !x.startsWith('Salary stopped'))]); const f = (t) => I.filter((x) => x[1].some((y) => y.includes(t))); const bad = I.filter((x) => x[1].length).length;
      return { checks: [[f('Bank detail').length ? W_ : P_, 'Bank account present', f('Bank detail').map((x) => x[0].name).join(', ') || 'All present'], [f('Duplicate').length ? W_ : P_, 'Duplicate bank accounts', f('Duplicate').map((x) => x[0].name).join(', ') || 'None'], [f('PAN').length ? W_ : P_, 'PAN available', f('PAN').map((x) => x[0].name).join(', ') || 'All present'], [f('Salary type').length ? W_ : P_, 'Salary type mapped', f('Salary type').map((x) => x[0].name).join(', ') || 'All mapped'], [f('Cost center').length ? W_ : P_, 'Cost center mapped', f('Cost center').map((x) => x[0].name).join(', ') || 'All mapped']], kpis: [['Employees', A.length], ['With issues', bad], ['Ready', A.length - bad]], summary: bad ? `${bad} employee(s) with issues` : 'All ready' }; },
    view: (c) => ({ h: ['Employee', 'Designation', 'Bank', 'PAN', 'Salary Type', 'Cost Center', 'Fix'], rows: unitAll(c).map((e) => { const i = issuesOf(e, c.ym); const y = (v) => (v ? { chip: '✓', k: 'ok' } : issue('✕'));
      return [who(e), e.desig, i.some((x) => x.includes('Duplicate')) ? issue('Duplicate') : y(e.bank), y(e.pan), y(S.empSal[e.empNo]), y(S.empCC[e.empNo]), !S.empSal[e.empNo] ? { to: `/empSal?map=${e.empNo}`, l: 'Map salary type' } : !S.empCC[e.empNo] ? { to: `/empCC?map=${e.empNo}`, l: 'Map cost center' } : i.filter((x) => !x.startsWith('Salary stopped')).length ? 'Update in Core HR' : '']; }) }) },
  sep: { does: ['Find employees joining this month (pro-rata pay)', 'Find employees retiring this month (final settlement)', 'Check service records are complete'],
    run: (c) => { const A = unitAll(c); const nj = A.filter((e) => e.doj.slice(0, 7) === c.ym), ret = A.filter((e) => e.dor.slice(0, 7) === c.ym);
      return { checks: [[P_, 'New joiners', nj.map((e) => `${e.name} (${fD(e.doj)})`).join(', ') || 'None'], [ret.length ? W_ : P_, 'Retirements this month', ret.length ? ret.map((e) => `${e.name} – final settlement separately`).join(', ') : 'None'], [P_, 'Transfers in / out', 'None recorded']], kpis: [['Joiners', nj.length], ['Retiring', ret.length], ['Transfers', 0]], summary: `${nj.length} joining, ${ret.length} retiring` }; },
    view: (c) => { const near = unitAll(c).filter((e) => ymDiff(c.ym, e.dor.slice(0, 7)) >= 0 && ymDiff(c.ym, e.dor.slice(0, 7)) <= 24); return { title: 'Retiring in the next 24 months', h: ['Employee', 'Date of Birth', 'Date of Retirement', 'Months left'], rows: near.map((e) => [who(e), fD(e.dob), fD(e.dor), ymDiff(c.ym, e.dor.slice(0, 7))]) }; } },
  rev: { does: ['Confirm the approved DA rate', 'Confirm HRA rate by city class', 'Check whether annual increment is due'],
    run: (c) => { const da = pcVal('102') ?? 46.2, inc = ['01', '07'].includes(c.ym.slice(5)); const pend = (S.data.paycode || []).filter((p) => ['Pending Review', 'Pending Approval'].includes(p.status));
      return { checks: [[P_, 'DA rate (paycode 102)', `${da}% of Basic (IDA) · 50% (CDA)`], [P_, 'HRA by city class', `X ${pcVal('110', 'X') ?? 27}% · Y ${pcVal('110', 'Y') ?? 18}% · Z ${pcVal('110', 'Z') ?? 9}%`], [inc ? W_ : P_, 'Annual increment', inc ? 'Increment month – confirm increments are updated in Core HR' : 'Not due this month'], [pend.length ? W_ : P_, 'Pay code changes awaiting approval', pend.length ? `${pend.map((p) => `${p.paycode} ${p.name}`).join(', ')} – old values will be used` : 'None']], kpis: [['DA %', da], ['City class', OFFICES.find((o) => o.n === c.unit)?.city || '—'], ['Increment', inc ? 'Due' : 'Not due']], summary: `DA ${da}%${inc ? ', increment due' : ''}` }; },
    view: (c) => ({ h: ['Employee', 'Grade', 'Basic Pay', 'Salary Type', 'DA %', `HRA % (city ${OFFICES.find((o) => o.n === c.unit)?.city || ''})`], rows: cycEmps(c).map((e) => [who(e), e.grade, rs(e.basic), S.empSal[e.empNo].salaryType, S.empSal[e.empNo].salaryType === 'CDA' ? 50 : (pcVal('102') ?? 46.2), pcVal('110', e.cityClass) ?? '']) }) },
  loan: { does: ['List advance EMIs due this month', 'Find approved advances not yet paid out', 'Find advance requests still in approval'],
    run: (c) => { const u = c.unit, ym = c.ym;
      const act = approved('advReq').filter((a) => emp(a.empNo).offName === u && S.advPaid[a.id] && !a.closed).filter((a) => { const k = ymDiff(S.advPaid[a.id], ym); return k > 0 && k <= Number(a.inst); });
      const und = approved('advReq').filter((a) => emp(a.empNo).offName === u && !S.advPaid[a.id]);
      const pend = ['advReq', 'foreclose'].flatMap((k) => (S.data[k] || []).filter((r) => emp(r.empNo)?.offName === u && ['Pending Review', 'Pending Approval'].includes(r.status)));
      return { checks: [[P_, 'EMIs to recover', act.length ? act.map((a) => `${a.empName} – ${a.advName} ${rs(Math.round(a.amount / a.inst))}`).join(', ') : 'None'], [und.length ? W_ : P_, 'Approved but not disbursed', und.length ? `${und.map((a) => `${a.id} ${a.empName}`).join(', ')} – pay via Other Payment › Advances` : 'None'], [pend.length ? W_ : P_, 'Requests still in approval', pend.length ? pend.map((r) => r.id).join(', ') : 'None']], kpis: [['EMIs due', act.length], ['EMI amount', rs(act.reduce((s, a) => s + Math.round(a.amount / a.inst), 0))], ['Undisbursed', und.length], ['In approval', pend.length]], summary: `${act.length} EMI(s) due` }; },
    view: (c) => ({ h: ['Advance Id', 'Employee', 'Type', 'Sanctioned', 'Paid In', 'Installment', 'EMI', 'Outstanding'], rows: approved('advReq').filter((a) => emp(a.empNo).offName === c.unit).map((a) => [a.id, a.empName, a.advName, rs(a.amount), S.advPaid[a.id] ? fM(S.advPaid[a.id]) : 'Not paid', S.advPaid[a.id] ? `${Math.min(Number(a.inst), Math.max(0, ymDiff(S.advPaid[a.id], c.ym)))} / ${a.inst}` : '—', rs(Math.round(a.amount / a.inst)), a.closed ? 'Foreclosed' : rs(outstandingOf(a))]) }) },
  adhoc: { does: ['Pick up approved adhoc and overtime lines for the month', 'Pick up arrears payable with this salary', 'Flag items still awaiting approval (they will be left out)'],
    run: (c) => { const L = approved('adhoc').flatMap((r) => r.lines.filter((l) => l.from <= c.ym && l.to >= c.ym && emp(l.empNo).offName === c.unit)); const arr = approved('arrears').filter((r) => r.payable === c.ym && (r.unit === 'All Units' || r.unit === c.unit));
      const pend = ['adhoc', 'arrears'].flatMap((k) => (S.data[k] || []).filter((r) => ['Pending Review', 'Pending Approval'].includes(r.status) && recUnits(r).some((u) => u === c.unit || u === 'All Units')));
      const total = arr.reduce((s, r) => s + arrearRows(r).filter((x) => emp(x.empNo).offName === c.unit).reduce((a, x) => a + x.amt, 0), 0); const lv = L.reduce((s, l) => s + Number(l.value), 0);
      return { checks: [[P_, 'Adhoc / overtime lines', L.length ? `${L.length} line(s), ${rs(lv)}` : 'None'], [P_, 'Arrears payable', arr.length ? `${arr.map((r) => r.id).join(', ')} · ${rs(total)}` : 'None'], [pend.length ? W_ : P_, 'Not yet approved (excluded)', pend.length ? pend.map((r) => r.id).join(', ') : 'None']], kpis: [['Adhoc lines', L.length], ['Adhoc amount', rs(lv)], ['Arrear batches', arr.length], ['Arrear amount', rs(total)]], summary: `${L.length} adhoc, ${arr.length} arrear batch(es)` }; },
    view: (c) => ({ h: ['Request', 'Employee', 'Paycode', 'Type', 'Months', 'Value'], rows: approved('adhoc').flatMap((r) => r.lines.filter((l) => l.from <= c.ym && l.to >= c.ym && emp(l.empNo).offName === c.unit).map((l) => [r.id, `${l.empNo} · ${l.empName}`, `${l.paycode} · ${l.pcName}`, l.compType, `${fM(l.from)} – ${fM(l.to)}`, rs(l.value)])) }) },
  hold: { does: ['Find stop-payment orders covering the month', 'Confirm those salaries will be held'],
    run: (c) => { const H = cycEmps(c).filter((e) => isStopped(e.empNo, c.ym)); return { checks: [[P_, 'Salaries on hold', H.length ? H.map((e) => e.name).join(', ') : 'None'], [P_, 'Release orders', 'None pending']], kpis: [['On hold', H.length], ['To be paid', cycEmps(c).length - H.length]], summary: `${H.length} held` }; },
    view: (c) => ({ h: ['Employee', 'Reason', 'From', 'To', 'Ref.'], rows: cycEmps(c).filter((e) => isStopped(e.empNo, c.ym)).map((e) => { const s = S.stops.find((x) => x.empNo === e.empNo && x.from <= c.ym && (!x.to || x.to >= c.ym)); return [who(e), s.reason, fM(s.from), fM(s.to), s.refNo]; }) }) },
  stat: { does: ['Work out CPF wages (Basic + DA) and 12% contribution', 'Match each employee to a professional tax slab', 'Check ESI eligibility and labour welfare fund'],
    run: (c) => { const E = cycEmps(c); const st = OFFICES.find((o) => o.n === c.unit)?.state; const ptSlab = approved('profTax').some((p) => p.state === st); const R = E.map((e) => [e, salaryFor(e, c.ym)]).filter((x) => x[1]); const esi = R.filter((x) => x[1].gross <= 21000); const l = LWF[st];
      return { checks: [[P_, 'CPF wages & contribution', `${rs(R.reduce((s, x) => s + E_(x[1], 'Basic Pay') + E_(x[1], 'Dearness Allowance'), 0))} wages · ${rs(R.reduce((s, x) => s + D_(x[1], 'CPF'), 0))} employee share`], [ptSlab ? P_ : W_, `Professional tax slab for ${st}`, ptSlab ? 'Found in PT master' : 'No PT slab – add one in Income Tax Slab Master'], [P_, 'ESI eligibility', `${esi.length} eligible (gross ≤ ₹21,000)`], [P_, 'Labour welfare fund', l ? (l.m.includes(c.ym.slice(5)) ? `Deduct this month: ₹${l.ee} employee / ₹${l.er} employer` : 'Not a deduction month') : `Not applicable in ${st}`]], kpis: [['CPF (EE)', rs(R.reduce((s, x) => s + D_(x[1], 'CPF'), 0))], ['Prof. tax', rs(R.reduce((s, x) => s + D_(x[1], 'Professional Tax'), 0))], ['ESI eligible', esi.length], ['State', st]], summary: 'CPF, PT, ESI checked' }; },
    view: (c) => ({ h: ['Employee', 'CPF Wages', 'CPF 12%', 'PT', 'ESI'], rows: cycEmps(c).map((e) => { const s = salaryFor(e, c.ym); if (!s) return [e.empNo, '', '', '', '']; const w = E_(s, 'Basic Pay') + E_(s, 'Dearness Allowance'); return [who(e), rs(w), rs(D_(s, 'CPF')), rs(D_(s, 'Professional Tax')), s.gross <= 21000 ? 'Eligible' : 'Above ceiling']; }) }) },
  tax: { does: ['Project annual income and tax for each employee', 'Flag missing PAN (TDS at 20% u/s 206AA)', 'Flag declarations still pending approval'],
    run: (c) => { const E = cycEmps(c); const np = E.filter((e) => !e.pan); const pend = E.filter((e) => S.itDecl.some((d) => d.empNo === e.empNo && d.fy === fyOf(c.ym) && d.status === 'Pending')); const tds = E.reduce((s, e) => s + D_(salaryFor(e, c.ym) || {}, 'Income Tax'), 0);
      return { checks: [[P_, 'Tax projection', `${E.length} employee(s) · TDS this month ${rs(tds)}`], [np.length ? W_ : P_, 'PAN missing', np.length ? `${np.map((e) => e.name).join(', ')} – higher TDS applies` : 'All have PAN'], [pend.length ? W_ : P_, 'Declarations pending approval', pend.length ? `${pend.map((e) => e.name).join(', ')} – New Regime assumed` : 'None']], kpis: [['TDS this month', rs(tds)], ['Old regime', E.filter((e) => S.itDecl.some((d) => d.empNo === e.empNo && d.status === 'Approved' && d.regime === 'Old Regime')).length], ['PAN missing', np.length], ['Pending decl.', pend.length]], summary: `TDS ${rs(tds)}` }; },
    view: (c) => ({ h: ['Employee', 'PAN', 'Regime', 'Monthly Gross', 'Projected Annual Tax', 'TDS This Month'], rows: cycEmps(c).map((e) => { const s = salaryFor(e, c.ym); const t = taxComp(e.empNo, fyOf(c.ym)); return [who(e), e.pan || issue('Missing'), t.regime, rs(s?.gross), rs(t.total), rs(D_(s || {}, 'Income Tax'))]; }) }) },
  proc: { btn: 'Run payroll', does: ['Calculate earnings with payable days', 'Apply CPF, PT, TDS, advance EMIs and adhoc items', 'Hold salaries under stop payment'],
    run: (c) => { const ex = S.runs[c.ym];
      if (ex && ex.rows.some((r) => r.status === 'Authorized' && cycEmps(c).some((e) => e.empNo === r.empNo))) return { checks: [[X_, 'Already authorised', 'Some employees are already authorised for this month']], kpis: [], summary: 'Blocked' };
      const nr = processRun(c.ym, { offName: c.unit, payrollType: c.payrollType, salTypes: c.salTypes });
      if (ex) { ex.rows = ex.rows.filter((r) => !nr.rows.some((n) => n.empNo === r.empNo)).concat(nr.rows); ex.processedOn = nr.processedOn; ex.status = 'Processed'; } else S.runs[c.ym] = nr;
      const R = nr.rows; const neg = R.some((r) => r.earn && r.net <= 0); const net = R.reduce((a, r) => a + (r.net || 0), 0);
      return { checks: [[P_, 'Employees processed', `${R.filter((r) => r.earn).length} of ${R.length}`], [P_, 'Salaries held', String(R.filter((r) => r.status === 'Stopped').length)], [neg ? X_ : P_, 'Net pay positive', neg ? 'Negative or zero net found' : 'All positive']], kpis: [['Processed', R.filter((r) => r.earn).length], ['Gross', rs(R.reduce((a, r) => a + (r.gross || 0), 0))], ['Deductions', rs(R.reduce((a, r) => a + (r.totDed || 0), 0))], ['Net pay', rs(net)]], summary: `${R.filter((r) => r.earn).length} processed · net ${rs(net)}` }; },
    view: (c) => ({ h: ['Employee', 'Days Paid', 'Gross', 'Deductions', 'Net Pay', 'Status', ''], rows: cycRows(c).map((r) => [who(emp(r.empNo)), r.earn ? 30 - (r.lwp || 0) : '—', amt(r.gross), amt(r.totDed), { b: amt(r.net) }, { chip: r.status }, r.earn ? { slip: [r.empNo, c.ym] } : '']), empty: 'Not processed yet.' }) },
  reg: { does: ['Total every earning and deduction paycode', 'Check gross − deductions = net for each employee', 'Check bank file total matches net pay'],
    run: (c) => { const R = cycRows(c).filter((r) => r.earn); const bad = R.filter((r) => r.gross - r.totDed !== r.net); const tot = R.reduce((a, r) => a + r.net, 0);
      return { checks: [[R.length ? P_ : X_, 'Register built', `${R.length} employee(s)`], [bad.length ? X_ : P_, 'Gross − deductions = net', bad.length ? `${bad.length} mismatch(es)` : 'Balanced for all'], [P_, 'Bank file total', `${rs(tot)} matches net pay`]], kpis: [['Employees', R.length], ['Gross', rs(R.reduce((a, r) => a + r.gross, 0))], ['Deductions', rs(R.reduce((a, r) => a + r.totDed, 0))], ['Net', rs(tot)]], summary: `Register balanced · ${rs(tot)}` }; },
    view: (c) => { const m = {}; cycRows(c).filter((r) => r.earn).forEach((r) => { r.earn.forEach((e) => { const k = `E${e[0]}`; m[k] = m[k] || ['Earning', e[0], 0, 0]; m[k][2] += 1; m[k][3] += e[1]; }); r.ded.forEach((e) => { const l = e[0].replace(/ \(\d+\/\d+\)$/, ''); const k = `D${l}`; m[k] = m[k] || ['Deduction', l, 0, 0]; m[k][2] += 1; m[k][3] += e[1]; }); }); return { h: ['Component', 'Paycode Name', 'Employees', 'Amount'], rows: Object.values(m).map((x) => [x[0], x[1], x[2], rs(x[3])]) }; } },
  var: { does: ["Compare each employee's net pay with last month", 'Flag changes above 10%, new or held employees', 'Explain each change by paycode'],
    run: (c) => { const prev = ymAdd(c.ym, -1); const R = cycRows(c).map((r) => { const p = S.runs[prev]?.rows.find((x) => x.empNo === r.empNo); const pct = p?.net ? (r.net - p.net) / p.net * 100 : null; return { r, p, pct, flag: !p || r.status === 'Stopped' || pct === null || Math.abs(pct) > 10 }; }); const F_ = R.filter((x) => x.flag);
      return { checks: [[P_, `Compared with ${monName(prev)}`, `${R.length} employee(s)`], [F_.length ? W_ : P_, 'Variance above 10%', F_.length ? F_.map((x) => emp(x.r.empNo).name + (x.pct === null ? ' (new)' : ` (${Math.round(x.pct)}%)`)).join(', ') : 'None']], kpis: [['Previous net', rs(R.reduce((a, x) => a + (x.p?.net || 0), 0))], ['Current net', rs(R.reduce((a, x) => a + x.r.net, 0))], ['Change', rs(R.reduce((a, x) => a + x.r.net - (x.p?.net || 0), 0))], ['Flagged', F_.length]], summary: `${F_.length} variance(s) flagged` }; },
    view: (c) => { const prev = ymAdd(c.ym, -1); return { h: ['Employee', 'Previous Net', 'Current Net', 'Change %', 'Reason'], rows: cycRows(c).map((r) => { const p = S.runs[prev]?.rows.find((x) => x.empNo === r.empNo); const pct = p?.net ? Math.round((r.net - p.net) / p.net * 1000) / 10 : null; return [who(emp(r.empNo)), amt(p?.net || 0), amt(r.net), pct === null ? 'New' : (Math.abs(pct) > 10 ? issue(`${pct}%`) : `${pct}%`), p ? reasonOf(p, r) : 'No previous month']; }) }; },
    acts: [{ id: 'reproc', l: 'Re-process payroll', cls: 'gh', reset: 1, fn: (c) => { const i = STEPS.findIndex((s) => s.k === 'proc'); for (let k = i; k < NST; k += 1) c.steps[k] = { status: 'Pending' }; c.cur = i; return 'Processing reset – run payroll again'; } }] },
  auth: { btn: 'Prepare for authorisation', role: 'Approver', does: ['Summarise every completed check and warning', 'Competent authority reviews and authorises', 'Payslips become visible after authorisation'],
    run: (c) => { const R = cycRows(c).filter((r) => r.earn); const w = c.steps.slice(0, authIdx()).filter((s) => s.status === 'Warning').length;
      return { checks: [[P_, 'All earlier steps complete', `${authIdx()} of ${authIdx()}`], [w ? W_ : P_, 'Steps completed with warnings', String(w)], [P_, 'Amount to authorise', `${rs(R.reduce((a, r) => a + r.net, 0))} for ${R.length} employee(s)`]], kpis: [['Employees', R.length], ['Gross', rs(R.reduce((a, r) => a + r.gross, 0))], ['Deductions', rs(R.reduce((a, r) => a + r.totDed, 0))], ['Net payable', rs(R.reduce((a, r) => a + r.net, 0))]], summary: `${R.length} employees authorised` }; },
    view: (c) => ({ h: ['Step', 'Result', 'Remarks'], rows: c.steps.slice(0, authIdx()).map((s, k) => [`${k + 1}. ${STEPS[k].t}`, { chip: s.status === 'Warning' ? 'Done with warnings' : 'Done', k: s.status === 'Warning' ? 'w' : 'ok', after: ` ${s.summary || ''}` }, s.remarks || '']) }),
    onDone: (c) => { const R = cycRows(c).filter((r) => r.earn); R.forEach((r) => { r.status = 'Authorized'; }); const run = S.runs[c.ym]; if (run.rows.every((r) => r.status !== 'Processed')) { run.status = 'Authorized'; run.authorizedOn = nowStamp(); } c.status = 'Authorized'; } },
  bank: { btn: 'Generate bank advice', does: ['Build the NEFT bank file for authorised salaries', 'Flag employees without a bank account (pay by cheque)', 'Release salary on completion'],
    run: (c) => { const R = cycRows(c).filter((r) => r.status === 'Authorized'); const miss = R.filter((r) => !emp(r.empNo).bank); const tot = R.reduce((a, r) => a + r.net, 0);
      return { checks: [[R.length ? P_ : X_, 'Authorised salaries', `${R.length} employee(s)`], [miss.length ? W_ : P_, 'Bank account missing', miss.length ? `${miss.map((r) => emp(r.empNo).name).join(', ')} – pay by cheque` : 'None'], [P_, 'Bank file', `NEFT · ${rs(tot)}`]], kpis: [['Credits', R.length - miss.length], ['Cheques', miss.length], ['File total', rs(tot)], ['Value date', fD(ptInfo(c.payrollType, c.ym).pay)]], summary: `Bank file ${rs(tot)}` }; },
    view: (c) => ({ h: ['Employee', 'Account Number', 'IFSC', 'Mode', 'Net Pay'], rows: cycRows(c).filter((r) => r.status === 'Authorized').map((r) => { const e = emp(r.empNo); return [who(e), e.bank || issue('Missing'), e.ifsc, e.bank ? 'NEFT' : 'Cheque', rs(r.net)]; }) }),
    acts: [{ id: 'bankf', l: 'Open bank advice', cls: 'gh', keep: 1, bank: (c) => ({ kind: 'bank', batch: bankBatch(c), title: `Salary ${fM(c.ym)} · ${c.unit}` }) }],
    onDone: (c) => { c.paidOn = nowStamp(); } },
  remit: { btn: 'Compute statutory dues', does: ['CPF / EPF ECR amount and due date', 'TDS challan 281 amount and due date', 'Professional tax challan for the state'],
    run: (c) => { const R = cycRows(c).filter((r) => r.earn); const w = R.reduce((s, r) => s + E_(r, 'Basic Pay') + E_(r, 'Dearness Allowance'), 0); const cpf = R.reduce((s, r) => s + D_(r, 'CPF'), 0) + Math.round(w * 0.12); const tds = R.reduce((s, r) => s + D_(r, 'Income Tax'), 0); const pt = R.reduce((s, r) => s + D_(r, 'Professional Tax'), 0); const nx = ymAdd(c.ym, 1);
      return { checks: [[P_, 'CPF / EPF (ECR)', `${rs(cpf)} (employee + employer) · due ${fD(`${nx}-15`)}`], [P_, `TDS challan 281 – TAN ${TAN[c.unit]}`, `${rs(tds)} · due ${fD(`${nx}-07`)}`], [P_, 'Professional tax', `${rs(pt)} · due ${fD(`${nx}-15`)}`]], kpis: [['CPF / EPF', rs(cpf)], ['TDS', rs(tds)], ['Prof. tax', rs(pt)], ['Total dues', rs(cpf + tds + pt)]], summary: `Dues ${rs(cpf + tds + pt)}` }; },
    view: () => ({ links: [['/rpts?r=ecr', 'PF ECR'], ['/rpts?r=ch281', 'TDS challan 281'], ['/rpts?r=ptreg', 'Professional tax register'], ['/rpts?r=jv', 'Payroll JV']] }) },
  close: { btn: 'Publish payslips', does: ['Make payslips visible to employees', 'Notify employees', 'Lock the cycle – no further changes'],
    run: (c) => { const R = cycRows(c).filter((r) => r.status === 'Authorized'); return { checks: [[R.length ? P_ : X_, 'Payslips ready', `${R.length} payslip(s)`], [P_, 'Employee notification', `Ready to send to ${R.length} employee(s)`], [P_, 'Cycle lock', 'Cycle will be closed on completion']], kpis: [['Payslips', R.length], ['Month', monName(c.ym)]], summary: `${R.length} payslips published · cycle closed` }; },
    view: (c) => ({ h: ['Employee', 'Net Pay', 'Payslip'], rows: cycRows(c).filter((r) => r.status === 'Authorized').map((r) => [who(emp(r.empNo)), rs(r.net), { slip: [r.empNo, c.ym] }]) }),
    onDone: (c) => { c.status = 'Closed'; c.closedOn = nowStamp(); addNote(`Payslips for ${monName(c.ym)} published to ${cycRows(c).filter((r) => r.status === 'Authorized').length} employee(s) of ${c.unit}.`); } },
};

/* ---------- cycle actions (run inside mutate) ---------- */
export function newCycle(ym, unit, pt, salTypes, by, on) {
  S.seq.cycle = (S.seq.cycle || 0) + 1;
  const c = { id: `PC${1000 + S.seq.cycle}`, ym, unit, payrollType: pt, salTypes: salTypes || [], status: 'In Progress', cur: 0, steps: STEPS.map(() => ({ status: 'Pending' })), createdBy: by || U().name, createdOn: on || nowStamp() };
  S.cycles.unshift(c);
  const r = { ...IMPL.create.run(c), at: c.createdOn, by: c.createdBy };
  c.steps[0] = { status: 'Done', result: r, by: c.createdBy, at: c.createdOn, remarks: 'Cycle created', summary: r.summary }; c.cur = 1;
  return c;
}
export const findCycle = (id) => S.cycles.find((x) => x.id === id);
export function runStep(id, i) { const c = findCycle(id); const r = IMPL[STEPS[i].k].run(c); r.at = nowStamp(); r.by = U().name; c.steps[i] = { status: 'Run', result: r }; return r; }
export function completeStep(id, i, remarks) {
  const c = findCycle(id); const r = c.steps[i].result; const warn = r.checks.some((x) => x[0] === W_);
  c.steps[i] = { status: warn ? 'Warning' : 'Done', result: r, by: U().name, at: nowStamp(), remarks: remarks || '', summary: r.summary };
  const im = IMPL[STEPS[i].k]; if (im.onDone) im.onDone(c); c.cur = Math.max(c.cur, i + 1);
  addNote(`${c.id} · ${STEPS[i].t} ${warn ? 'completed with warnings' : 'completed'} by ${U().name}.`);
  return warn;
}
// Runs and completes pre-payroll checks until one needs attention. Returns { n, stop }.
export function runAllChecks(id) {
  const c = findCycle(id); let n = 0, stop = '';
  while (c.cur <= PRECHECK_END && c.status !== 'Closed') { const k = c.cur; const res = runStep(id, k); if (res.checks.some((x) => x[0] !== P_)) { stop = STEPS[k].t; break; } completeStep(id, k, 'Auto-completed (all checks passed)'); n += 1; }
  return { n, stop };
}
export const cycleDone = (c) => c.steps.filter((s) => ['Done', 'Warning'].includes(s.status)).length;

/* ---------- seeded history: 8 authorised months, closed cycles, one cycle in progress, vendors ---------- */
export function seedHistory() {
  const months = Array.from({ length: 8 }, (_, i) => ymAdd('2026-04', i));
  months.forEach((ym) => {
    const run = processRun(ym, {}); run.rows.forEach((r) => { r.status = 'Authorized'; }); run.status = 'Authorized'; run.processedOn = `${ym}-24 11:00:00`; run.authorizedOn = `${ym}-27 16:00:00`; S.runs[ym] = run;
    UNITS().forEach((u) => {
      const c = newCycle(ym, u, 'PT01', ['IDA', 'CDA'], USERS.init.name, `${ym}-18 10:00:00`);
      c.steps = STEPS.map((s, i) => ({ status: 'Done', by: s.k === 'auth' ? USERS.app.name : USERS.init.name, at: `${ym}-${pad(18 + Math.min(Math.floor(i / 2), 9))} 1${i % 10}:00:00`, remarks: 'Completed', summary: 'Completed', result: { at: '', by: '', checks: [[P_, 'Completed in the monthly run', '']], kpis: [], summary: 'Completed' } }));
      c.cur = NST; c.status = 'Closed';
    });
  });
  const c = newCycle('2026-12', 'HQ New Delhi', 'PT01', ['IDA', 'CDA'], USERS.init.name, '2026-12-14 10:00:00');
  ['att', 'leave', 'lwp'].forEach((k, j) => {
    const i = j + 1; const r = { ...IMPL[k].run(c), at: `2026-12-14 1${i}:15:00`, by: USERS.init.name }; if (IMPL[k].onDone) IMPL[k].onDone(c);
    const w = r.checks.some((x) => x[0] === W_);
    c.steps[i] = { status: w ? 'Warning' : 'Done', result: r, by: USERS.init.name, at: r.at, remarks: w ? 'Reviewed and accepted' : '', summary: r.summary }; c.cur = i + 1;
  });
  S.vendors = [
    { id: 'V01', name: 'Apex Legal Associates', pan: 'AAFFA2231K', addr: '14 Lodhi Estate, New Delhi', unit: 'HQ New Delhi', sec: '194J', rate: 10, nature: 'Fees for professional services', pays: [['2026-04-18', 85000], ['2026-07-12', 92000], ['2026-10-09', 78000]] },
    { id: 'V02', name: 'Brightline IT Services Pvt Ltd', pan: 'AABCB7789M', addr: 'Sector 62, Noida', unit: 'ZO North, Noida', sec: '194C', rate: 2, nature: 'Payment to contractors', pays: [['2026-05-22', 240000], ['2026-08-19', 185000], ['2026-11-14', 210000]] },
    { id: 'V03', name: 'Sunrise Facility Management', pan: 'AAKFS4410R', addr: 'Gomti Nagar, Lucknow', unit: 'RO Lucknow', sec: '194C', rate: 2, nature: 'Payment to contractors', pays: [['2026-06-30', 64000], ['2026-09-30', 64000], ['2026-12-05', 64000]] },
    { id: 'V04', name: 'Dr. Ritu Sinha (Medical Officer)', pan: 'BKSPS5521H', addr: 'Boring Road, Patna', unit: 'RO Patna', sec: '194J', rate: 10, nature: 'Fees for professional services', pays: [['2026-04-30', 30000], ['2026-07-31', 30000], ['2026-10-31', 30000]] },
  ];
}
// Cycle status for the dashboards.
export function cycleStatus(ym) {
  const units = curUnit() ? [curUnit()] : UNITS();
  return units.map((u) => { const c = S.cycles.find((x) => x.ym === ym && x.unit === u); return { u, c, text: c ? (c.status === 'Closed' ? 'Closed' : `Step ${Math.min(c.cur, NST - 1) + 1}/${NST} · ${STEPS[Math.min(c.cur, NST - 1)].t}`) : 'Not started' }; });
}
