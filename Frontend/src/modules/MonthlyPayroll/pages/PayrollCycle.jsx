// Monthly payroll run: unit-wise payroll cycles. Each cycle runs the 19 steps of shared/store/payrun.js in 8 phases.
//   /cycles            cycle list, with the create form for the initiator
//   /cycles?id=PC1001  one cycle: phase bar, step list, check log, details and the step actions
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../../shared/store/state.js';
import { IMPL, NST, PHASES, PRECHECK_END, STEPS, completeStep, cycRows, cycleStatus, findCycle, newCycle, runAllChecks, runStep } from '../../../shared/store/payrun.js';
import { U, UNITS, curUnit, emp, ptInfo, ptOpts, stOpts } from '../../../shared/utils/engine.js';
import { curYM, fD, fM, monName, num } from '../../../shared/utils/format.js';
import { Btn, Btns, Chip, Group, Icon, StatCards, Table } from '../../../shared/components/ui/ui.jsx';
import { Alert, DataGrid, FormErr, Note, Req, Tag, WfFields, cols } from '../../../shared/components/ui/WfForm.jsx';
import { HeroActions } from '../../../shared/components/ui/Workflow.jsx';
import { useSlip } from '../../../shared/components/ui/Payslip.jsx';
import { useBankReport } from '../../../shared/components/ui/BankReport.jsx';

const isDone = (s) => s.status === 'Done' || s.status === 'Warning';
const doneCount = (c) => c.steps.filter(isDone).length;
const curIdx = (c) => Math.min(c.cur, NST - 1);
const cycleChip = (s) => <Chip s={s} k={s === 'Closed' ? 'ok' : s === 'Authorized' ? 'i' : 'w'} />;
const approverText = (role) => (role === 'Approver' ? 'Competent Authority (Approver)' : role);

/* ---------- dashboard card ---------- */
export function CycleStatusCard() {
  const nav = useNavigate();
  const ym = curYM();
  return (
    <Group title={`Payroll cycle status · ${fM(ym)}`} icon="play" right={<Btn s onClick={() => nav('/cycles')}>Open cycles</Btn>}>
      <ul className="wf-list">
        {cycleStatus(ym).map(({ u, c, text }) => (
          <li key={u}>
            <span>{u}</span>
            {c ? <button type="button" className="linkbtn" onClick={() => nav(`/cycles?id=${c.id}`)}>{text}</button> : <small className="muted">{text}</small>}
          </li>
        ))}
      </ul>
    </Group>
  );
}

/* ---------- route ---------- */
export function Cycles() {
  const [sp] = useSearchParams();
  const id = sp.get('id');
  return id ? <CycleDetail key={id} id={id} /> : <CycleList />;
}

/* ---------- list + create ---------- */
function CreateCycle() {
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const [rec, setRec] = useState(() => ({ ym: curYM(), unit: curUnit() || '', payrollType: 'PT01', salTypes: ['IDA', 'CDA'] }));
  const [err, setErr] = useState('');
  const fields = [
    { k: 'unit', l: 'Unit', t: 'select', o: () => (curUnit() ? [curUnit()] : UNITS()), req: 1 },
    { k: 'ym', l: 'Payroll Month', t: 'month', req: 1 },
    { k: 'payrollType', l: 'Payroll Type', t: 'select', o: ptOpts, req: 1, on: (r) => { r.salTypes = (r.salTypes || []).filter((x) => stOpts({ payrollTypeCode: r.payrollType }).includes(x)); } },
    { k: 'salTypes', l: 'Salary Types', t: 'multi', o: (r) => stOpts({ payrollTypeCode: r.payrollType }), req: 1 },
    { k: 'cut', l: 'Cut Off Date', t: 'calc', v: (r) => fD(ptInfo(r.payrollType, r.ym || curYM()).cut) },
    { k: 'pay', l: 'Payout Date', t: 'calc', v: (r) => fD(ptInfo(r.payrollType, r.ym || curYM()).pay) },
  ];
  const create = () => {
    const required = fields.find((f) => f.req && (rec[f.k] === undefined || rec[f.k] === '' || (Array.isArray(rec[f.k]) && !rec[f.k].length)));
    if (required) { setErr(`${required.l} is required`); return; }
    if (S.cycles.some((c) => c.ym === rec.ym && c.unit === rec.unit && c.payrollType === rec.payrollType)) { setErr(`A ${rec.payrollType} cycle for ${rec.unit}, ${fM(rec.ym)} already exists`); return; }
    const run = S.runs[rec.ym];
    if (run && run.rows.some((r) => r.status === 'Authorized' && emp(r.empNo)?.offName === rec.unit && r.earn)) { setErr('Payroll for this unit and month is already authorised'); return; }
    const c = mutate(() => newCycle(rec.ym, rec.unit, rec.payrollType, rec.salTypes));
    notify(`Payroll cycle ${c.id} created. Next: run the attendance check.`);
    nav(`/cycles?id=${c.id}`);
  };
  return (
    <Group title="Create payroll cycle" icon="plus" right={<Tag>Unit-wise</Tag>}>
      <Note>One cycle per unit, month and payroll type. It runs {NST} steps in {PHASES.length} phases: {PHASES.join(' → ')}.</Note>
      <FormErr msg={err} />
      <WfFields fields={fields} rec={rec} setRec={(r) => { setRec(r); setErr(''); }} id="nc" />
      <Btns><Btn p onClick={create}>Create cycle</Btn></Btns>
    </Group>
  );
}

function CycleList() {
  const { db } = useApp();
  const nav = useNavigate();
  const [st, setSt] = useState({ ym: '', status: '' });
  const [draft, setDraft] = useState(st);
  const unit = curUnit();
  const canCreate = U().role === 'Initiator';
  const rows = db.cycles.filter((c) => (!unit || c.unit === unit) && (!st.ym || c.ym === st.ym) && (!st.status || c.status === st.status));
  const list = cols([
    ['Cycle ID', (c) => c.id, { node: (c) => <b>{c.id}</b> }],
    ['Payroll Month', (c) => fM(c.ym)],
    ['Unit', (c) => c.unit],
    ['Payroll Type', (c) => c.payrollType],
    ['Salary Types', (c) => c.salTypes.join(', ')],
    ['Current Step', (c) => (c.status === 'Closed' ? '—' : `${curIdx(c) + 1}. ${STEPS[curIdx(c)].t}`), { wrap: 1 }],
    ['Phase', (c) => (c.status === 'Closed' ? 'Complete' : PHASES[STEPS[curIdx(c)].ph])],
    ['Progress', (c) => `${doneCount(c)}/${NST}`, { noExport: 1, node: (c) => <div className="cy-prog" title={`${doneCount(c)}/${NST}`}><i style={{ width: `${Math.round(doneCount(c) / NST * 100)}%` }} /></div> }],
    ['Net Pay', (c) => num(cycRows(c).reduce((a, r) => a + (r.net || 0), 0)), { num: 1 }],
    ['Status', (c) => c.status, { node: (c) => cycleChip(c.status) }],
    ['Created By', (c) => c.createdBy],
  ]);
  return (
    <>
      {canCreate && <CreateCycle />}
      <Group title={`Payroll cycles${unit ? ` · ${unit}` : ''}`} icon="layers">
        <div className="grid c4 wf-grid wf-filter">
          <div className="fld"><label htmlFor="cyYm">Payroll Month</label><input id="cyYm" type="month" value={draft.ym} onChange={(e) => setDraft({ ...draft, ym: e.target.value })} /></div>
          <div className="fld"><label htmlFor="cySt">Status</label><select id="cySt" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}><option value="">All</option>{['In Progress', 'Authorized', 'Closed'].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div className="fld wf-addbtn"><div className="btns" style={{ margin: 0 }}><Btn p onClick={() => setSt(draft)}>Get Results</Btn><Btn s onClick={() => { const z = { ym: '', status: '' }; setDraft(z); setSt(z); }}>Clear</Btn></div></div>
        </div>
        <Table title="Payroll cycles" cols={list} rows={rows} rowKey="id" exportName="payroll-cycles" actions={[{ l: 'Open', icon: 'eye', on: (c) => nav(`/cycles?id=${c.id}`) }]} empty="No payroll cycles found" />
      </Group>
    </>
  );
}

/* ---------- one cycle ---------- */
const CK = { pass: 'p', warn: 'w', fail: 'x' };
const CheckIcon = ({ k }) => <b className={`cy-ck ${CK[k]}`} aria-label={k}>{k === 'pass' ? '✓' : k === 'warn' ? '!' : '✕'}</b>;

function StepView({ view, nav, onSlip }) {
  if (view.links) return <Btns>{view.links.map(([to, l]) => <Btn s key={to} onClick={() => nav(to)}><Icon n="file" size={15} /> {l}</Btn>)}</Btns>;
  return (
    <>
      {view.title && <h4 className="cy-h4">{view.title}</h4>}
      <DataGrid h={view.h} rows={view.rows} onSlip={onSlip} nav={nav} empty={view.empty} />
    </>
  );
}

function CycleDetail({ id }) {
  const { db, mutate, notify } = useApp();
  const nav = useNavigate();
  const openSlip = useSlip();
  const openBank = useBankReport();
  const [cv, setCv] = useState(null);
  const [busy, setBusy] = useState('');
  const [rem, setRem] = useState('');
  const [remErr, setRemErr] = useState(false);
  const c = db.cycles.find((x) => x.id === id);
  if (!c) return <Group title="Not found" icon="alert"><p>Cycle {id} not found.</p><Btns><Btn p onClick={() => nav('/cycles')}>Back to cycles</Btn></Btns></Group>;
  if (curUnit() && c.unit !== curUnit()) return <Group title="Not in your unit" icon="alert"><p>{c.id} belongs to {c.unit}. Change the unit in the header to open it.</p><Btns><Btn p onClick={() => nav('/cycles')}>Back to cycles</Btn></Btns></Group>;

  const u = U();
  const curI = curIdx(c);
  const i = cv !== null && cv <= curI ? cv : curI;
  const s = STEPS[i], st = c.steps[i], im = IMPL[s.k], r = st.result;
  const live = c.status !== 'Closed' && i === c.cur && u.role !== 'Employee';
  const roleOK = !im.role || u.role === im.role;
  const done = doneCount(c);
  const fail = r && r.checks.some((x) => x[0] === 'fail');
  const warn = r && r.checks.some((x) => x[0] === 'warn');
  const needRem = warn || s.k === 'auth';
  const canRunAll = live && u.role === 'Initiator' && c.cur <= PRECHECK_END;
  const pi = ptInfo(c.payrollType, c.ym);
  const stepLabel = st.status === 'Done' ? 'Done' : st.status === 'Warning' ? 'Done with warnings' : st.status === 'Run' ? 'Checked – awaiting completion' : 'Pending';
  const go = (k) => { setCv(k); setRem(''); setRemErr(false); };

  const later = (label, fn) => { setBusy(label); setTimeout(() => { setBusy(''); fn(); }, 450); };
  const run = () => later('run', () => { mutate(() => runStep(id, i)); setCv(i); });
  const runAll = () => later('all', () => {
    const { n, stop } = mutate(() => runAllChecks(id));
    notify(`${n} step(s) completed automatically.${stop ? ` Stopped at “${stop}” – it needs your attention.` : ' All pre-payroll checks passed – ready to process.'}`, stop ? 'w' : 'ok');
    go(null);
  });
  const act = (a) => {
    if (a.bank) { openBank(a.bank(c)); return; }
    const msg = mutate(() => {
      const d = findCycle(id);
      const m = a.fn(d);
      if (!a.keep && !a.reset && d.steps[i]?.status === 'Run' && STEPS[d.cur]?.k === s.k) runStep(id, i);
      return m;
    });
    if (msg) notify(msg);
    if (a.reset) go(null);
  };
  const complete = () => {
    const text = rem.trim();
    if (needRem && !text) { setRemErr(true); notify('Enter remarks to continue', 'w'); return; }
    const w = mutate(() => completeStep(id, i, text));
    notify(`${s.t} ${w ? 'completed with warnings' : 'completed'}.${s.k === 'close' ? ' Cycle closed and payslips published.' : STEPS[i + 1] ? ` Next: ${STEPS[i + 1].t}` : ''}`);
    go(null);
  };
  const view = r || !live ? im.view(c) : null;

  return (
    <>
      <HeroActions>
        <Btn s onClick={() => nav('/cycles')}><Icon n="back" size={15} /> Cycles</Btn>
      </HeroActions>
      <Group title={`${c.id} · ${c.unit} · ${monName(c.ym)}`} icon="play" right={<span className="cy-head-r">{canRunAll && <Btn s disabled={!!busy} onClick={runAll}>{busy === 'all' ? 'Running…' : 'Run all pending checks'}</Btn>}{cycleChip(c.status)}</span>}>
        <div className="grid c4 wf-grid">
          {[['Payroll Type', c.payrollType], ['Salary Types', c.salTypes.join(', ')], ['Cut Off Date', fD(pi.cut)], ['Payout Date', fD(pi.pay)]].map(([l, v]) => (
            <div className="fld" key={l}><label>{l}</label><input readOnly tabIndex={-1} value={v} /></div>
          ))}
        </div>
        <div className="cy-phbar">
          {PHASES.map((p, k) => {
            const idx = STEPS.map((x, j) => (x.ph === k ? j : -1)).filter((j) => j >= 0);
            const d = idx.filter((j) => isDone(c.steps[j])).length;
            const cls = d === idx.length ? 'd' : idx.includes(curI) && c.status !== 'Closed' ? 'c' : '';
            return <div key={p} className={cls} title={`${p}: ${d}/${idx.length}`}><i style={{ width: `${d / idx.length * 100}%` }} /><span>{p}</span></div>;
          })}
        </div>
        <Note>{done} of {NST} steps complete ({Math.round(done / NST * 100)}%) · created by {c.createdBy} on {fD(c.createdOn)}</Note>
      </Group>

      <div className="cy-wrap">
        <section className="hrms-card cy-side">
          <ol className="cy-steps">
            {PHASES.map((p, k) => [
              <li key={`ph${k}`} className="phh">{p}</li>,
              ...STEPS.map((x, j) => (x.ph !== k ? null : (
                <li key={x.k} className={`${c.steps[j].status} ${j === i ? 'cur' : ''}`}>
                  <button type="button" disabled={j > curI} onClick={() => go(j)} aria-current={j === i ? 'step' : undefined}>
                    <b>{c.steps[j].status === 'Done' ? '✓' : c.steps[j].status === 'Warning' ? '!' : j + 1}</b>
                    <span>{x.t}<small>{c.steps[j].status === 'Pending' ? (j === c.cur && c.status !== 'Closed' ? 'Current step' : 'Pending') : c.steps[j].status === 'Run' ? 'Checked – complete it' : c.steps[j].summary || ''}</small></span>
                  </button>
                </li>
              ))),
            ])}
          </ol>
        </section>

        <section className="hrms-card cy-step" key={i}>
          <div className="cy-step-h">
            <div><Tag>{PHASES[s.ph]} · step {i + 1} of {NST}</Tag><h2>{s.t}</h2></div>
            <Chip s={stepLabel} k={st.status === 'Done' ? 'ok' : st.status === 'Warning' ? 'w' : st.status === 'Run' ? 'i' : ''} />
          </div>
          <Note>{s.d}</Note>

          {!r ? (
            <>
              <div className="cy-does"><b>This step will:</b><ul>{im.does.map((x) => <li key={x}>{x}</li>)}</ul></div>
              {live && (roleOK
                ? <Btns><Btn p disabled={!!busy} onClick={run}>{busy === 'run' ? 'Running…' : im.btn || 'Run check'}</Btn></Btns>
                : <Alert k="inf">This step needs the {approverText(im.role)}. Switch the role from the user menu.</Alert>)}
              {!live && i > c.cur && <Note>Complete the earlier steps first.</Note>}
            </>
          ) : (
            <>
              <div className="cy-log">
                <div className="lh"><b>Check log</b><small className="muted">Run {fD(r.at) || 'during monthly run'}{r.by ? ` by ${r.by}` : ''}</small></div>
                {r.checks.map((x, k) => <div className="ln" key={k}><CheckIcon k={x[0]} /><div><b>{x[1]}</b>{x[2] && <small>{x[2]}</small>}</div></div>)}
              </div>
              {r.kpis.length > 0 && <div className="cy-kpis"><StatCards items={r.kpis.map(([l, v]) => ({ l, v: String(v) }))} /></div>}
            </>
          )}

          {view && <><h4 className="cy-h4">Details</h4><StepView view={view} nav={nav} onSlip={openSlip} /></>}

          {isDone(st) && <div className="cy-hint">Completed by <b>{st.by}</b> on {fD(st.at)} · {st.summary || ''}{st.remarks ? ` · Remarks: ${st.remarks}` : ''}</div>}

          {live && r && st.status === 'Run' && (
            <>
              {(im.acts || []).length > 0 && <Btns>{im.acts.map((a) => <Btn key={a.id} p={a.cls !== 'gh'} s={a.cls === 'gh'} onClick={() => act(a)}>{a.l}</Btn>)}</Btns>}
              {fail && <Alert k="err">A check failed. Fix the problem and run the check again.</Alert>}
              {roleOK ? (
                <>
                  {needRem && (
                    <div className={`fld full cy-rem ${remErr ? 'has-err' : ''}`}>
                      <label htmlFor="stRem">{s.k === 'auth' ? 'Authorisation remarks' : 'Warnings found – remarks required to proceed'}<Req /></label>
                      <input id="stRem" placeholder="Remarks" value={rem} onChange={(e) => { setRem(e.target.value); setRemErr(false); }} />
                    </div>
                  )}
                  <Btns>
                    <Btn s disabled={!!busy} onClick={run}>{busy === 'run' ? 'Running…' : 'Run again'}</Btn>
                    <Btn p disabled={fail || !!busy} onClick={complete}>{s.k === 'auth' ? 'Authorize payroll' : s.k === 'close' ? 'Complete & close cycle' : warn ? 'Proceed with warnings' : 'Mark complete & continue'}</Btn>
                  </Btns>
                </>
              ) : <Alert k="inf">Only the {approverText(im.role)} can complete this step.</Alert>}
            </>
          )}

          {!live && r && (im.acts || []).some((a) => a.keep) && <Btns>{im.acts.filter((a) => a.keep).map((a) => <Btn s key={a.id} onClick={() => act(a)}>{a.l}</Btn>)}</Btns>}

          <div className="cy-nav">
            <Btn s disabled={i === 0} onClick={() => go(Math.max(0, i - 1))}>← Previous step</Btn>
            <Btn s disabled={i >= curI} onClick={() => go(Math.min(curI, i + 1))}>Next step →</Btn>
          </div>
        </section>
      </div>
    </>
  );
}
