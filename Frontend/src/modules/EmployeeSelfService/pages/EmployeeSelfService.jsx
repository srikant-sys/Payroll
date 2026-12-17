// Employee self service: the employee dashboard and "My income tax declaration".
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { Btn, Btns, Group, Icon, StatCards, Table } from '../../../shared/components/ui/ui.jsx';
import { statusChip } from '../../../shared/components/ui/Workflow.jsx';
import { Alert, Note, cols } from '../../../shared/components/ui/WfForm.jsx';
import { absOf, addNote, approved, emp, outstandingOf, U } from '../../../shared/utils/engine.js';
import { CFG, pendingFor } from '../../../shared/store/workflow.js';
import { S } from '../../../shared/store/state.js';
import { curYM, fM, fyOf, inr, monName, today } from '../../../shared/utils/format.js';
import { REG } from '../../../data/constants.js';

const me = () => emp(U().empNo) || emp('300310');
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Home() {
  const { db } = useApp();
  const nav = useNavigate();
  const e = me();
  const months = Object.keys(db.runs).sort();
  const last = months.map((m) => [m, db.runs[m].rows.find((r) => r.empNo === e.empNo && r.status === 'Authorized')]).filter((x) => x[1]).pop();
  const mine = pendingFor('Employee', e.empNo).map(([k, r]) => ({ k, r }))
    .concat(db.itDecl.filter((d) => d.empNo === e.empNo && d.status === 'Pending').map((d) => ({ k: 'itd', r: d })));
  const ym = curYM();
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const dim = new Date(y, m, 0).getDate();
  const td = Number(today().slice(8));
  const hol = { 25: 'Christmas' };
  const lv = absOf(ym, e.empNo);
  const fyGross = months.filter((k) => fyOf(k) === fyOf(ym)).map((k) => db.runs[k].rows.find((r) => r.empNo === e.empNo)).reduce((a, r) => a + (r?.gross || 0), 0);
  const outAdv = approved('advReq').filter((a) => a.empNo === e.empNo && db.advPaid[a.id] && !a.closed).reduce((s, a) => s + outstandingOf(a), 0);
  const cells = [];
  for (let i = 0; i < first; i += 1) cells.push(<div key={`o${i}`} className="o" />);
  for (let d = 1; d <= dim; d += 1) {
    const dow = new Date(y, m - 1, d).getDay();
    const tag = hol[d] ? <span className="hol">{hol[d]}</span> : dow === 0 || dow === 6 ? null : d < td ? (d % 11 === 0 && lv.EL ? <span className="lv">Leave</span> : <span className="pr">Present</span>) : null;
    cells.push(<div key={d} className={d === td ? 't' : ''}>{d}{tag}</div>);
  }
  const reqRows = mine.map(({ k, r }) => ({ id: `${k}-${r.id}`, k, r }));
  return (
    <>
      <StatCards items={[
        { v: last ? inr(last[1].net) : '—', l: `Last net pay${last ? ` · ${fM(last[0])}` : ''}` },
        { v: inr(fyGross), l: 'Gross earnings this FY' },
        { v: mine.length, l: 'My pending requests' },
        { v: inr(outAdv), l: 'Advance outstanding' },
      ]} />
      <div className="wf-two">
        <Group title="E-Notice" icon="bell">
          <ul className="wf-list">
            <li>Income tax declarations for FY {fyOf(ym)} close on 15/01/2027.</li>
            <li>DA revision arrears (Jul–Sep 2026) will be paid with December salary.</li>
            <li>Festival advance window open until 31/03/2027.</li>
            <li>Update bank details before the payroll cut-off date.</li>
          </ul>
        </Group>
        <Group title="My Pending Requests" icon="tasks">
          <Table plain rows={reqRows} empty="No pending requests"
            cols={cols([
              ['Request Id', (x) => x.r.id, { node: (x) => <Link to={x.k === 'itd' ? '/myItd' : `/m-${x.k}?view=${x.r.id}`}>{x.r.id}</Link> }],
              ['Request Name', (x) => (x.k === 'itd' ? 'Income Tax Declaration' : CFG[x.k].title)],
              ['Status', (x) => x.r.status, { node: (x) => statusChip(x.r.status) }],
            ])} />
          <Btns style={{ marginTop: 12 }}>
            <Btn p onClick={() => nav('/m-advReq?new=1')}>Apply for advance</Btn>
            <Btn s onClick={() => nav('/myItd')}>IT declaration</Btn>
            <Btn s onClick={() => nav('/slip')}>My payslip</Btn>
          </Btns>
        </Group>
      </div>
      <div className="wf-two">
        <Group title={`My Time · ${monName(ym)}`} icon="calendar">
          <div className="wf-cal">{DOW.map((d) => <div key={d} className="h">{d}</div>)}{cells}</div>
        </Group>
        <Group title="Upcoming Holiday" icon="calendar">
          <div className="wf-holiday">
            <div className="wf-holiday-d">25<br /><small>DEC</small></div>
            <div><b>Christmas</b><Note>Friday · Gazetted holiday</Note></div>
          </div>
          <h3 className="wf-subh">Attendance</h3>
          <Note>Last In/Out Time · 09:14 / 18:02 (dummy)</Note>
        </Group>
      </div>
    </>
  );
}

export function MyDeclaration() {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const e = me();
  const fy = fyOf(curYM());
  const ex = S.itDecl.find((d) => d.empNo === e.empNo && d.fy === fy);
  const lock = ex?.status === 'Approved';
  const items = [
    ...approved('chapVIA').filter((i) => i.fy === fy).map((i) => ({ sec: 'Chapter VI A', code: i.itemCode, desc: `${i.itemDesc} (${i.section})`, lim: i.itemLimit })),
    ...approved('sec10').filter((i) => i.fy === fy).map((i) => ({ sec: 'Section 10', code: i.itemCode, desc: i.itemDesc, lim: i.secLimit })),
    ...approved('sec24').filter((i) => i.fy === fy).map((i) => ({ sec: 'Section 24', code: i.itemCode, desc: i.itemDesc, lim: i.itemLimit })),
  ];
  const [W, setW] = useState(() => {
    const amt = {};
    (ex?.items || []).forEach((i) => { amt[i.code] = i.declared; });
    return { regime: ex?.regime || 'Old Regime', rent: ex?.rent || 0, amt };
  });
  const submit = () => {
    const list = [];
    for (const i of items) {
      const v = Number(W.amt[i.code] || 0);
      if (v > Number(i.lim)) { notify(`${i.code} exceeds the limit of ${inr(i.lim)}`, 'w'); return; }
      if (v > 0) list.push({ sec: i.sec, code: i.code, desc: i.desc, declared: v, approved: '', status: 'Pending' });
    }
    const id = mutate(() => {
      const cur = S.itDecl.find((d) => d.empNo === e.empNo && d.fy === fy);
      const rec = { id: cur?.id || `ITD${101 + S.itDecl.length}`, empNo: e.empNo, fy, regime: W.regime || 'Old Regime', rent: Number(W.rent || 0), items: list, status: 'Pending', submittedOn: today(), remarks: '' };
      if (cur) { Object.assign(cur, rec); delete cur.hraStatus; delete cur.hraApproved; } else S.itDecl.push(rec);
      addNote(`IT declaration ${rec.id} submitted by ${e.name}.`);
      return rec.id;
    });
    notify(`Declaration ${id} submitted for approval.`);
  };
  const rows = items.map((i) => ({ ...i, id: i.code }));
  return (
    <Group title={`My Income Tax Declaration · FY ${fy}`} icon="receipt">
      {ex && (
        <Alert k={ex.status === 'Approved' ? 'ok' : ex.status === 'Declined' ? 'err' : 'inf'}>
          Declaration {ex.id} is <b>{ex.status}</b>{ex.remarks ? ` · ${ex.remarks}` : ''}{ex.status === 'Pending' ? ' · you can still update it until it is approved.' : ''}
        </Alert>
      )}
      <div className="grid c3">
        <div className="fld"><label htmlFor="my-reg">Tax Regime</label><select id="my-reg" disabled={lock} value={W.regime} onChange={(ev) => setW({ ...W, regime: ev.target.value })}>{REG.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div className="fld"><label htmlFor="my-rent">Rent paid per month (for HRA)</label><input id="my-rent" type="number" readOnly={lock} value={W.rent} onChange={(ev) => setW({ ...W, rent: ev.target.value })} /></div>
      </div>
      <Note>Items come from the approved Chapter VI A, Section 10 and Section 24 masters for FY {fy}. Old Regime deductions are ignored under the New Regime.</Note>
      <Table plain rows={rows} empty="No declarable items for this year"
        cols={cols([
          ['Section', (i) => i.sec], ['Item Code', (i) => i.code], ['Description', (i) => i.desc, { wrap: 1 }],
          ['Limit', (i) => i.lim, { num: 1, node: (i) => (Number(i.lim) >= 99999999 ? 'No limit' : inr(i.lim)) }],
          ['Declared Amount', (i) => W.amt[i.code] || '', { noExport: 1, node: (i) => <input type="number" min="0" className="wf-num-in" aria-label={`Declared amount ${i.code}`} placeholder="0" readOnly={lock} value={W.amt[i.code] || ''} onChange={(ev) => setW({ ...W, amt: { ...W.amt, [i.code]: ev.target.value } })} /> }],
        ])} />
      <Btns style={{ justifyContent: 'flex-end' }}>
        <Btn onClick={() => nav('/s-home')}>Back</Btn>
        {!lock && <Btn p onClick={submit}><Icon n="save" size={16} />Submit Declaration</Btn>}
      </Btns>
    </Group>
  );
}
