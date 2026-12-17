// Monthly payroll transactions: adhoc and arrears requests (workflow), payroll readiness, stop payment,
// absenteeism / leave statement, payroll processing, reconcile and authorisation.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../../shared/store/state.js';
import { validateFields } from '../../../shared/store/workflow.js';
import { U, absOf, addNote, curUnit, emp, empMatch, inUnit, isStopped, issuesOf, mergeRun, offNames, offTypes, processRun, ptInfo, ptOpts, reasonOf, runRowsFor, stOpts, uniq } from '../../../shared/utils/engine.js';
import { curYM, fD, fM, nowStamp, rs, today, ymAdd } from '../../../shared/utils/format.js';
import { Btn, Btns, Chip, DocLink, Group, Icon, StatCards, Table } from '../../../shared/components/ui/ui.jsx';
import WorkflowScreen from '../../../shared/components/ui/Workflow.jsx';
import { Alert, FilterBar, FormErr, Note, Req, WfFields, cols } from '../../../shared/components/ui/WfForm.jsx';
import { useSlip } from '../../../shared/components/ui/Payslip.jsx';

export const Adhoc = () => <WorkflowScreen k="adhoc" />;
export const Arrears = () => <WorkflowScreen k="arrears" />;

/* ---------- shared filters and columns ---------- */
const OFF = [{ k: 'offType', l: 'Office Type', o: () => offTypes() }, { k: 'offName', l: 'Office Name', o: (s) => offNames(s.offType) }];
const PDEF = () => [...OFF,
  { k: 'payrollType', l: 'Payroll Type Code', o: () => ptOpts(), ph: 'Select' },
  { k: 'salTypes', l: 'Salary Type', t: 'multi', o: () => stOpts() },
  { k: 'ym', l: 'Payout Month', t: 'month' },
  { k: 'cut', l: 'Cut Off Date', t: 'ro', v: (s) => fD(ptInfo(s.payrollType || 'PT01', s.ym || curYM()).cut) },
  { k: 'pay', l: 'Payout Date', t: 'ro', v: (s) => fD(ptInfo(s.payrollType || 'PT01', s.ym || curYM()).pay) }];
const tone = (s) => ({ Ready: 'ok', Authorized: 'ok', Processed: 'i', 'No change': '', Changed: 'w', Stopped: 'b', Active: 'ok' }[s] ?? 'w');
const chip = (s) => <Chip s={s} k={tone(s)} />;
const E = (r) => emp(r.empNo) || {};
const salOf = (no) => S.empSal[no] || {};
const runCols = (ym) => cols([
  ['Office Type', (r) => E(r).offType], ['Office Name', (r) => E(r).offName],
  ['Payroll Type Code', (r) => salOf(r.empNo).payrollType || ''], ['Salary Type', (r) => salOf(r.empNo).salaryType || ''],
  ['Payout Month', () => fM(ym)], ['Cut Off Date', (r) => fD(ptInfo(salOf(r.empNo).payrollType, ym).cut)], ['Payout Date', (r) => fD(ptInfo(salOf(r.empNo).payrollType, ym).pay)],
  ['Category', (r) => E(r).cat], ['Designation', (r) => E(r).desig, { wrap: 1 }], ['Employee Number', (r) => r.empNo], ['Employee Name', (r) => E(r).name], ['Date Of Joining', (r) => fD(E(r).doj)],
  ['Gross', (r) => r.gross || 0, { num: 1 }], ['Deductions', (r) => r.totDed || 0, { num: 1 }], ['Net Pay Amount', (r) => r.net || 0, { num: 1 }],
  ['Status', (r) => r.status, { node: (r) => chip(r.status) }]]);
const runFoot = (rows) => [`Total Employees: ${rows.length}`, ...Array(11).fill(''), rows.reduce((a, r) => a + (r.gross || 0), 0), rows.reduce((a, r) => a + (r.totDed || 0), 0), rows.reduce((a, r) => a + (r.net || 0), 0), ''];
const salMatch = (e, st, needMap) => { const m = S.empSal[e.empNo]; if (!m) return !needMap; return (!st.payrollType || m.payrollType === st.payrollType) && (!(st.salTypes || []).length || st.salTypes.includes(m.salaryType)); };
const REF = (doc = 'Ref. Document') => [{ k: 'refNo', l: 'Ref. Document Number', t: 'text', req: 1 }, { k: 'refDoc', l: doc, t: 'file', req: 1 }];

/* ---------- Payroll Readiness ---------- */
export function Readiness() {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const [st, setSt] = useState({ ym: curYM(), payrollType: 'PT01' });
  const [rem, setRem] = useState('');
  const ym = st.ym || curYM(); const pi = ptInfo(st.payrollType || 'PT01', ym);
  const rows = st.checked ? S.emps.filter((e) => empMatch(e, st) && salMatch(e, st, false)) : [];
  const bad = rows.filter((e) => issuesOf(e, ym).length);
  const submit = () => {
    const r = rem.trim(); if (!r) { notify('Remarks are required', 'w'); return; }
    mutate(() => addNote(`Payroll readiness alert for ${fM(ym)} sent to ${bad.length} employee(s): ${r}`));
    notify(`Notification sent to ${bad.length} employee(s) with pending issues.`); setRem('');
  };
  return (
    <>
      <Group title="Payroll Readiness" icon="checkCircle">
        <Note>Check that every employee has the details payroll needs, then notify those with gaps.</Note>
        <FilterBar defs={PDEF()} st={st} setSt={setSt} btn="Check" onGo={(x) => setSt({ ...x, checked: 1 })} />
      </Group>
      {st.checked && <StatCards items={[{ l: 'Employees checked', v: rows.length, icon: 'users' }, { l: 'Ready', v: rows.length - bad.length, icon: 'checkCircle' }, { l: 'With issues', v: bad.length, icon: 'alert', tone: 'red' }, { l: 'Payout date', v: fD(pi.pay), icon: 'calendar' }]} />}
      <Table title={`Payroll Readiness ${fM(ym)}`} rowKey="empNo" rows={rows} exportName={`Payroll_Readiness_${ym}`} empty="No data available in table"
        cols={cols([['Office Type', (e) => e.offType], ['Office Name', (e) => e.offName], ['Payroll Type Code', (e) => salOf(e.empNo).payrollType || '—'], ['Salary Type', (e) => salOf(e.empNo).salaryType || '—'], ['Payout Month', () => fM(ym)], ['Cut Off Date', () => fD(pi.cut)], ['Payout Date', () => fD(pi.pay)], ['Category', (e) => e.cat], ['Designation', (e) => e.desig, { wrap: 1 }], ['Employee Number', (e) => e.empNo], ['Employee Name', (e) => e.name], ['Date Of Joining', (e) => fD(e.doj)],
          ['Description', (e) => issuesOf(e, ym).join(', ') || 'Ready', { wrap: 1, node: (e) => { const i = issuesOf(e, ym); return i.length ? <Chip s={i.join(', ')} k="b" /> : chip('Ready'); } }]])} />
      {st.checked && (
        <Group title="Notify employees" icon="bell">
          <div className="grid c3 wf-grid"><div className="fld span2"><label htmlFor="rdRem">Remarks<Req /></label><input id="rdRem" value={rem} placeholder="e.g. Please update your bank details before the cut-off date" onChange={(e) => setRem(e.target.value)} /></div></div>
          <Btns style={{ justifyContent: 'flex-end' }}><Btn onClick={() => nav('/dash')}>Cancel</Btn><Btn p onClick={submit}><Icon n="bell" size={16} />Submit</Btn></Btns>
        </Group>
      )}
    </>
  );
}

/* ---------- Stop Payment ---------- */
const STOP_FIELDS = [{ k: 'from', l: 'From Month Year', t: 'month', req: 1 }, { k: 'to', l: 'To Month Year', t: 'month', req: 1 }, { k: 'refNo', l: 'Ref. Document No.', t: 'text', req: 1 }, { k: 'refDoc', l: 'Reference Doc', t: 'file', req: 1 }, { k: 'reason', l: 'Reason/Remarks', t: 'text', req: 1, half: 1 }];
export function StopPayment() {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const ym = curYM();
  const [st, setSt] = useState({});
  const [sel, setSel] = useState([]);
  const [form, setForm] = useState({ from: ym });
  const [err, setErr] = useState('');
  const defs = [...OFF, { k: 'div', l: 'Division', o: () => uniq(S.emps.map((e) => e.div)) }, { k: 'section', l: 'Section', o: () => uniq(S.emps.map((e) => e.section)) }, { k: 'empNo', l: 'Employee Number', o: () => S.emps.map((e) => e.empNo) }, { k: 'empName', l: 'Employee Name', o: () => S.emps.map((e) => e.name) }];
  const rows = S.emps.filter((e) => empMatch(e, st));
  const stops = S.stops.filter((s) => inUnit(emp(s.empNo))).map((s) => ({ ...s, _k: `${s.empNo}|${s.from}` }));
  const submit = () => {
    if (!sel.length) { setErr('Select at least one employee using the Stop Salary checkbox'); return; }
    const er = validateFields(STOP_FIELDS, form); if (er) { setErr(er); return; }
    if (form.to < form.from) { setErr('To Month must be on or after From Month'); return; }
    const v = { from: form.from, to: form.to, refNo: form.refNo.trim(), refDoc: form.refDoc, refDocDocId: form.refDocDocId, reason: form.reason.trim() };
    mutate(() => { sel.forEach((n) => S.stops.push({ empNo: n, on: today(), ...v })); addNote(`Salary stopped for ${sel.length} employee(s) from ${fM(v.from)} to ${fM(v.to)}.`); });
    notify('Stop Salary has been updated successfully.'); setSel([]); setForm({ from: ym }); setErr('');
  };
  const release = (s) => {
    mutate(() => { S.stops = S.stops.filter((x) => !(x.empNo === s.empNo && x.from === s.from)); addNote(`Salary released for ${emp(s.empNo).name}.`); });
    notify(`Salary payment released for ${emp(s.empNo).name}.`);
  };
  return (
    <>
      <Group title="Stop Salary" icon="ban"><FilterBar defs={defs} st={st} setSt={setSt} /></Group>
      <Table title="Stop Salary" rowKey="empNo" rows={rows} exportName="Stop_Salary" check selected={sel} onSelect={setSel} canCheck={(e) => !isStopped(e.empNo, ym)}
        cols={cols([['Office Type', (e) => e.offType], ['Office Name', (e) => e.offName], ['Division', (e) => e.div], ['Section', (e) => e.section], ['Employee Number', (e) => e.empNo], ['Employee Name', (e) => e.name], ['Category', (e) => e.cat], ['Designation', (e) => e.desig, { wrap: 1 }], ['Current Status', (e) => (isStopped(e.empNo, ym) ? 'Stopped' : 'Active'), { node: (e) => chip(isStopped(e.empNo, ym) ? 'Stopped' : 'Active') }]])} />
      <Group title={`Stop details${sel.length ? ` · ${sel.length} employee(s) selected` : ''}`} icon="edit">
        <FormErr msg={err} />
        <WfFields fields={STOP_FIELDS} rec={form} setRec={setForm} id="sp" />
        <Btns style={{ justifyContent: 'flex-end' }}><Btn onClick={() => nav('/dash')}>Cancel</Btn><Btn p onClick={submit}><Icon n="save" size={16} />Submit</Btn></Btns>
      </Group>
      <Table title={`Active stop payments${curUnit() ? ` · ${curUnit()}` : ''}`} rowKey="_k" rows={stops} exportName="Stop_Payments"
        cols={cols([['Employee Number', (s) => s.empNo], ['Employee Name', (s) => emp(s.empNo)?.name], ['From', (s) => fM(s.from)], ['To', (s) => fM(s.to) || 'Until released'], ['Ref. Document No.', (s) => s.refNo], ['Document', (s) => s.refDoc, { node: (s) => <DocLink name={s.refDoc} id={s.refDocDocId} /> }], ['Reason', (s) => s.reason, { wrap: 1 }], ['Stopped On', (s) => fD(s.on)]])}
        actions={[{ l: 'Release', on: release }]} />
    </>
  );
}

/* ---------- Absenteeism / Leave Statement ---------- */
const LEAVES = ['LWP', 'EL', 'HPL', 'CHCL', 'PL', 'ML'];
const ABS_FIELDS = [...REF(), { k: 'remarks', l: 'Remarks', t: 'text', half: 1 }];
export function Absenteeism() {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const [st, setSt] = useState({ ym: curYM(), payrollType: 'PT01' });
  const [edits, setEdits] = useState({});
  const [form, setForm] = useState({});
  const [err, setErr] = useState('');
  const ym = st.ym || curYM();
  const rows = st.checked ? S.emps.filter((e) => empMatch(e, st) && S.empSal[e.empNo] && salMatch(e, st, true)) : [];
  const val = (no, k) => edits[ym]?.[no]?.[k] ?? absOf(ym, no)[k] ?? 0;
  const setVal = (no, k, v) => setEdits({ ...edits, [ym]: { ...(edits[ym] || {}), [no]: { ...(edits[ym]?.[no] || {}), [k]: Number(v) || 0 } } });
  const UK = curUnit() || 'All Units';
  const done = S.absent[ym]?._meta?.[UK];
  const submit = () => {
    const er = validateFields(ABS_FIELDS, form); if (er) { setErr(er); return; }
    const W = Object.fromEntries(rows.map((e) => [e.empNo, Object.fromEntries(LEAVES.map((k) => [k, val(e.empNo, k)]))]));
    mutate(() => {
      const a = { ...(S.absent[ym] || {}), ...W };
      a._meta = { ...(S.absent[ym]?._meta || {}), [UK]: { on: today(), by: U().name, refNo: form.refNo.trim(), refDoc: form.refDoc, remarks: form.remarks || '' } };
      S.absent[ym] = a;
      addNote(`Absenteeism/leave statement for ${fM(ym)} submitted (${rows.length} employees).`);
    });
    notify(`Absenteeism/Leave statement for ${fM(ym)} submitted successfully.`); setForm({}); setErr('');
  };
  const cell = (k) => [k, (e) => val(e.empNo, k), { node: (e) => <input type="number" min="0" max="30" className="wf-num" aria-label={`${k} days for ${e.name}`} value={val(e.empNo, k)} onChange={(ev) => setVal(e.empNo, k, ev.target.value)} /> }];
  return (
    <>
      <Group title="Absenteeism/Leave Statement" icon="calendar">
        <Note>Leave without pay (LWP) reduces earnings proportionately when payroll is processed.</Note>
        {done && <Alert>Statement for {fM(ym)} last submitted on {fD(done.on)} by {done.by} (Ref. {done.refNo}).</Alert>}
        <FilterBar defs={PDEF()} st={st} setSt={setSt} btn="Check" onGo={(x) => setSt({ ...x, checked: 1 })} />
      </Group>
      <Table title={`Absenteeism statement ${fM(ym)}`} rowKey="empNo" rows={rows} exportName={`Absenteeism_${ym}`} empty="No data available in table"
        cols={cols([['Employee Number', (e) => e.empNo], ['Employee Name', (e) => e.name], ['Office Type', (e) => e.offType], ['Office', (e) => e.offName], ['Grade', (e) => e.grade], ['Designation', (e) => e.desig, { wrap: 1 }], ['Section', (e) => e.section], ...LEAVES.map(cell)])} />
      {st.checked && (
        <Group title="Submit statement" icon="file">
          <FormErr msg={err} />
          <WfFields fields={ABS_FIELDS} rec={form} setRec={setForm} id="ab" />
          <Btns style={{ justifyContent: 'flex-end' }}><Btn onClick={() => nav('/dash')}>Cancel</Btn><Btn p onClick={submit}><Icon n="save" size={16} />Submit</Btn></Btns>
        </Group>
      )}
    </>
  );
}

/* ---------- Payroll Processing ---------- */
export function Processing() {
  const { mutate, notify } = useApp();
  const openSlip = useSlip();
  const [st, setSt] = useState({ ym: curYM(), payrollType: 'PT01', offName: '' });
  const run = S.runs[st.ym];
  const rows = runRowsFor(st);
  const go = (x) => {
    setSt(x);
    if (!x.payrollType) { notify('Select a Payroll Type Code', 'w'); return; }
    if (!x.ym) { notify('Select the payout month', 'w'); return; }
    if (S.runs[x.ym]?.status === 'Authorized') { notify(`${fM(x.ym)} payroll is already authorised and cannot be re-processed.`, 'bad'); return; }
    const nr = mutate(() => {
      const r = processRun(x.ym, { offType: x.offType, offName: x.offName, payrollType: x.payrollType, salTypes: x.salTypes });
      mergeRun(x.ym, r);
      const n = r.rows.filter((y) => y.status === 'Processed').length, s = r.rows.length - n;
      addNote(`Payroll for ${fM(x.ym)} processed for ${n} employee(s)${s ? `, ${s} held (stop payment)` : ''}.`);
      return { n, s, net: r.rows.reduce((a, y) => a + y.net, 0) };
    });
    notify(`Payroll processed for ${nr.n} employee(s)${nr.s ? `; ${nr.s} salary held due to stop payment` : ''}. Net payable ${rs(nr.net)}.`);
  };
  return (
    <>
      <Group title="Payroll Processing" icon="play">
        <Note>Process calculates earnings, deductions, TDS, PT, adhoc items, arrears and advance recoveries for every mapped employee; stopped salaries are held.</Note>
        {run && <Alert>{fM(st.ym)} payroll is <b>{run.status}</b> · last processed {fD(run.processedOn)}{run.authorizedOn ? ` · authorised ${fD(run.authorizedOn)}` : ''}.</Alert>}
        <FilterBar defs={PDEF()} st={st} setSt={setSt} btn="Process" onGo={go} />
      </Group>
      <Table title={`Payroll Processing ${fM(st.ym)}`} rowKey="empNo" rows={rows} cols={runCols(st.ym)} foot={rows.length ? runFoot(rows) : undefined} exportName={`Payroll_Processing_${st.ym}`} empty="No data available in table"
        actions={[{ l: 'Payslip', icon: 'eye', show: (r) => r.status !== 'Stopped', on: (r) => openSlip(r.empNo, st.ym) }]} />
    </>
  );
}

/* ---------- Payroll Processing Reconcile ---------- */
export function Reconcile() {
  const { notify } = useApp();
  const months = Object.keys(S.runs).sort();
  const [st, setSt] = useState(() => ({ cur: months[months.length - 1] || curYM(), prev: months[months.length - 2] || ymAdd(curYM(), -1) }));
  const [draft, setDraft] = useState(st);
  const A = S.runs[st.prev], B = S.runs[st.cur];
  const nos = uniq([...(A?.rows || []).map((r) => r.empNo), ...(B?.rows || []).map((r) => r.empNo)]).filter((n) => inUnit(emp(n)));
  const rows = st.go ? nos.map((n) => {
    const a = A?.rows.find((r) => r.empNo === n), b = B?.rows.find((r) => r.empNo === n); const pn = a?.net || 0, cn = b?.net || 0;
    const s = !b ? 'Not in current month' : !a ? 'New in current month' : b.status === 'Stopped' ? 'Stopped' : cn === pn ? 'No change' : 'Changed';
    return { empNo: n, pn, cn, d: cn - pn, s, reason: !a || !b ? '' : reasonOf(a, b) };
  }) : [];
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const opts = months.map((m) => <option key={m} value={m}>{fM(m)}</option>);
  return (
    <>
      <Group title="Payroll Processing Reconcile" icon="layers">
        <div className="grid c4 wf-grid">
          <div className="fld"><label htmlFor="rcCur">Current Month/Year</label><select id="rcCur" value={draft.cur} onChange={(e) => setDraft({ ...draft, cur: e.target.value })}><option value="">Select</option>{opts}</select></div>
          <div className="fld"><label htmlFor="rcPrev">Previous Month/Year<Req /></label><select id="rcPrev" value={draft.prev} onChange={(e) => setDraft({ ...draft, prev: e.target.value })}><option value="">Select</option>{opts}</select></div>
          <div className="fld wf-addbtn"><Btn p onClick={() => { if (!draft.cur || !draft.prev) { notify('Select both months', 'w'); return; } setSt({ ...draft, go: 1 }); }}>Get Results</Btn></div>
        </div>
      </Group>
      {st.go && <StatCards items={[{ l: `${fM(st.prev)} net`, v: rs(sum('pn')), icon: 'rupee' }, { l: `${fM(st.cur)} net`, v: rs(sum('cn')), icon: 'rupee' }, { l: 'Difference', v: rs(sum('d')), icon: 'layers' }, { l: 'Employees changed', v: rows.filter((r) => r.s !== 'No change').length, icon: 'users' }]} />}
      <Table title={`Payroll reconcile ${fM(st.prev)} vs ${fM(st.cur)}`} rowKey="empNo" rows={rows} exportName="Payroll_Reconcile" empty="No data available in table"
        cols={cols([['Office Type', (r) => E(r).offType], ['Office Name', (r) => E(r).offName], ['Category', (r) => E(r).cat], ['Designation', (r) => E(r).desig, { wrap: 1 }], ['Employee Number', (r) => r.empNo], ['Employee Name', (r) => E(r).name], ['Date Of Joining', (r) => fD(E(r).doj)], ['Previous Net Pay', (r) => r.pn, { num: 1 }], ['Current Net Pay', (r) => r.cn, { num: 1 }],
          ['Difference', (r) => r.d, { num: 1, node: (r) => <b className={r.d < 0 ? 'wf-bad' : r.d > 0 ? 'wf-good' : ''}>{r.d > 0 ? '+' : ''}{r.d.toLocaleString('en-IN')}</b> }], ['Reason', (r) => r.reason, { wrap: 1 }], ['Status', (r) => r.s, { node: (r) => chip(r.s) }]])} />
    </>
  );
}

/* ---------- Payroll Authorization ---------- */
export function Authorization() {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const [st, setSt] = useState({ ym: curYM(), payrollType: 'PT01' });
  const [sel, setSel] = useState([]);
  const [rem, setRem] = useState('');
  const rows = st.go ? runRowsFor(st).filter((r) => r.status !== 'Stopped') : [];
  const submit = () => {
    if (!sel.length) { notify('Select at least one employee', 'w'); return; }
    if (!rem.trim()) { notify('Remarks are required', 'w'); return; }
    const n = sel.length;
    mutate(() => {
      const run = S.runs[st.ym];
      run.rows.forEach((r) => { if (sel.includes(r.empNo)) { r.status = 'Authorized'; r.authRemarks = rem.trim(); } });
      if (run.rows.every((r) => r.status !== 'Processed')) { run.status = 'Authorized'; run.authorizedOn = nowStamp(); }
      addNote(`Payroll ${fM(st.ym)} authorised for ${n} employee(s) by ${U().name}.`);
    });
    notify(`Payroll authorised for ${n} employee(s). Salary slips are now available.`); setSel([]); setRem('');
  };
  return (
    <>
      <Group title="Payroll Authorization" icon="award">
        {st.go && !S.runs[st.ym] && <Alert k="err">Payroll for {fM(st.ym)} has not been processed yet. Run Payroll Processing first.</Alert>}
        <FilterBar defs={PDEF()} st={st} setSt={(x) => { setSt(x); setSel([]); }} onGo={(x) => { setSt({ ...x, go: 1 }); setSel([]); }} />
      </Group>
      <Table title={`Payroll Authorization ${fM(st.ym)}`} rowKey="empNo" rows={rows} cols={runCols(st.ym)} foot={rows.length ? runFoot(rows) : undefined} exportName={`Payroll_Authorization_${st.ym}`} empty="No data available in table"
        check selected={sel} onSelect={setSel} canCheck={(r) => r.status !== 'Authorized'} />
      {st.go && rows.length > 0 && (
        <Group title={`Authorise${sel.length ? ` · ${sel.length} employee(s) selected` : ''}`} icon="award">
          <div className="grid c3 wf-grid"><div className="fld span2"><label htmlFor="paRem">Remarks<Req /></label><input id="paRem" value={rem} placeholder="Remarks" onChange={(e) => setRem(e.target.value)} /></div></div>
          <Btns style={{ justifyContent: 'flex-end' }}><Btn onClick={() => nav('/dash')}>Cancel</Btn><Btn p onClick={submit}><Icon n="award" size={16} />Authorize</Btn></Btns>
        </Group>
      )}
    </>
  );
}
