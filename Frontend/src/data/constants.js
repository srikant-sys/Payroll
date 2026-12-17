// Fixed reference data of the iPayroll System: offices, grades, personas, statutory constants.
// This module has no imports so every other module (seed, engine, workflow, cycle, reports) can use it.

export const OFFICES = [
  { t: 'HQ', n: 'HQ New Delhi', code: 'HQND', city: 'X', state: 'Delhi' },
  { t: 'ZO', n: 'ZO North, Noida', code: 'ZONO', city: 'Y', state: 'Uttar Pradesh' },
  { t: 'RO', n: 'RO Lucknow', code: 'ROLK', city: 'Y', state: 'Uttar Pradesh' },
  { t: 'RO', n: 'RO Patna', code: 'ROPT', city: 'Z', state: 'Bihar' },
  { t: 'RO', n: 'RO Pune', code: 'ROPU', city: 'Y', state: 'Maharashtra' },
];
export const UNITS = () => OFFICES.map((o) => o.n);
export const GRADES = ['E-1', 'E-2', 'E-3', 'S-1', 'S-5', 'S-7', 'S-8', 'C-1', 'L-1'];
export const CATS = ['CAT-I', 'CAT-II', 'CAT-III', 'CAT-IV'];
export const CITY = ['X', 'Y', 'Z'];
export const STATES = ['Delhi', 'Uttar Pradesh', 'Bihar', 'Maharashtra', 'Karnataka', 'West Bengal', 'Tamil Nadu'];
export const NAT = ['1601', '1666', '1697', '2719', '2721', '6051', '6120'];
export const YN = ['Yes', 'No'];
export const TAXCAT = ['All', 'Male', 'Female', 'Senior Citizen', 'Super Senior Citizen'];
export const REG = ['Old Regime', 'New Regime'];

// Demo personas. The key is the session role; `role` drives the maker–checker workflow.
export const USERS = {
  init: { id: 'init', user: 'r.verma', name: 'Rohit Verma', empNo: '300112', desig: 'Assistant Grade III (Personnel)', div: 'Personnel', role: 'Initiator', label: 'HRMS Admin · Initiator' },
  rev: { id: 'rev', user: 'm.nair', name: 'Meera Nair', empNo: '300245', desig: 'Assistant General Manager (Personnel)', div: 'Personnel', role: 'Reviewer', label: 'Manager · Reviewer' },
  app: { id: 'app', user: 'v.sethi', name: 'Vikram Sethi', empNo: '300018', desig: 'General Manager (Personnel)', div: 'Personnel', role: 'Approver', label: 'Competent Authority · Approver' },
  uhr: { id: 'uhr', user: 'd.rawat', name: 'Deepak Rawat', empNo: '300458', desig: 'Assistant Grade I (Unit HR)', div: 'Personnel', role: 'Initiator', label: 'Unit HR · RO Lucknow', units: ['RO Lucknow'] },
  ess: { id: 'ess', user: '300310', name: 'Kavya Iyer', empNo: '300310', desig: 'Assistant Grade II (Accounts)', div: 'Accounts', role: 'Employee', label: 'Employee · Self Service' },
};

// Organisation details printed on statutory forms.
export const ORG = { name: 'iPayroll Demo Organisation Ltd.', pan: 'AAACI4567K', addr: 'Corporate Office, New Delhi 110001', cit: 'CIT (TDS), New Delhi' };
export const TAN = { 'HQ New Delhi': 'DELI09876F', 'ZO North, Noida': 'MRTI04512C', 'RO Lucknow': 'LKNI02233A', 'RO Patna': 'PTNI01178D', 'RO Pune': 'PNEI05561B' };
// Labour welfare fund: employee / employer share and the deduction months.
export const LWF = { Maharashtra: { ee: 25, er: 75, m: ['06', '12'] }, Karnataka: { ee: 50, er: 100, m: ['12'] }, Delhi: { ee: 0.75, er: 2.25, m: ['06', '12'] }, 'West Bengal': { ee: 3, er: 15, m: ['06', '12'] }, 'Tamil Nadu': { ee: 20, er: 40, m: ['12'] } };
export const HOLI = ['01-26', '08-15', '10-02', '12-25'];
export const LTYPES = { EL: 'Earned Leave', HPL: 'Half Pay Leave', CHCL: 'Casual Leave', PL: 'Paternity Leave', ML: 'Medical Leave' };
