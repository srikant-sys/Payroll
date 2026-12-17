// Income tax masters (workflow screens) and the income tax declaration approval screen.
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { Btn, Btns, Group, Icon, Table, Tabs } from '../../../shared/components/ui/ui.jsx';
import WorkflowScreen, { statusChip } from '../../../shared/components/ui/Workflow.jsx';
import { Alert, FilterBar, Note, cols } from '../../../shared/components/ui/WfForm.jsx';
import { addNote, emp, empMatch, fyOpts, offNames, offTypes, U, uniq } from '../../../shared/utils/engine.js';
import { S } from '../../../shared/store/state.js';
import { fD, inr } from '../../../shared/utils/format.js';

export const FinYears = () => <WorkflowScreen k="finYear" />;
export const TaxSlabs = () => <WorkflowScreen k="itSlab" />;
export const ProfTax = () => <WorkflowScreen k="profTax" />;
export const Sections = () => <WorkflowScreen k="itSection" />;
export const ChapterVIA = () => <WorkflowScreen k="chapVIA" />;
export const Section10 = () => <WorkflowScreen k="sec10" />;
export const Section24 = () => <WorkflowScreen k="sec24" />;
export const TaxHra = () => <WorkflowScreen k="itHRA" />;

const OFFICE_DEFS = [
  { k: 'offType', l: 'Office Type', o: () => offTypes() },
  { k: 'offName', l: 'Office Name', o: (s) => offNames(s.offType) },
];
const declared = (d) => d.items.reduce((a, i) => a + Number(i.declared), 0) + d.rent * 12;

export function DeclarationApproval() {
  const [sp] = useSearchParams();
  return sp.get('id') ? <DeclarationView id={sp.get('id')} /> : <DeclarationList />;
}

let listMemo = {};
function DeclarationList() {
  useApp();
  const nav = useNavigate();
  const [st, setStRaw] = useState(listMemo);
  const setSt = (v) => { listMemo = v; setStRaw(v); };
  const defs = [...OFFICE_DEFS,
    { k: 'div', l: 'Division', o: () => uniq(S.emps.map((e) => e.div)) },
    { k: 'fy', l: 'Financial Year', o: fyOpts },
    { k: 'status', l: 'Status', o: () => ['Pending', 'Approved', 'Declined'] },
    { k: 'empNo', l: 'Employee Number', o: () => S.emps.map((e) => e.empNo) }];
  const rows = S.itDecl.filter((d) => { const e = emp(d.empNo); return empMatch(e, st) && (!st.fy || d.fy === st.fy) && (!st.status || d.status === st.status); });
  const E = (f) => (d) => emp(d.empNo)?.[f] || '';
  return (
    <Group title="Income Tax Declaration Approval" icon="receipt">
      <FilterBar defs={defs} st={st} setSt={setSt} />
      <Table title="Income Tax Declarations" rows={rows} exportName="it-declarations"
        cols={cols([['Declaration Id', (d) => d.id], ['Office Type', E('offType')], ['Office Name', E('offName')], ['Division', E('div')], ['Section', E('section')], ['Designation', E('desig'), { wrap: 1 }], ['Financial Year', (d) => d.fy], ['Employee Number', (d) => d.empNo], ['Employee Name', E('name')], ['Regime', (d) => d.regime], ['Declared', (d) => declared(d), { num: 1, node: (d) => inr(declared(d)) }], ['Status', (d) => d.status, { node: (d) => statusChip(d.status) }]])}
        actions={[{ l: 'View', icon: 'eye', on: (d) => nav(`/itd?id=${d.id}`) }]} />
    </Group>
  );
}

const GROUPS = ['Chapter VI A', 'Section 10', 'Section 24', 'HRA'];
function DeclarationView({ id }) {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const [tab, setTab] = useState(0);
  const [vals, setVals] = useState({});
  const [rem, setRem] = useState('');
  const d = S.itDecl.find((x) => x.id === id);
  if (!d) return <Alert k="err">Declaration not found.</Alert>;
  const e = emp(d.empNo);
  const canAct = ['Approver', 'Reviewer', 'Initiator'].includes(U().role) && d.status === 'Pending';
  const g = GROUPS[tab];
  const items = g === 'HRA'
    ? [{ code: 'HRA', desc: 'Rent paid per month × 12', declared: d.rent * 12, approved: d.hraApproved ?? '', status: d.hraStatus || (d.status === 'Approved' ? 'Approved' : 'Pending'), hra: 1 }]
    : d.items.map((it, i) => ({ ...it, _i: i })).filter((i) => i.sec === g);
  const find = () => S.itDecl.find((y) => y.id === id);
  const setItem = (it, ok) => {
    const key = it.hra ? 'HRA' : it._i;
    const val = Number(vals[key] ?? (it.approved === '' ? it.declared : it.approved)) || 0;
    mutate(() => {
      const x = find();
      if (it.hra) { x.hraApproved = ok ? val : 0; x.hraStatus = ok ? 'Approved' : 'Declined'; }
      else { x.items[it._i].approved = ok ? val : 0; x.items[it._i].status = ok ? 'Approved' : 'Declined'; }
    });
    notify(`${it.code} ${ok ? 'approved' : 'declined'}`);
  };
  const approveAll = () => {
    mutate(() => {
      const x = find();
      x.items.forEach((i) => { if (i.status === 'Pending') { i.approved = i.declared; i.status = 'Approved'; } });
      if (!x.hraStatus) { x.hraApproved = x.rent * 12; x.hraStatus = 'Approved'; }
      x.status = 'Approved'; x.remarks = rem;
      addNote(`IT declaration ${x.id} of ${e.name} approved.`);
    });
    notify(`Income tax declaration ${d.id} approved. Approved amounts now apply to TDS.`);
    nav('/itd');
  };
  const decline = () => {
    if (!rem.trim()) { notify('Enter remarks to decline', 'w'); return; }
    mutate(() => { const x = find(); x.status = 'Declined'; x.remarks = rem.trim(); addNote(`IT declaration ${x.id} of ${e.name} declined.`); });
    notify(`Income tax declaration ${d.id} declined.`);
    nav('/itd');
  };
  const count = (gr) => (gr === 'HRA' ? (d.rent ? 1 : 0) : d.items.filter((i) => i.sec === gr).length);
  const rows = items.map((it, i) => ({ ...it, _k: i }));
  return (
    <Group title={`Income Tax Declaration · ${d.id}`} icon="receipt">
      <div className="wf-kv">
        {[['Employee', `${e.empNo} · ${e.name}`], ['Designation', e.desig], ['Office', e.offName], ['Financial Year', d.fy], ['Regime', d.regime], ['Status', statusChip(d.status)], ['Submitted On', fD(d.submittedOn)]].map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}
      </div>
      <Tabs tabs={GROUPS.map((x) => [`${x} (${count(x)})`, null])} active={tab} onChange={setTab} />
      <Table plain rows={rows} rowKey="_k" empty="No items declared under this head"
        cols={cols([
          ['Item Code', (it) => it.code], ['Description', (it) => it.desc, { wrap: 1 }],
          ['Declared Amount', (it) => it.declared, { num: 1, node: (it) => inr(it.declared) }],
          ['Approved Amount', (it) => it.approved, {
            num: 1,
            node: (it) => (canAct
              ? <input type="number" className="wf-num-in" aria-label={`Approved amount ${it.code}`} value={vals[it.hra ? 'HRA' : it._i] ?? (it.approved === '' ? it.declared : it.approved)} onChange={(ev) => setVals({ ...vals, [it.hra ? 'HRA' : it._i]: ev.target.value })} />
              : (it.approved === '' ? '—' : inr(it.approved))),
          }],
          ['Status', (it) => it.status, { node: (it) => statusChip(it.status) }],
          ...(canAct ? [['Action', () => '', { noExport: 1, node: (it) => <Btns style={{ margin: 0 }}><Btn s onClick={() => setItem(it, true)}>Approve</Btn><Btn d onClick={() => setItem(it, false)}>Decline</Btn></Btns> }]] : []),
        ])} />
      {canAct ? (
        <div className="grid c2" style={{ marginTop: 14 }}><div className="fld"><label htmlFor="it-rem">Remarks</label><input id="it-rem" value={rem} placeholder="Remarks for the employee" onChange={(ev) => setRem(ev.target.value)} /></div></div>
      ) : d.remarks ? <Note>Remarks: {d.remarks}</Note> : null}
      <Btns style={{ justifyContent: 'flex-end' }}>
        <Btn onClick={() => nav('/itd')}>Back</Btn>
        {canAct && <><Btn d onClick={decline}>Decline Declaration</Btn><Btn p onClick={approveAll}><Icon n="check" size={16} />Approve Declaration</Btn></>}
      </Btns>
    </Group>
  );
}
