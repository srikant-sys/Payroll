// Business rule parameters: every number a rule depends on, in one master (Masters → Payroll and PF parameters → Parameters).
// Each row has a fixed key that the code reads, a group, a label, a value and an effective date. Values change through
// the normal review and approval, and the latest row already in effect is used. The value here is the wireframe's rule,
// used as the starting value and as the fallback if a row is missing.
import { num, TODAY } from './format.js';

// [key, group, name, value]
export const PARAM_DEFS = [
  ['nightShift', 'Payroll', 'Night shift 00:00–08:00 (₹)', 120],
  ['npaPct', 'Payroll', 'NPA %', 20],
  ['npaCeiling', 'Payroll', 'NPA ceiling (₹)', 237500],
  ['pliCeiling', 'Payroll', 'PLI ceiling (₹)', 16800],
  ['benevolentFund', 'Payroll', 'Benevolent fund (₹/month)', 30],
  ['hrrPct', 'Payroll', 'HRR salary %', 10],
  ['mhsCatI', 'Payroll', 'MHS deduction, Category I (₹)', 1000],
  ['superAge', 'Payroll', 'Superannuation age (years)', 60],
  ['authVariancePct', 'Payroll', 'Verify and authorise: flag net pay change above ± %', 20],
  ['perqCompanyAccPct', 'Income tax', 'Company accommodation perquisite, % of basic', 10],
  ['itHraRentPct', 'Income tax', 'HRA exemption: rent paid above % of basic', 10],
  ['itHraMetroPct', 'Income tax', 'HRA exemption cap, metro city, % of basic', 50],
  ['itHraNonMetroPct', 'Income tax', 'HRA exemption cap, other city, % of basic', 40],
  ['itLandlordPanRent', 'Income tax', 'Landlord PAN required above annual rent (₹)', 100000],
  ['pfWageCeiling', 'CPF', 'EPF wage ceiling (₹ a month)', 15000],
  ['epsExitAge', 'CPF', 'EPS stops at age (years)', 58],
  ['cpfPartFinalHeadPct', 'CPF', 'Part-final: maximum % of each head', 90],
  ['cpfPartFinalMax', 'CPF', 'Part-final: maximum number in service', 6],
  ['cpfInterveningDay', 'CPF', 'Intervening interest: paid if sanctioned after this day of the next month', 20],
  ['pensionCommutationPct', 'Pension', 'Maximum commutation %', 33.33],
  ['pensionUploadMax', 'Pension', 'Employer share upload: maximum gross (₹)', 1000000],
  ['dpsLeaveMax', 'Labour', 'DPS leave: maximum days per calendar year', 15],
  ['noWorkBefore', 'Labour', '“Present but no work”: allowed before hour (17.5 = 17:30)', 10],
  ['noWorkAfter', 'Labour', '“Present but no work”: allowed from hour (17.5 = 17:30)', 17.5],
  ['loginMaxFails', 'Security', 'Sign-in: failed attempts before lockout', 5],
  ['loginLockMinutes', 'Security', 'Sign-in: lockout minutes', 15],
  ['idleMinutes', 'Security', 'Sign out after minutes of inactivity', 60],
];
export const PARAM_GROUPS = [...new Set(PARAM_DEFS.map((p) => p[1]))];
const PARAM_FROM = { nightShift: '2024-01-01', npaPct: '2024-01-01', npaCeiling: '2024-01-01', pliCeiling: '2024-01-01', benevolentFund: '2012-12-01', hrrPct: '2024-01-01', mhsCatI: '2024-01-01', superAge: '2008-04-01' };

export const seedParams = () => PARAM_DEFS.map(([key, group, name, value], i) => ({ id: `p${i}`, key, group, name, value, from: PARAM_FROM[key] || '2024-01-01' }));

// The value of a rule parameter on a date: the latest row for the key already in effect, else the starting value.
export function rule(db, key, onDate = TODAY) {
  const rows = (db?.params || []).filter((p) => p.key === key && (!p.from || p.from <= onDate));
  const row = rows.sort((a, b) => (String(a.from) < String(b.from) ? 1 : -1))[0];
  if (row && row.value !== '' && row.value != null) return num(row.value);
  return num(PARAM_DEFS.find((p) => p[0] === key)?.[3]);
}

// Hour as a decimal (17.5) to HH:MM ("17:30").
export const hourText = (h) => `${String(Math.floor(num(h))).padStart(2, '0')}:${String(Math.round((num(h) % 1) * 60)).padStart(2, '0')}`;
