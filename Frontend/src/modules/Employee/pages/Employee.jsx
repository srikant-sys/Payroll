// Employee: salary type and cost center mapping. The list is the landing; ?map=<empNo> opens the map / edit form.
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../../shared/store/state.js';
import { validateFields } from '../../../shared/store/workflow.js';
import { U, addNote, ccName, ccOpts, emp, empMatch, offNames, offTypes, ptOpts, stOpts } from '../../../shared/utils/engine.js';
import { clone, fD, rs, today } from '../../../shared/utils/format.js';
import { Btn, Btns, Chip, DocLink, Group, Icon, Table } from '../../../shared/components/ui/ui.jsx';
import { Alert, FilterBar, FormErr, Note, WfFields, cols } from '../../../shared/components/ui/WfForm.jsx';

const OFF = [{ k: 'offType', l: 'Office Type', o: () => offTypes() }, { k: 'offName', l: 'Office Name', o: (s) => offNames(s.offType) }];
const mapChip = (m) => <Chip s={m ? 'Mapped' : 'Unmapped'} k={m ? 'ok' : 'w'} />;

// Employee profile dialog (wireframe "View" on both mapping lists).
function useEmpView() {
  const { show } = useApp();
  return (no) => {
    const x = emp(no); if (!x) return;
    const m = S.empSal[no], cc = S.empCC[no];
    const left = [['Designation', x.desig], ['Grade / Category', `${x.grade} / ${x.cat}`], ['Office', `${x.offType} · ${x.offName}`], ['Division / Section', `${x.div} / ${x.section}`], ['Date of Joining', fD(x.doj)], ['Date of Retirement', fD(x.dor)]];
    const right = [['Basic Pay', rs(x.basic)], ['Salary Type', m ? `${m.payrollType} · ${m.salaryType}` : 'Unmapped'], ['Cost Center', cc ? `${cc.code} · ${ccName(cc.code)}` : 'Unmapped'], ['CPF Number', x.cpf], ['PAN', x.pan || 'Missing'], ['Bank Account', `${x.bank || 'Missing'} · ${x.ifsc}`]];
    show(`${x.name} · ${x.empNo}`, <div className="wf-kv2">{[left, right].map((col, i) => <dl key={i} className="wf-kv">{col.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>)}</div>);
  };
}

// The map / edit form shared by both screens.
function MapForm({ no, title, back, fields, init, save }) {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const e = emp(no);
  const [rec, setRec] = useState(() => ({ ...init(e), offType: e?.offType, offName: e?.offName, empNo: e?.empNo, empName: e?.name }));
  const [err, setErr] = useState('');
  if (!e) return <Alert k="err">Employee {no} not found.</Alert>;
  const submit = () => {
    const er = validateFields(fields, rec);
    if (er) { setErr(er); return; }
    const msg = mutate(() => save(rec, e));
    notify(msg);
    nav(back);
  };
  return (
    <Group title={title} icon="edit">
      <FormErr msg={err} />
      <WfFields fields={fields} rec={rec} setRec={setRec} id="map" />
      <Btns style={{ justifyContent: 'flex-end' }}>
        <Btn onClick={() => nav(back)}>Cancel</Btn>
        <Btn p onClick={submit}><Icon n="save" size={16} />Submit</Btn>
      </Btns>
    </Group>
  );
}
const EMP_FIELDS = [{ k: 'offType', l: 'Office Type', t: 'calc' }, { k: 'offName', l: 'Office Name', t: 'calc' }, { k: 'empNo', l: 'Employee Number', t: 'calc' }, { k: 'empName', l: 'Employee Name', t: 'calc' }];
const REF_FIELDS = [{ k: 'refNo', l: 'Ref. Document Number', t: 'text', req: 1 }, { k: 'refDoc', l: 'Ref. Document', t: 'file', req: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', req: 1, half: 1 }];
const pick = (r, keys) => Object.fromEntries(keys.map((k) => [k, r[k]]));

/* ---------- Employee Salary Type ---------- */
export function SalaryTypeMap() {
  const [sp] = useSearchParams();
  const no = sp.get('map');
  if (no) {
    const m = S.empSal[no];
    const fields = [...EMP_FIELDS,
      { k: 'payrollType', l: 'Payroll Type Code', t: 'select', o: ptOpts, req: 1, on: (r) => { r.salaryType = ''; } },
      { k: 'salaryType', l: 'Salary Type', t: 'select', o: (r) => stOpts({ payrollTypeCode: r.payrollType }), req: 1 },
      { k: 'effFrom', l: 'Effective From', t: 'date', req: 1, ro: !m },
      { k: 'effTo', l: 'Effective To', t: 'date', ro: 1 }, ...REF_FIELDS];
    return (
      <MapForm key={no} no={no} back="/empSal" title={`${m ? 'Edit' : 'Map'} Employee Salary Type`} fields={fields}
        init={(e) => (m ? clone(m) : { effFrom: e?.doj, effTo: e?.dor })}
        save={(r, e) => {
          S.empSal[no] = pick(r, ['payrollType', 'salaryType', 'effFrom', 'effTo', 'refNo', 'refDoc', 'refDocDocId', 'remarks']);
          addNote(`Salary type ${r.salaryType} ${m ? 'updated' : 'mapped'} for ${e.name} (${no}).`);
          return `Employee Salary Type has been ${m ? 'updated' : 'mapped'} successfully.`;
        }} />
    );
  }
  return <SalaryTypeList />;
}
function SalaryTypeList() {
  useApp();
  const nav = useNavigate();
  const view = useEmpView();
  const [st, setSt] = useState({});
  const defs = [...OFF, { k: 'payrollType', l: 'Payroll Type Code', o: () => ptOpts() }, { k: 'salaryType', l: 'Salary Type', o: () => stOpts() }, { k: 'status', l: 'Status', o: () => ['Mapped', 'Unmapped'] }, { k: 'empNo', l: 'Employee Number', o: () => S.emps.map((e) => e.empNo) }, { k: 'empName', l: 'Employee Name', o: () => S.emps.map((e) => e.name) }];
  const rows = S.emps.filter((e) => { const m = S.empSal[e.empNo]; return empMatch(e, st) && (!st.payrollType || m?.payrollType === st.payrollType) && (!st.salaryType || m?.salaryType === st.salaryType) && (!st.status || (st.status === 'Mapped') === !!m); });
  const M = (e) => S.empSal[e.empNo];
  const initiator = U().role === 'Initiator';
  return (
    <>
      <Group title="Employee Salary Type" icon="users">
        <Note>Only employees mapped to a salary type are picked up by payroll processing.</Note>
        <FilterBar defs={defs} st={st} setSt={setSt} />
      </Group>
      <Table title="Employee Salary Type" rowKey="empNo" rows={rows} exportName="Employee_Salary_Type"
        cols={cols([['Office Type', (e) => e.offType], ['Office Name', (e) => e.offName], ['Employee Number', (e) => e.empNo], ['Employee Name', (e) => e.name], ['Payroll Type Code', (e) => M(e)?.payrollType || ''], ['Salary Type', (e) => M(e)?.salaryType || ''], ['Status', (e) => (M(e) ? 'Mapped' : 'Unmapped'), { node: (e) => mapChip(M(e)) }], ['Effective From', (e) => fD(M(e)?.effFrom || e.doj)], ['Effective To', (e) => fD(M(e)?.effTo || e.dor)], ['Ref. Document Number', (e) => M(e)?.refNo || ''], ['Ref. Document', (e) => M(e)?.refDoc || '', { node: (e) => <DocLink name={M(e)?.refDoc} id={M(e)?.refDocDocId} /> }], ['Remarks', (e) => M(e)?.remarks || '', { wrap: 1 }]])}
        actions={[{ l: 'View', icon: 'eye', on: (e) => view(e.empNo) }, { l: 'Edit', icon: 'edit', show: (e) => initiator && !!M(e), on: (e) => nav(`/empSal?map=${e.empNo}`) }, { l: 'Map', icon: 'link', show: (e) => initiator && !M(e), on: (e) => nav(`/empSal?map=${e.empNo}`) }]} />
    </>
  );
}

/* ---------- Employee Cost Center ---------- */
export function CostCenterMap() {
  const [sp] = useSearchParams();
  const no = sp.get('map');
  if (no) {
    const m = S.empCC[no];
    const fields = [...EMP_FIELDS,
      { k: 'code', l: 'Cost Center Code', t: 'select', o: ccOpts, req: 1 },
      { k: 'ccn', l: 'Cost Center Name', t: 'calc', v: (r) => ccName(r.code) },
      { k: 'effFrom', l: 'Effective From', t: 'date', req: 1 },
      { k: 'effTo', l: 'Effective To', t: 'date', ro: 1 }, ...REF_FIELDS];
    return (
      <MapForm key={no} no={no} back="/empCC" title={`${m ? 'Edit' : 'Map'} Employee Cost Center`} fields={fields}
        init={(e) => (m ? clone(m) : { effFrom: today(), effTo: e?.dor })}
        save={(r, e) => {
          S.empCC[no] = pick(r, ['code', 'effFrom', 'effTo', 'refNo', 'refDoc', 'refDocDocId', 'remarks']);
          addNote(`Cost center ${r.code} mapped for ${e.name}.`);
          return 'Employee Cost Center has been mapped successfully.';
        }} />
    );
  }
  return <CostCenterList />;
}
function CostCenterList() {
  useApp();
  const nav = useNavigate();
  const view = useEmpView();
  const [st, setSt] = useState({});
  const defs = [...OFF, { k: 'cc', l: 'Cost Center', o: ccOpts }, { k: 'status', l: 'Status', o: () => ['Mapped', 'Unmapped'] }, { k: 'empNo', l: 'Employee Number', o: () => S.emps.map((e) => e.empNo) }];
  const rows = S.emps.filter((e) => { const m = S.empCC[e.empNo]; return empMatch(e, st) && (!st.cc || m?.code === st.cc) && (!st.status || (st.status === 'Mapped') === !!m); });
  const M = (e) => S.empCC[e.empNo];
  const initiator = U().role === 'Initiator';
  return (
    <>
      <Group title="Employee Cost Center" icon="users"><FilterBar defs={defs} st={st} setSt={setSt} /></Group>
      <Table title="Employee Cost Center" rowKey="empNo" rows={rows} exportName="Employee_Cost_Center"
        cols={cols([['Office Type', (e) => e.offType], ['Office Name', (e) => e.offName], ['Employee Number', (e) => e.empNo], ['Employee Name', (e) => e.name], ['Designation', (e) => e.desig, { wrap: 1 }], ['Cost Center Code', (e) => M(e)?.code || ''], ['Cost Center Name', (e) => ccName(M(e)?.code)], ['Status', (e) => (M(e) ? 'Mapped' : 'Unmapped'), { node: (e) => mapChip(M(e)) }], ['Effective From', (e) => fD(M(e)?.effFrom || '')], ['Ref. Document', (e) => M(e)?.refDoc || '', { node: (e) => <DocLink name={M(e)?.refDoc} id={M(e)?.refDocDocId} /> }]])}
        actions={[{ l: 'View', icon: 'eye', on: (e) => view(e.empNo) }, { l: 'Edit', icon: 'edit', show: (e) => initiator && !!M(e), on: (e) => nav(`/empCC?map=${e.empNo}`) }, { l: 'Map', icon: 'link', show: (e) => initiator && !M(e), on: (e) => nav(`/empCC?map=${e.empNo}`) }]} />
    </>
  );
}
