// Payroll masters: each master is a maker → reviewer → approver workflow screen (fields in shared/store/workflow.js CFG).
// Pay code has its own form (earning / deduction segment, behaviour switches, default values by grade).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { Btn, Btns, Group, Icon } from '../../../shared/components/ui/ui.jsx';
import WorkflowScreen from '../../../shared/components/ui/Workflow.jsx';
import { Alert, FormErr, LinesTable, Req, WfFields } from '../../../shared/components/ui/WfForm.jsx';
import { submitRecord, validateFields } from '../../../shared/store/workflow.js';
import { S } from '../../../shared/store/state.js';
import { pcOpts, stOpts } from '../../../shared/utils/engine.js';
import { clone, curYM } from '../../../shared/utils/format.js';
import { CATS, CITY, GRADES, NAT, YN } from '../../../data/constants.js';

export const PayrollTypes = () => <WorkflowScreen k="payrollType" />;
export const SalaryTypes = () => <WorkflowScreen k="salaryType" />;
export const PayCodes = () => <WorkflowScreen k="paycode" Form={PayCodeForm} />;
export const Structures = () => <WorkflowScreen k="salaryStructure" />;
export const CostCentres = () => <WorkflowScreen k="costCenter" />;
export const AdvanceMaster = () => <WorkflowScreen k="advMaster" />;

/* ---------- pay code form ---------- */
const PC_TYPES = {
  Earning: {
    Basic: 'Core pay. Paid every month and drives DA, HRA and CPF calculations.',
    'Dearness / Cost of living': 'Paid every month as a percentage of Basic; revised by circular.',
    Allowance: "Fixed or percentage allowance paid with every month's salary.",
    Reimbursement: 'Paid against bills or claims; usually tax-free up to the allowed limit.',
    'Overtime / Incentive': 'Variable amount entered each month through Adhoc Transaction.',
    'Bonus / Ex-gratia': 'Paid once or annually through Adhoc Transaction.',
    Arrears: 'Back-dated difference paid through Salary Arrears.',
  },
  Deduction: {
    Statutory: 'Mandatory deductions such as CPF, ESI and Professional Tax.',
    'Income Tax': 'TDS worked out from the IT slab master and approved declarations.',
    'Loan / Advance recovery': 'EMI recovered automatically from approved advances.',
    Voluntary: 'Employee-opted deductions such as insurance or society dues.',
    Recovery: 'One-time recoveries entered through Adhoc Transaction.',
  },
};
const CALC_HELP = {
  Fixed: 'On a salary structure this code takes a fixed amount, e.g. Transport allowance = ₹3,600. Each structure keeps its own value.',
  Percentage: 'Worked out as a percentage of another pay code, e.g. DA = 46.2% of Basic Pay. Pick the base code below.',
  Formula: 'Worked out from an expression using pay codes, e.g. (P100 + P102) * 0.12 for CPF. Use P followed by the pay code.',
};
const NEW_PC = () => ({ lines: [], compType: 'Earning', calc: 'Fixed', isActive: 'Active', effFrom: curYM(), taxable: 'Yes', taxProj: 'Yes', profTax: 'Yes', attendance: 'Yes', inStructure: 'Yes', epf: 'No', esi: 'No', showPayslip: 'Yes', applSal: ['IDA', 'CDA'], natAcc: '', annualIncome: 'Yes', periodicity: 'Monthly', partial: 'No', supplemental: 'No', priority: '10', carry: 'No', roundType: 'Nearest Rupee', roundFactor: 'Plus', locDep: 'No', payScale: 'No', payType: '', payslipName: '', hindiName: '' });

const Ck = ({ F, set, k, label, sub }) => (
  <label className="wf-cfg">
    <input type="checkbox" checked={k === 'isActive' ? F.isActive !== 'Inactive' : F[k] === 'Yes'} onChange={(e) => set(k, k === 'isActive' ? (e.target.checked ? 'Active' : 'Inactive') : (e.target.checked ? 'Yes' : 'No'))} />
    <span><b>{label}</b>{sub && <small>{sub}</small>}</span>
  </label>
);

function PayCodeForm({ id }) {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const editing = !!id;
  const src = id ? (S.data.paycode || []).find((r) => r.id === id) : null;
  const [F, setF] = useState(() => {
    if (!src) return NEW_PC();
    const r = clone(src);
    if (r.payslipName === undefined) r.payslipName = r.name;
    if (r.hindiName === undefined) r.hindiName = '';
    ['inStructure', 'showPayslip'].forEach((k) => { if (r[k] === undefined) r[k] = 'Yes'; });
    if (r.epf === undefined) r.epf = ['100', '102'].includes(r.paycode) ? 'Yes' : 'No';
    if (r.esi === undefined) r.esi = 'No';
    return r;
  });
  const [pnTouched, setPnTouched] = useState(editing);
  const [line, setLine] = useState({});
  const [err, setErr] = useState('');
  if (id && !src) return <Alert k="err">Record not found.</Alert>;

  const ear = F.compType === 'Earning';
  const word = ear ? 'earning' : 'deduction';
  const range = ear ? [100, 199] : [200, 299];
  const set = (k, v) => setF((r) => ({ ...r, [k]: v }));
  const types = Object.keys(PC_TYPES[F.compType]);
  const showErr = (m) => { setErr(m); window.scrollTo?.(0, 0); };
  const setType = (t) => {
    if (editing) return;
    setF((r) => ({ ...r, compType: t, payType: '', ...(t === 'Deduction' ? { taxable: 'No', epf: 'No', esi: 'No', profTax: 'No' } : { taxable: 'Yes', profTax: 'Yes' }) }));
  };
  const T = (k, l, ph, ro, hint) => (
    <div className="fld"><label htmlFor={`pc-${k}`}>{l}<Req /></label>
      <input id={`pc-${k}`} value={F[k] || ''} placeholder={ph || ''} readOnly={ro}
        onChange={(e) => {
          const v = e.target.value;
          setF((r) => ({ ...r, [k]: v, ...(k === 'name' && !pnTouched ? { payslipName: v } : {}) }));
          if (k === 'payslipName') setPnTouched(true);
        }} />
      {hint && <small className="muted">{hint}</small>}
    </div>
  );
  const Sel = (k, l, o) => (
    <div className="fld"><label htmlFor={`pc-${k}`}>{l}<Req /></label>
      <select id={`pc-${k}`} value={F[k] || ''} onChange={(e) => set(k, e.target.value)}><option value="">Select…</option>{o.map((x) => { const v = typeof x === 'object' ? x.v : x; return <option key={v} value={v}>{typeof x === 'object' ? x.l : x}</option>; })}</select>
    </div>
  );
  const lineF = [
    { k: 'grade', l: 'Grade', t: 'select', o: () => ['All', ...GRADES], req: 1 },
    { k: 'cat', l: 'Category', t: 'select', o: () => ['All', ...CATS], req: 1 },
    { k: 'city', l: 'City class', t: 'select', o: () => ['All', ...CITY], req: 1 },
    { k: 'value', l: F.calc === 'Percentage' ? 'Percentage (%)' : F.calc === 'Formula' ? 'Value / note' : 'Amount (₹)', t: 'text', req: 1 },
    { k: 'effFrom', l: 'Effective from', t: 'month', req: 1 },
  ];
  const addLine = () => { const er = validateFields(lineF, line); if (er) { showErr(er); return; } setF((r) => ({ ...r, lines: [...(r.lines || []), clone(line)] })); setLine({}); setErr(''); };
  const save = () => {
    const code = String(F.paycode || '').trim();
    if (!F.payType) return showErr(`Choose the ${word} type`);
    if (!/^\d{3}$/.test(code) || Number(code) < range[0] || Number(code) > range[1]) return showErr(`${ear ? 'Earning' : 'Deduction'} pay code must be a number from ${range[0]} to ${range[1]}`);
    if ((S.data.paycode || []).some((p) => p.paycode === code && p.id !== F.id)) return showErr(`Pay code ${code} already exists`);
    if (!String(F.name || '').trim()) return showErr(`${ear ? 'Earning' : 'Deduction'} name is required`);
    if (!String(F.payslipName || '').trim()) return showErr('Name in payslip is required');
    if (!F.hindiName) return showErr('Name in Hindi is required');
    if (F.calc === 'Percentage' && !F.derived) return showErr('Choose the pay code this percentage is based on');
    if (F.calc === 'Formula' && !String(F.formula || '').trim()) return showErr('Enter the formula');
    if (!F.effFrom) return showErr('Effective from is required');
    if (!F.natAcc) return showErr('Natural account no. is required (Accounting and other settings)');
    if (!(F.applSal || []).length) return showErr('Choose at least one applicable salary type');
    if (!String(F.refNo || '').trim() || !F.refDoc || !String(F.remarks || '').trim()) return showErr('Reference number, reference document and remarks are required');
    const rec = { ...F, paycode: code, derived: F.calc === 'Percentage' ? F.derived : '' };
    const newId = mutate(() => submitRecord('paycode', rec, editing, 'submit'));
    notify(`Pay Code request ${newId} has been submitted and sent to the Reviewer.`);
    nav('/m-paycode');
    return null;
  };

  return (
    <>
      <Group title={editing ? `Edit pay code ${F.paycode}` : 'Add pay code'} icon="edit">
        <FormErr msg={err} />
        <div className="wf-seg" role="tablist">
          {['Earning', 'Deduction'].map((t) => <button type="button" key={t} role="tab" aria-selected={F.compType === t} className={F.compType === t ? 'on' : ''} disabled={editing && F.compType !== t} onClick={() => setType(t)}>{t}</button>)}
        </div>
        <div className="wf-pctop">
          <div>{Sel('payType', `${ear ? 'Earning' : 'Deduction'} type`, types)}<small className="muted">The type decides how this code behaves in payroll and where it is entered.</small></div>
          <div className="wf-infobox"><Icon n="alert" size={18} /><span>{F.payType ? PC_TYPES[F.compType][F.payType] : `Choose the ${word} type to see how it is ${ear ? 'paid' : 'recovered'}.`}</span></div>
        </div>
        <div className="wf-pccols">
          <div className="grid c1">
            {T('paycode', 'Pay code', String(range[0]), editing, `${ear ? 'Earning' : 'Deduction'} codes use ${range[0]}–${range[1]}${editing ? ' · cannot be changed' : ''}`)}
            {T('name', ear ? 'Earning name' : 'Deduction name', ear ? 'e.g. Transport Allowance' : 'e.g. Society Deduction')}
            {T('payslipName', 'Name in payslip', 'Short name printed on the payslip')}
            {T('hindiName', 'Name in Hindi', 'जैसे: परिवहन भत्ता')}
            <div className="fld"><label>Calculation type<Req /></label>
              <div className="radios col">{[['Fixed', 'Flat Amount'], ['Percentage', 'Percentage (%)'], ['Formula', 'Formula']].map(([v, l]) => <label key={v}><input type="radio" name="pcCalc" checked={F.calc === v} onChange={() => set('calc', v)} /> {l}</label>)}</div>
              <small className="muted">{CALC_HELP[F.calc || 'Fixed']}</small>
            </div>
            {F.calc === 'Percentage' && Sel('derived', 'Percentage of pay code', pcOpts().filter((o) => o.v !== F.paycode))}
            {F.calc === 'Formula' && (
              <div className="fld"><label htmlFor="pc-formula">Formula<Req /></label><input id="pc-formula" className="mono" value={F.formula || ''} placeholder="(P100 + P102) * 0.12" onChange={(e) => set('formula', e.target.value)} />
                <small className="muted">Available: {pcOpts().slice(0, 8).map((o) => `P${o.v}`).join(', ')}…</small></div>
            )}
            <div className="fld"><label htmlFor="pc-eff">Effective from<Req /></label><input id="pc-eff" type="month" value={F.effFrom || ''} onChange={(e) => set('effFrom', e.target.value)} /></div>
            <Ck F={F} set={set} k="isActive" label="Mark this as Active" sub="Inactive codes leave the salary structure and allowance lists. Records that use them keep them." />
          </div>
          <div>
            <h3 className="wf-subh">Other configurations</h3>
            <Ck F={F} set={set} k="inStructure" label={`Make this ${word} a part of the employee's salary structure`} sub="It can be added to Salary Structure lines and shows up in processing." />
            {ear && <Ck F={F} set={set} k="taxable" label="This is a taxable earning" sub="The income tax amount will be divided equally and deducted every month across the financial year." />}
            <Ck F={F} set={set} k="attendance" label="Calculate on pro-rata basis" sub={ear ? 'Pay will be adjusted based on employee working days (LWP reduces it).' : 'Recovery is reduced in proportion to days paid.'} />
            {ear && <Ck F={F} set={set} k="epf" label="Consider for EPF contribution" sub="Included in CPF/EPF wages (12% employee and employer share)." />}
            {ear && <Ck F={F} set={set} k="esi" label="Consider for ESI contribution" sub="Included in ESI wages for employees within the ₹21,000 ceiling." />}
            {ear && <Ck F={F} set={set} k="profTax" label="Include in gross for professional tax" sub="Counts toward the monthly gross matched against the PT slab." />}
            <Ck F={F} set={set} k="taxProj" label="Include in annual tax projection" sub="Used when projecting the year's income for TDS." />
            <Ck F={F} set={set} k="showPayslip" label="Show this component in payslip" sub="Untick for back-end components that should stay off the payslip." />
            <details className="wf-acc">
              <summary>Accounting and other settings</summary>
              <div className="grid c2">
                {Sel('natAcc', 'Natural account no.', NAT)}
                {Sel('periodicity', 'Periodicity', ['Monthly', 'Quarterly', 'Half-Yearly', 'Annual', 'Adhoc'])}
                <div className="fld full"><label>Applicable salary types<Req /></label>
                  <div className="wf-chips">{stOpts().map((x) => <label key={x}><input type="checkbox" checked={(F.applSal || []).includes(x)} onChange={(e) => set('applSal', e.target.checked ? [...(F.applSal || []), x] : (F.applSal || []).filter((y) => y !== x))} />{x}</label>)}</div>
                </div>
                <div className="fld"><label htmlFor="pc-pri">Priority<Req /></label><input id="pc-pri" type="number" value={F.priority || ''} onChange={(e) => set('priority', e.target.value)} /></div>
                {Sel('roundType', 'Round off type', ['Actual', 'Nearest Rupee', 'Nearest 10'])}
                {Sel('roundFactor', 'Round off factor', ['Plus', 'Minus'])}
                {Sel('annualIncome', 'Annual income', YN)}
                {Sel('supplemental', 'Supplemental income', YN)}
                {Sel('partial', 'Partial recovery', YN)}
                {Sel('carry', 'Carry forward', YN)}
                {Sel('payScale', 'Pay scale dependent', YN)}
                {Sel('locDep', 'Location dependent', YN)}
                {F.locDep === 'Yes' && Sel('city', 'City class', CITY)}
              </div>
            </details>
          </div>
        </div>
      </Group>
      <Group title="Default values by grade / category / city (optional)" icon="list">
        <WfFields fields={lineF} rec={line} setRec={setLine} id="pcl" cols={4}>
          <div className="fld wf-addbtn"><Btn p onClick={addLine}><Icon n="plus" size={15} />Add value</Btn></div>
        </WfFields>
        {(F.lines || []).length > 0 && <LinesTable cfg={{ fields: lineF }} lines={F.lines} onRemove={(i) => setF((r) => ({ ...r, lines: r.lines.filter((_, j) => j !== i) }))} />}
      </Group>
      <Group title="Reference for approval" icon="file">
        <div className="grid c3">
          {T('refNo', 'Ref. document number', 'e.g. CIR/PC/131')}
          <div className="fld"><label>Ref. document<Req /></label>
            <label className="drop"><input type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) set('refDoc', f.name); }} />{F.refDoc ? `📎 ${F.refDoc}` : 'Upload circular'}</label>
          </div>
          <div className="fld"><label htmlFor="pc-rem">Remarks<Req /></label><input id="pc-rem" value={F.remarks || ''} placeholder={`Why this code is being ${editing ? 'changed' : 'added'}`} onChange={(e) => set('remarks', e.target.value)} /></div>
        </div>
      </Group>
      <div className="wf-note"><b>Note:</b> The pay code and component type cannot change after the code is created. Every other field can be edited; each change goes through review and approval.</div>
      <Btns style={{ justifyContent: 'flex-end' }}>
        <Btn onClick={() => nav('/m-paycode')}>Cancel</Btn>
        <Btn p onClick={save}><Icon n="save" size={16} />{editing ? 'Submit changes for review' : 'Submit for review'}</Btn>
      </Btns>
    </>
  );
}
