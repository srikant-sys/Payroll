// Maker → Reviewer → Approver workflow for every payroll master and transaction.
// CFG describes each module: its fields (rendered by shared/components/ui/WfForm.jsx), list columns,
// detail lines and validations. The action functions change S and must run inside mutate().
import { S } from './state.js';
import { OFFICES, GRADES, CATS, CITY, STATES, NAT, YN, TAXCAT, REG, USERS } from '../../data/constants.js';
import { approved, emp, U, curUnit, inUnit, UNITS, fyOpts, ptOpts, stOpts, pcOpts, pcName, outstandingOf, arrearRows, addNote } from '../utils/engine.js';
import { clone, fD, fM, rs, nowStamp, today } from '../utils/format.js';

const AUTH = { Initiator: 'Initiator', Reviewer: 'Reviewer', Approver: 'Approver', Employee: 'Initiator' };
export const snapOf = (r) => { const o = {}; Object.keys(r).forEach((k) => { if (!['history', 'docs', 'live'].includes(k)) o[k] = r[k]; }); return clone(o); };
export const hEntry = (rec, action, u, remarks, at) => ({ date: at || nowStamp(), version: rec.version, action, emp: u.name, desig: u.desig, div: u.div, authority: AUTH[u.role] || u.role, remarks, snap: snapOf(rec) });

const TAIL = [{ k: 'refNo', l: 'Ref. Document No.', t: 'text', req: 1, col: 1 }, { k: 'refDoc', l: 'Ref. Document', t: 'file', req: 1, col: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1, col: 1 }, { k: 'isActive', l: 'Is Active', t: 'select', o: ['Active', 'Inactive'], req: 1, col: 1, def: 'Active' }];
const setSecLimit = (r) => { r.secLimit = approved('itSection').find((s) => s.fy === r.fy && s.section === r.section)?.limit || ''; };

// Column helper for list screens: [label, value(row), { kind }] — kind 'doc' shows a document link, 'badge' a status pill.
export const CFG = {
  payrollType: { title: 'Payroll Type', grp: 'Masters', prefix: 'SR', start: 146, desc: 'Define and update payroll types (Permanent, Stipend, Deputation…) as per pre-approved circulars.', filters: ['code'],
    fields: [{ k: 'code', l: 'Payroll Type Code', t: 'text', req: 1, col: 1, lock: 1 }, { k: 'name', l: 'Payroll Type Name', t: 'text', req: 1, col: 1 }, { k: 'cutOff', l: 'Cut Off Date', t: 'select', o: () => Array.from({ length: 31 }, (_, i) => String(i + 1)), req: 1, col: 1 }, { k: 'payout', l: 'Payroll Out Date', t: 'select', o: ['Start date of the month', 'End date of the month'], req: 1, col: 1 }, { k: 'effDate', l: 'Effective Date', t: 'date', req: 1, col: 1 }, ...TAIL] },
  salaryType: { title: 'Salary Type', grp: 'Masters', prefix: 'SR', start: 60, desc: 'Salary patterns (IDA, CDA, Stipend…) per payroll type, with real-time update log.', filters: ['payrollTypeCode', 'salaryType'],
    fields: [{ k: 'payrollTypeCode', l: 'Payroll Type Code', t: 'select', o: ptOpts, req: 1, col: 1 }, { k: 'salaryType', l: 'Salary Type', t: 'text', req: 1, col: 1 }, { k: 'description', l: 'Description', t: 'text', req: 1, col: 1 }, { k: 'effDate', l: 'Effective Date', t: 'date', req: 1, col: 1 }, ...TAIL] },
  paycode: { title: 'Pay Code', grp: 'Masters', prefix: 'RO', start: 40, desc: 'Earning and deduction components (Basic, DA, HRA, CPF…) routed through the approval matrix.', filters: ['paycode', 'name', 'natAcc', 'compType'],
    fields: [{ k: 'paycode', l: 'Paycode', t: 'text', req: 1, col: 1, lock: 1 }, { k: 'name', l: 'Paycode Name', t: 'text', req: 1, col: 1 }, { k: 'compType', l: 'Component Type', t: 'select', o: ['Earning', 'Deduction'], req: 1, col: 1 }, { k: 'payType', l: 'Pay Code Type', t: 'text', req: 1, col: 1 }, { k: 'payslipName', l: 'Name in Payslip', t: 'text', req: 1 }, { k: 'hindiName', l: 'Name in Hindi', t: 'text', req: 1 }, { k: 'effFrom', l: 'Paycode Effective From', t: 'month', req: 1, col: 1 },
      { k: 'refNo', l: 'Ref. Document Number', t: 'text', req: 1, col: 1 }, { k: 'refDoc', l: 'Ref. Document', t: 'file', req: 1, col: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1 }, { k: 'isActive', l: 'Is Active', t: 'select', o: ['Active', 'Inactive'], req: 1, col: 1, def: 'Active' },
      { sep: 'Paycode behaviour' },
      { k: 'taxable', l: 'Taxable', t: 'select', o: YN, req: 1 }, { k: 'taxProj', l: 'Tax Projection', t: 'select', o: YN, req: 1 }, { k: 'profTax', l: 'Professional Tax', t: 'select', o: YN, req: 1 }, { k: 'applSal', l: 'Applicable Salary Type', t: 'multi', o: () => stOpts(), req: 1 },
      { k: 'natAcc', l: 'Natural Account No.', t: 'select', o: NAT, req: 1, col: 1 }, { k: 'annualIncome', l: 'Annual Income', t: 'select', o: YN, req: 1 }, { k: 'periodicity', l: 'Periodicity', t: 'select', o: ['Monthly', 'Quarterly', 'Half-Yearly', 'Annual', 'Adhoc'], req: 1 }, { k: 'partial', l: 'Partial Recovery', t: 'select', o: YN, req: 1 },
      { k: 'supplemental', l: 'Supplemental Income', t: 'select', o: YN, req: 1 }, { k: 'priority', l: 'Priority', t: 'number', req: 1 }, { k: 'attendance', l: 'Attendance Based', t: 'select', o: YN, req: 1 }, { k: 'carry', l: 'Carry Forward', t: 'select', o: YN, req: 1 },
      { k: 'inStructure', l: 'Part of Salary Structure', t: 'select', o: YN }, { k: 'epf', l: 'Consider for EPF', t: 'select', o: YN }, { k: 'esi', l: 'Consider for ESI', t: 'select', o: YN }, { k: 'showPayslip', l: 'Show in Payslip', t: 'select', o: YN }, { k: 'formula', l: 'Formula', t: 'text', hide: (r) => r.calc !== 'Formula' }, { k: 'roundType', l: 'Round Off Type', t: 'select', o: ['Actual', 'Nearest Rupee', 'Nearest 10'], req: 1 }, { k: 'roundFactor', l: 'Round Off Factor', t: 'select', o: ['Plus', 'Minus'], req: 1 }, { k: 'locDep', l: 'Location Dependent', t: 'select', o: YN, req: 1 }, { k: 'city', l: 'City', t: 'select', o: CITY, dis: (r) => r.locDep !== 'Yes' },
      { k: 'payScale', l: 'Pay Scale Dependent', t: 'select', o: YN, req: 1 }, { k: 'calc', l: 'Calculation', t: 'select', o: ['Fixed', 'Percentage', 'Formula'], req: 1 }, { k: 'derived', l: 'Derived From Paycode', t: 'select', o: pcOpts, dis: (r) => r.calc !== 'Percentage' }, { k: 'derivedName', l: 'Derived From Paycode Name', t: 'calc', v: (r) => pcName(r.derived) }],
    lines: { title: 'Grade / Category / City Class values', req: 0, fields: [{ k: 'grade', l: 'Grade', t: 'select', o: () => ['All', ...GRADES], req: 1 }, { k: 'cat', l: 'Category', t: 'select', o: () => ['All', ...CATS], req: 1 }, { k: 'city', l: 'City Class', t: 'select', o: () => ['All', ...CITY], req: 1 }, { k: 'value', l: 'Percentage / Fixed Value', t: 'text', req: 1 }, { k: 'effFrom', l: 'Effective From', t: 'month', req: 1 }] } },
  salaryStructure: { title: 'Salary Structure', grp: 'Masters', prefix: 'STR', start: 70, desc: 'Pay-slip format (earnings & deductions) for every position, office and city class.', filters: ['offType', 'offName', 'grade', 'desig', 'cat', 'city'],
    fields: [{ k: 'offType', l: 'Office Type', t: 'select', o: () => [...new Set(OFFICES.map((o) => o.t))], req: 1, col: 1, lock: 1, on: (r) => { r.offName = ''; } }, { k: 'offName', l: 'Office Name', t: 'select', o: (r) => OFFICES.filter((o) => !r.offType || o.t === r.offType).map((o) => o.n), req: 1, col: 1, lock: 1 }, { k: 'difficult', l: 'Is Difficult', t: 'select', o: YN, req: 1, col: 1, lock: 1 }, { k: 'grade', l: 'Grade', t: 'select', o: GRADES, req: 1, col: 1, lock: 1 },
      { k: 'desig', l: 'Designation', t: 'select', o: () => [...new Set(S.emps.map((e) => e.desig))], req: 1, col: 1, lock: 1 }, { k: 'cat', l: 'Category', t: 'select', o: CATS, req: 1, col: 1, lock: 1 }, { k: 'city', l: 'City Class', t: 'select', o: CITY, req: 1, col: 1, lock: 1 },
      { k: 'effFrom', l: 'Effective From', t: 'date', req: 1, after: 1 }, { k: 'effTo', l: 'Effective To', t: 'date', req: 1, after: 1 }, { k: 'refNo', l: 'Ref. Document No.', t: 'text', req: 1, col: 1, after: 1 }, { k: 'refDoc', l: 'Reference Doc', t: 'file', req: 1, col: 1, after: 1 }, { k: 'remarks', l: 'Remarks', t: 'textarea', req: 1, full: 1, after: 1 }],
    lines: { title: 'Paycodes in this structure', req: 1, uniq: 'paycode', fields: [{ k: 'paycode', l: 'Paycode', t: 'select', o: pcOpts, req: 1, on: (l) => { const p = approved('paycode').find((x) => x.paycode === l.paycode); if (p) { l.name = p.name; l.compType = p.compType; l.applSal = (p.applSal || []).join(', '); l.periodicity = p.periodicity; l.calc = p.calc; l.value = p.lines[0]?.value || ''; l.derived = p.derived; } } }, { k: 'name', l: 'Paycode Name', t: 'calc' }, { k: 'compType', l: 'Component Type', t: 'calc' }, { k: 'applSal', l: 'Applicable Salary Type', t: 'calc' }, { k: 'periodicity', l: 'Periodicity', t: 'calc' }, { k: 'calc', l: 'Calculation', t: 'calc' }, { k: 'value', l: 'Percentage/Fixed Value', t: 'calc' }, { k: 'derived', l: 'Derived From Paycode', t: 'calc' }] } },
  costCenter: { title: 'Cost Center', grp: 'Masters', prefix: 'CR', start: 73, desc: 'Cost centres for booking salary expense by employee and pay code.', filters: ['code', 'name', 'natAcc'],
    fields: [{ k: 'code', l: 'Cost Center Code', t: 'text', req: 1, col: 1, lock: 1 }, { k: 'name', l: 'Cost Center Name', t: 'text', req: 1, col: 1 }, { k: 'natAcc', l: 'Natural Account No.', t: 'select', o: NAT, req: 1, col: 1 }, { k: 'effFrom', l: 'Effective From', t: 'date', req: 1 }, { k: 'refNo', l: 'Ref. Document Number', t: 'text', req: 1, col: 1 }, { k: 'refDoc', l: 'Ref. Document', t: 'file', req: 1, col: 1 }, { k: 'isActive', l: 'Is Active', t: 'select', o: ['Active', 'Inactive'], req: 1, col: 1, def: 'Active' }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1, col: 1, full: 1 }] },
  finYear: { title: 'Financial Year', grp: 'Income Tax Slab Master', prefix: 'FY', start: 0, desc: 'Financial years and standard deduction used by income-tax calculation.', filters: ['fy'],
    fields: [{ k: 'fy', l: 'Financial Year', t: 'text', req: 1, col: 1, lock: 1, ph: '2027-28', on: (r) => { const m = String(r.fy || '').match(/^(\d{4})/); if (m) { r.start = `${m[1]}-04-01`; r.end = `${Number(m[1]) + 1}-03-31`; } } }, { k: 'yearCode', l: 'Year Code', t: 'text', req: 1, col: 1 }, { k: 'start', l: 'Start Date', t: 'date', ro: 1, col: 1 }, { k: 'end', l: 'End Date', t: 'date', ro: 1, col: 1 }, { k: 'stdDed', l: 'Standard Deduction Amount', t: 'number', req: 1, col: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1, col: 1 }],
    validate: (r) => (/^\d{4}-\d{2}$/.test(r.fy) ? '' : 'Financial Year must look like 2027-28') },
  itSlab: { title: 'Income Tax Slab', grp: 'Income Tax Slab Master', prefix: 'ISR', start: 40, desc: 'Tax slabs by regime, category and age band; used for monthly TDS.', filters: ['fy', 'taxCat', 'regime'],
    fields: [{ k: 'fy', l: 'Financial Year', t: 'select', o: fyOpts, req: 1, col: 1, lock: 1, on: (r) => { const f = approved('finYear').find((x) => x.fy === r.fy); if (f) r.effFrom = f.start; } }, { k: 'taxCat', l: 'Tax Category', t: 'select', o: TAXCAT, req: 1, col: 1, lock: 1 }, { k: 'regime', l: 'Regime Type', t: 'select', o: REG, req: 1, col: 1, lock: 1 }, { k: 'fromAge', l: 'From Age', t: 'number', req: 1, col: 1 }, { k: 'toAge', l: 'To Age', t: 'number', req: 1, col: 1 }, { k: 'fromAmt', l: 'From Amount', t: 'number', req: 1, col: 1 }, { k: 'toAmt', l: 'To Amount', t: 'number', req: 1, col: 1 }, { k: 'rebate', l: 'Rebate Amount', t: 'number', req: 1, col: 1 }, { k: 'taxPct', l: 'Tax Percentage', t: 'number', req: 1, col: 1 }, { k: 'surcharge', l: 'Sur Charge Percentage', t: 'number', req: 1, col: 1 }, { k: 'cess', l: 'Health & Education Cess Percentage', t: 'number', req: 1, col: 1 }, { k: 'effFrom', l: 'Effective From', t: 'date', ro: 1, col: 1 }, { k: 'refNo', l: 'Ref. Document Number', t: 'text', req: 1 }, { k: 'refDoc', l: 'Ref. Document', t: 'file', req: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1, col: 1 }, { k: 'isActive', l: 'Is Active', t: 'select', o: ['Active', 'Inactive'], req: 1, col: 1, def: 'Active' }],
    validate: (r) => (Number(r.toAmt) < Number(r.fromAmt) ? 'To Amount must be greater than From Amount' : Number(r.toAge) < Number(r.fromAge) ? 'To Age must be greater than From Age' : '') },
  profTax: { title: 'Professional Tax', grp: 'Income Tax Slab Master', prefix: 'PTX', start: 10, desc: 'State-wise professional tax on monthly gross earnings.', filters: ['state'],
    fields: [{ k: 'state', l: 'State', t: 'select', o: STATES, req: 1, col: 1 }, { k: 'from', l: 'Monthly Gross Earning From', t: 'number', req: 1, col: 1 }, { k: 'to', l: 'Monthly Gross Earning To', t: 'number', req: 1, col: 1 }, { k: 'amount', l: 'Tax Amount', t: 'number', req: 1, col: 1 }, { k: 'periodicity', l: 'Periodicity', t: 'select', o: ['Monthly', 'Half-Yearly', 'Annual'], req: 1, col: 1 }, { k: 'effFrom', l: 'Effective From', t: 'date', req: 1, col: 1 }, ...TAIL] },
  itSection: { title: 'Income Tax Section Master', grp: 'Income Tax Return Master', prefix: 'IRS', start: 18, desc: 'Section-wise limits (80C, 80D, Section 10, Section 24…) for the tax calculator.', filters: ['fy', 'section'],
    fields: [{ k: 'fy', l: 'Financial Year', t: 'select', o: fyOpts, req: 1, col: 1 }, { k: 'section', l: 'Section', t: 'text', req: 1, col: 1 }, { k: 'limit', l: 'Section Limit', t: 'number', req: 1, col: 1 }, ...TAIL] },
  chapVIA: { title: 'Deduction Chapter VI A', grp: 'Income Tax Return Master', prefix: 'IRD', start: 36, desc: 'Declarable items under Chapter VI A with item limits and exemption %.', filters: ['fy', 'taxCat', 'regime', 'section'],
    fields: [{ k: 'fy', l: 'Financial Year', t: 'select', o: fyOpts, req: 1, col: 1, lock: 1, on: setSecLimit }, { k: 'taxCat', l: 'Tax Category', t: 'select', o: TAXCAT, req: 1, col: 1, lock: 1 }, { k: 'regime', l: 'Regime Type', t: 'select', o: REG, req: 1, col: 1, lock: 1 }, { k: 'section', l: 'Section', t: 'select', o: (r) => approved('itSection').filter((s) => s.fy === r.fy && /^80/.test(s.section)).map((s) => s.section), req: 1, col: 1, lock: 1, on: setSecLimit }, { k: 'secLimit', l: 'Section Limit', t: 'number', ro: 1, col: 1 }, { k: 'fromAge', l: 'From Age', t: 'number', req: 1, col: 1 }, { k: 'toAge', l: 'To Age', t: 'number', req: 1, col: 1 }, { k: 'itemCode', l: 'Item Code', t: 'text', req: 1, col: 1 }, { k: 'itemDesc', l: 'Item Description', t: 'text', req: 1, col: 1 }, { k: 'itemLimit', l: 'Item Limit', t: 'number', req: 1, col: 1 }, { k: 'exemptPct', l: 'Exempt Percentage', t: 'number', req: 1, col: 1 }, ...TAIL] },
  sec10: { title: 'Exemption Section 10', grp: 'Income Tax Return Master', prefix: 'IRE', start: 18, desc: 'Allowances exempt under Section 10 (HRA, LTC, leave encashment…).', filters: ['fy', 'taxCat', 'regime'],
    fields: [{ k: 'fy', l: 'Financial Year', t: 'select', o: fyOpts, req: 1, col: 1, lock: 1, on: setSecLimit }, { k: 'taxCat', l: 'Tax Category', t: 'select', o: TAXCAT, req: 1, col: 1, lock: 1 }, { k: 'regime', l: 'Regime Type', t: 'select', o: REG, req: 1, col: 1, lock: 1 }, { k: 'section', l: 'Section', t: 'select', o: ['Section 10'], req: 1, col: 1, lock: 1, on: setSecLimit }, { k: 'itemCode', l: 'Item Code', t: 'text', req: 1, col: 1 }, { k: 'itemDesc', l: 'Item Description', t: 'text', req: 1, col: 1 }, { k: 'exemptPct', l: 'Exempt Percentage', t: 'number', req: 1, col: 1 }, { k: 'secLimit', l: 'Section Limit', t: 'number', ro: 1, col: 1 }, ...TAIL] },
  sec24: { title: 'Other Income - Section 24', grp: 'Income Tax Return Master', prefix: 'IRO', start: 10, desc: 'House-property items under Section 24 (interest on housing loan etc.).', filters: ['fy', 'regime'],
    fields: [{ k: 'fy', l: 'Financial Year', t: 'select', o: fyOpts, req: 1, col: 1, lock: 1, on: setSecLimit }, { k: 'taxCat', l: 'Tax Category', t: 'select', o: TAXCAT, req: 1, col: 1, lock: 1 }, { k: 'regime', l: 'Regime Type', t: 'select', o: REG, req: 1, col: 1, lock: 1 }, { k: 'section', l: 'Section', t: 'select', o: ['Section 24'], req: 1, col: 1, lock: 1, on: setSecLimit }, { k: 'itemCode', l: 'Item Code', t: 'text', req: 1, col: 1 }, { k: 'itemDesc', l: 'Item Description', t: 'text', req: 1, col: 1 }, { k: 'itemLimit', l: 'Item Limit', t: 'number', req: 1, col: 1 }, { k: 'secLimit', l: 'Section Limit', t: 'number', ro: 1, col: 1 }, ...TAIL] },
  itHRA: { title: 'Incometax HRA', grp: 'Income Tax Return Master', prefix: 'IRH', start: 18, desc: 'HRA exemption percentage by regime and city type.', filters: ['fy', 'regime', 'cityType'],
    fields: [{ k: 'fy', l: 'Financial Year', t: 'select', o: fyOpts, req: 1, col: 1, lock: 1 }, { k: 'regime', l: 'Regime Type', t: 'select', o: REG, req: 1, col: 1, lock: 1 }, { k: 'cityType', l: 'City Type', t: 'select', o: ['Metro', 'Non Metro'], req: 1, col: 1, lock: 1 }, { k: 'hraPct', l: 'HRA Percentage', t: 'number', req: 1, col: 1 }, ...TAIL] },
  advMaster: { title: 'Advance Master', grp: 'Payroll Advance', prefix: 'ADR', start: 184, desc: 'Advance types (Computer, Vehicle, Festival…) with interest and limits.', filters: ['code', 'name'],
    fields: [{ k: 'code', l: 'Advance Type Code', t: 'text', req: 1, col: 1, lock: 1 }, { k: 'name', l: 'Advance Name', t: 'text', req: 1, col: 1 }, { k: 'interest', l: 'Interest Applicable', t: 'select', o: YN, req: 1, col: 1, on: (r) => { if (r.interest === 'No') r.rate = '0'; } }, { k: 'rate', l: 'Interest Rate Percentage', t: 'number', req: 1, col: 1, dis: (r) => r.interest === 'No' }, { k: 'maxAmt', l: 'Maximum Amount (INR)', t: 'number', req: 1, col: 1 }, { k: 'maxInst', l: 'Maximum Installments', t: 'number', req: 1 }, { k: 'from', l: 'Applicable From', t: 'date', req: 1, col: 1 }, { k: 'to', l: 'Applicable To', t: 'date', req: 1, col: 1 }, ...TAIL] },
  adhoc: { title: 'Adhoc Transaction', grp: 'Transactions', prefix: 'ATR', start: 166, desc: 'One-off earnings or deductions (overtime, recoveries…) for selected employees and months.', filters: [],
    cols: [['Request Date', (r) => fD(r.reqDate)], ['Employees', (r) => r.lines.length], ['Employee Number', (r) => r.lines.map((l) => l.empNo).join(', ')], ['Paycode', (r) => [...new Set(r.lines.map((l) => `${l.paycode} · ${l.pcName}`))].join(', ')], ['Total Value', (r) => rs(r.lines.reduce((a, l) => a + Number(l.value), 0))], ['Ref. Document No.', (r) => r.refNo]],
    unitwise: 1, onNew: (r) => { r.unit = curUnit(); }, validate: (r) => ((r.lines || []).some((l) => emp(l.empNo)?.offName !== r.unit) ? `All employees must belong to the selected unit ${r.unit}` : ''),
    fields: [{ k: 'unit', l: 'Unit', t: 'select', o: () => UNITS().filter((u) => !curUnit() || u === curUnit()), req: 1 }, { k: 'refNo', l: 'Ref. Document No.', t: 'text', req: 1 }, { k: 'refDoc', l: 'Ref. Document', t: 'file', req: 1 }, { k: 'bulk', l: 'Bulk Upload (CSV)', t: 'bulk' }],
    lines: { title: 'Adhoc transaction lines', req: 1, fields: [{ k: 'empNo', l: 'Employee Number', t: 'select', o: (l, rec) => S.emps.filter((e) => !rec || !rec.unit || e.offName === rec.unit).map((e) => ({ v: e.empNo, l: `${e.empNo} · ${e.name}` })), req: 1, on: (l) => { const e = emp(l.empNo); l.empName = e?.name || ''; l.salaryType = S.empSal[l.empNo]?.salaryType || 'Unmapped'; } }, { k: 'empName', l: 'Employee Name', t: 'calc' }, { k: 'salaryType', l: 'Salary Type', t: 'calc' }, { k: 'paycode', l: 'Paycode', t: 'select', o: pcOpts, req: 1, on: (l) => { const p = approved('paycode').find((x) => x.paycode === l.paycode); l.pcName = p?.name || ''; l.compType = p?.compType || ''; } }, { k: 'pcName', l: 'Paycode Name', t: 'calc' }, { k: 'compType', l: 'Component Type', t: 'calc' }, { k: 'from', l: 'From Month/Year', t: 'month', req: 1 }, { k: 'to', l: 'To Month/Year', t: 'month', req: 1 }, { k: 'value', l: 'Value', t: 'number', req: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1 }], validate: (l) => (l.to < l.from ? 'To Month must be on or after From Month' : '') } },
  arrears: { title: 'Salary Arrears', grp: 'Transactions', prefix: 'SA', start: 60, desc: 'Arrears for a past period, paid in a chosen month against selected paycodes.', filters: ['payrollTypeCode', 'salaryType'],
    cols: [['Arrear Description', (r) => r.desc], ['Payroll Type Code', (r) => r.payrollTypeCode], ['Salary Type', (r) => r.salaryType], ['Arrear Period From', (r) => fM(r.periodFrom)], ['Arrear Period To', (r) => fM(r.periodTo)], ['Payable Month/Year', (r) => fM(r.payable)], ['Arrear Amount', (r) => rs(arrearRows(r).reduce((a, x) => a + x.amt, 0))]],
    unitwise: 1, onNew: (r) => { r.unit = curUnit() || 'All Units'; },
    fields: [{ k: 'unit', l: 'Unit', t: 'select', o: () => (curUnit() ? [curUnit()] : ['All Units', ...UNITS()]), req: 1 }, { k: 'payrollTypeCode', l: 'Payroll Type Code', t: 'select', o: ptOpts, req: 1 }, { k: 'salaryType', l: 'Salary Type', t: 'select', o: (r) => stOpts(r), req: 1 }, { k: 'periodFrom', l: 'Arrear Period From', t: 'month', req: 1 }, { k: 'periodTo', l: 'Arrear Period To', t: 'month', req: 1 }, { k: 'payable', l: 'Payable Month/Year', t: 'month', req: 1 }, { k: 'desc', l: 'Arrear Description', t: 'textarea', full: 1 }, { k: 'refNo', l: 'Ref. Document No.', t: 'text', req: 1, after: 1 }, { k: 'refDoc', l: 'Reference Doc', t: 'file', req: 1, after: 1 }],
    validate: (r) => (r.periodTo < r.periodFrom ? 'Arrear Period To must be on or after Period From' : r.payable < r.periodTo ? 'Payable month should be after the arrear period' : ''),
    lines: { title: 'Arrear paycodes', req: 1, fields: [{ k: 'arrearOn', l: 'Arrear On Paycode', t: 'select', o: pcOpts, req: 1, on: (l) => { l.arrearName = pcName(l.arrearOn); } }, { k: 'arrearName', l: 'Paycode Name', t: 'calc' }, { k: 'payBy', l: 'Pay By Paycode', t: 'select', o: pcOpts, req: 1, on: (l) => { l.payByName = pcName(l.payBy); } }, { k: 'payByName', l: 'Pay By Paycode Name', t: 'calc' }] },
    extra: 'arrearRows' },
  advReq: { title: 'Advance Request', grp: 'Transactions', prefix: 'EAD', start: 250, ess: 1, draft: 1, unitwise: 1, desc: 'Employees apply for Computer, Vehicle or Festival advance; recovered in installments through payroll.', filters: ['advName'],
    cols: [['CPF Number', (r) => r.cpf], ['Employee Number', (r) => r.empNo], ['Employee Name', (r) => r.empName], ['Section', (r) => r.section], ['Designation', (r) => r.desig], ['Advance Name', (r) => r.advName], ['Amount', (r) => rs(r.amount)], ['Installments', (r) => r.inst], ['Payment', (r) => (r.closed ? 'Foreclosed' : S.advPaid[r.id] ? `Paid ${fM(S.advPaid[r.id])}` : '—'), { kind: 'badgeIf' }]],
    fields: [{ k: '_emp', l: '', t: 'empcard' }, { k: 'advName', l: 'Advance Name', t: 'select', o: () => approved('advMaster').map((a) => a.name), req: 1 }, { sep: '' }, { k: 'amount', l: 'Advance Amount (in INR)', t: 'number', req: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1 }, { k: 'refDoc', l: 'Ref. Document', t: 'file', req: 1 }, { k: 'inst', l: 'Number of installments in which advance along with interest is to be refunded', t: 'select', o: (r) => { const m = Number(approved('advMaster').find((a) => a.name === r.advName)?.maxInst || 12); return Array.from({ length: m }, (_, i) => String(i + 1)); }, req: 1, half: 1 },
      { k: 'actualCost', l: 'Actual Cost Of Computer (in INR)', t: 'number', req: 1, hide: (r) => r.advName !== 'Computer' }, { k: 'training', l: 'Whether acquired basic training in computer application for at least 2 weeks', t: 'radio', o: YN, req: 1, full: 1, hide: (r) => r.advName !== 'Computer' }, { k: 'permission', l: 'If purchasing other than from a regular agent or reputed dealer, whether prior permission of the competent authority under the Staff Regulations has been taken', t: 'radio', o: YN, req: 1, full: 1, hide: (r) => r.advName !== 'Computer' }, { k: 'certify', l: 'Certified that the information furnished above is true and correct and the advance shall be used for the stated purpose within a month from the date of drawal.', t: 'check', req: 1, full: 1 }],
    validate: (r) => { const m = approved('advMaster').find((a) => a.name === r.advName); return m && Number(r.amount) > Number(m.maxAmt) ? `Amount exceeds the maximum of ${rs(m.maxAmt)} allowed for ${m.name} advance` : ''; },
    onNew: (r) => { const u = U(); const e = emp(u.empNo) || emp('300310'); Object.assign(r, { unit: e.offName, empNo: e.empNo, empName: e.name, section: e.section, desig: e.desig, cpf: e.cpf }); } },
  foreclose: { title: 'Advance Foreclosure', grp: 'Transactions', prefix: 'AFC', start: 10, ess: 1, unitwise: 1, desc: 'Close an approved advance early by paying the outstanding balance.', filters: ['advName'],
    cols: [['Advance Id', (r) => r.advId], ['CPF Number', (r) => r.cpf], ['Employee Number', (r) => r.empNo], ['Employee Name', (r) => r.empName], ['Section', (r) => r.section], ['Designation', (r) => r.desig], ['Advance Name', (r) => r.advName], ['Outstanding', (r) => rs(r.outstanding)]],
    fields: [{ k: 'advName', l: 'Advance Name', t: 'select', o: () => approved('advMaster').map((a) => a.name), req: 1, on: (r) => { r.advId = ''; } }, { k: 'advId', l: 'Advance Id', t: 'select', o: (r) => approved('advReq').filter((a) => a.advName === r.advName && S.advPaid[a.id] && !a.closed && inUnit(emp(a.empNo)) && (U().role !== 'Employee' || a.empNo === U().empNo)).map((a) => ({ v: a.id, l: `${a.id} · ${a.empName}` })), req: 1, on: (r) => { const a = approved('advReq').find((x) => x.id === r.advId); if (a) Object.assign(r, { unit: emp(a.empNo).offName, empNo: a.empNo, empName: a.empName, section: a.section, desig: a.desig, cpf: a.cpf, outstanding: outstandingOf(a) }); } }, { k: 'outstanding', l: 'Outstanding Amount', t: 'calc', v: (r) => (r.outstanding !== undefined && r.outstanding !== '' ? rs(r.outstanding) : '') }, { k: 'empName', l: 'Employee', t: 'calc' }, { k: 'mode', l: 'Payment Mode', t: 'select', o: ['Salary Deduction (lump sum)', 'Cheque / Demand Draft', 'NEFT to iPayroll System account'], req: 1 }, { k: 'refDoc', l: 'Payment Proof', t: 'file', req: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1, half: 1 }],
    onApprove: (r) => { const a = (S.data.advReq || []).find((x) => x.id === r.advId); if (a) a.closed = true; } },
};
export const ORDER = ['payrollType', 'salaryType', 'paycode', 'salaryStructure', 'costCenter', 'finYear', 'itSlab', 'profTax', 'itSection', 'chapVIA', 'sec10', 'sec24', 'itHRA', 'advMaster', 'adhoc', 'arrears', 'advReq', 'foreclose'];
export const statusOrder = ['Draft', 'Pending Review', 'Pending Approval', 'Reverted', 'Rejected', 'Approved'];

/* ---------- option lists and display ---------- */
export const optList = (f, r, rec) => (typeof f.o === 'function' ? f.o(r, rec) : f.o || []);
export function dispVal(f, v, r) {
  if (f.t === 'multi') return (v || []).join(', ');
  if (f.t === 'date') return fD(v);
  if (f.t === 'month') return fM(v);
  if (f.t === 'check') return v ? 'Yes' : 'No';
  if (f.t === 'calc') return f.v ? f.v(r) : (v ?? '');
  if (f.t === 'select') { const o = optList(f, r).find((x) => typeof x === 'object' && x.v === v); return o ? o.l : (v ?? ''); }
  return v ?? '';
}
// First problem with a form, or '' when it is complete.
export function validateFields(fields, obj) {
  for (const f of fields) {
    if (!f.req || f.ro || f.t === 'calc' || (f.hide && f.hide(obj)) || (f.dis && f.dis(obj))) continue;
    const v = obj[f.k];
    if (v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length)) return `${f.l.replace(/\s*\(.*$/, '')} is required`;
  }
  return '';
}

/* ---------- who sees what ---------- */
export function canEdit(c, r) {
  const u = U(); if (!['Approved', 'Reverted', 'Rejected', 'Draft'].includes(r.status)) return false;
  if (c.ess) return (u.role === 'Employee' && r.empNo === u.empNo) || u.role === 'Initiator';
  return u.role === 'Initiator';
}
export const recUnits = (r) => (r.unit ? [r.unit] : r.empNo ? [emp(r.empNo)?.offName] : r.lines && r.lines[0]?.empNo ? [...new Set(r.lines.map((l) => emp(l.empNo)?.offName))] : []);
export const recInUnit = (r) => { const c = curUnit(); if (!c) return true; const u = recUnits(r); return !u.length || u.includes(c) || u.includes('All Units'); };
export function inbox(key, mode) {
  const L = (S.data[key] || []).filter(recInUnit); const u = U();
  return L.filter((r) => (mode === 'rev' ? r.status === 'Pending Review' : mode === 'app' ? r.status === 'Pending Approval' : (u.role === 'Employee' && CFG[key].ess ? r.empNo === u.empNo : true)));
}
// Items waiting for a role: [key, record, mode] where mode is init / rev / app.
export function pendingFor(role, empNo) {
  const out = [];
  ORDER.forEach((k) => {
    const c = CFG[k];
    (S.data[k] || []).forEach((r) => {
      if (role === 'Reviewer' && r.status === 'Pending Review') out.push([k, r, 'rev']);
      else if (role === 'Approver' && r.status === 'Pending Approval') out.push([k, r, 'app']);
      else if (role === 'Initiator' && !c.ess && ['Reverted', 'Rejected', 'Draft'].includes(r.status)) out.push([k, r, 'init']);
      else if (role === 'Employee' && c.ess && r.empNo === empNo && r.status !== 'Approved') out.push([k, r, 'init']);
    });
  });
  return out;
}
export const tasksFor = () => { const u = U(); return pendingFor(u.role, u.empNo); };

/* ---------- actions (run inside mutate) ---------- */
// Creates a record with history; used by the seed.
export function mkRec(key, f, status, at) {
  const c = CFG[key]; S.seq[key] = (S.seq[key] || 0) + 1;
  const rec = { id: c.prefix + (c.start + S.seq[key]), reqDate: (at || '2026-10-05').slice(0, 10), version: 1, status: 'Pending Review', history: [], docs: [], ...f };
  const t = at || '2026-10-05 10:12:00';
  const ie = f.empNo && c.ess ? S.emps.find((e) => e.empNo === f.empNo) : null;
  rec.history.push(hEntry(rec, 'Initiated', ie ? { name: ie.name, desig: ie.desig, div: ie.div, role: 'Employee' } : USERS.init, 'Request Initiated', t));
  if (['Pending Approval', 'Approved', 'Rejected'].includes(status)) { rec.status = 'Pending Approval'; rec.history.push(hEntry(rec, 'Reviewed', USERS.rev, 'Verified as per circular', `${t.slice(0, 11)}14:40:10`)); }
  if (status === 'Approved') { rec.status = 'Approved'; rec.history.push(hEntry(rec, 'Approved', USERS.app, 'Approved', `${t.slice(0, 11)}17:05:44`)); }
  if (status === 'Rejected') { rec.status = 'Rejected'; rec.history.push(hEntry(rec, 'Rejected', USERS.app, 'Not as per policy', `${t.slice(0, 11)}17:05:44`)); }
  if (status === 'Reverted') { rec.status = 'Reverted'; rec.history.push(hEntry(rec, 'Reverted', USERS.rev, 'Please attach the revised circular', `${t.slice(0, 11)}15:20:00`)); }
  if (status === 'Draft') { rec.status = 'Draft'; rec.history = []; }
  S.data[key] = S.data[key] || []; S.data[key].unshift(rec); return rec;
}
// Submit (or save as draft) a new or edited request. Returns the record id.
// An edit of an approved record keeps the approved copy live (rec.live) until the change is approved.
export function submitRecord(key, form, editing, mode) {
  const c = CFG[key]; const u = U(); const rec = clone(form);
  if (!editing) { S.seq[key] = (S.seq[key] || 0) + 1; rec.id = c.prefix + (c.start + S.seq[key]); rec.reqDate = today(); rec.version = 1; rec.history = []; rec.docs = []; S.data[key] = S.data[key] || []; S.data[key].unshift(rec); }
  else {
    const i = S.data[key].findIndex((r) => r.id === rec.id); const old = S.data[key][i];
    if (old.status === 'Approved') rec.live = snapOf(old);
    const wasDraft = rec.status === 'Draft'; if (!wasDraft || rec.history.length) rec.version = (rec.version || 1) + (rec.status === 'Approved' ? 1 : 0);
    S.data[key][i] = rec;
  }
  if (mode === 'draft') { rec.status = 'Draft'; return rec.id; }
  rec.status = 'Pending Review';
  rec.history.push(hEntry(rec, editing ? 'Updated & Resubmitted' : 'Initiated', u, editing ? 'Request updated' : 'Request Initiated'));
  addNote(`${c.title} ${rec.id} submitted by ${u.name} – pending review.`);
  return rec.id;
}
const NEXT = { Reviewed: 'Pending Approval', Reverted: 'Reverted', Approved: 'Approved', Rejected: 'Rejected' };
// Reviewer: Reviewed / Reverted. Approver: Approved / Rejected.
export function actRecord(key, id, action, remarks, docs = []) {
  const c = CFG[key]; const r = (S.data[key] || []).find((x) => x.id === id); const u = U();
  r.docs = (r.docs || []).concat(docs); r.status = NEXT[action]; r.history.push(hEntry(r, action, u, remarks));
  if (r.status === 'Approved') { delete r.live; if (c.onApprove) c.onApprove(r); }
  addNote(`${c.title} ${r.id} ${action.toLowerCase()} by ${u.name}.`);
}
