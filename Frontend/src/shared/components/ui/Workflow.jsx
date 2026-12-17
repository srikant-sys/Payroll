// Generic maker → reviewer → approver screen used by every payroll master and transaction (shared/store/workflow.js).
// One route per module (/m-<key>); the view is chosen by query parameters:
//   (none) | ?tab=rev | ?tab=app   landing: requests, reviewer landing, approver landing
//   ?new=1 | ?edit=ID              request form (location.state.prefill pre-fills a new request)
//   ?view=ID | ?review=ID | ?approve=ID   detail with the reviewer / approver action box
//   ?history=ID | ?hv=ID&i=N       action history and one history entry (snapshot)
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../store/state.js';
import { CFG, canEdit, dispVal, inbox, recUnits, statusOrder, validateFields, submitRecord, actRecord } from '../../store/workflow.js';
import { U, curUnit, arrearRows, uniq } from '../../utils/engine.js';
import { clone, fD, rs } from '../../utils/format.js';
import { Btn, Btns, Chip, DocLink, Group, Icon, Table, Tabs, c as col } from './ui.jsx';
import { Alert, BulkUpload, FilterBar, FormErr, LinesEditor, LinesTable, Note, Tag, WfFields, Req } from './WfForm.jsx';

// Puts page actions in the navy header band (AppLayout's #hero-slot).
export function HeroActions({ children }) {
  const [el, setEl] = useState(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the header slot exists only after AppLayout has mounted
  useEffect(() => { setEl(document.getElementById('hero-slot')); }, []);
  return el ? createPortal(children, el) : null;
}

// eslint-disable-next-line react-refresh/only-export-components -- small render helper shared with the module pages
export const statusChip = (s) => <Chip s={s} k={s === 'Approved' ? 'ok' : s === 'Rejected' ? 'b' : s === 'Draft' ? '' : s === 'Pending Approval' ? 'i' : 'w'} />;

export default function WorkflowScreen({ k, Form }) {
  const [sp] = useSearchParams();
  const c = CFG[k];
  if (sp.get('new') || sp.get('edit')) return Form ? <Form id={sp.get('edit') || ''} /> : <RequestForm k={k} id={sp.get('edit') || ''} />;
  if (sp.get('view')) return <Detail k={k} id={sp.get('view')} mode="v" />;
  if (sp.get('review')) return <Detail k={k} id={sp.get('review')} mode="r" />;
  if (sp.get('approve')) return <Detail k={k} id={sp.get('approve')} mode="a" />;
  if (sp.get('history')) return <History k={k} id={sp.get('history')} />;
  if (sp.get('hv')) return <HistoryView k={k} id={sp.get('hv')} i={Number(sp.get('i'))} />;
  const u = U();
  const mode = sp.get('tab') || ({ Reviewer: 'rev', Approver: 'app' }[u.role]) || 'init';
  return <Landing k={k} c={c} mode={mode} />;
}

/* ---------- landing ---------- */
function Landing({ k, c, mode }) {
  const nav = useNavigate();
  const u = U();
  const [fs, setFs] = useState({});
  const go = (q) => nav(`/m-${k}${q}`);
  const nR = inbox(k, 'rev').length, nA = inbox(k, 'app').length;
  const fcols = (c.filters || []).map((x) => c.fields.find((f) => f.k === x)).filter(Boolean);
  const rows = inbox(k, mode).filter((r) => fcols.every((f) => !fs[f.k] || String(r[f.k]) === fs[f.k]) && (!fs.status || r.status === fs.status));
  const defs = [...fcols.map((f) => ({ k: f.k, l: f.l, o: () => uniq((S.data[k] || []).map((r) => r[f.k])).sort() })), ...(mode === 'init' ? [{ k: 'status', l: 'Status', o: () => statusOrder }] : [])];
  const vcols = c.cols ? c.cols : c.fields.filter((f) => f.col).map((f) => [f.l, (r) => dispVal(f, r[f.k], r), { kind: f.t === 'file' ? 'doc' : undefined }]);
  const tcols = [
    col('id', 'Request ID', { r: (r) => <b>{r.id}</b> }),
    ...(c.unitwise ? [col('unit', 'Unit', { get: (r) => recUnits(r).join(', ') })] : []),
    ...vcols.map(([l, get, o = {}], i) => col(`v${i}`, l, { get: (r) => String(get(r) ?? ''), r: o.kind === 'doc' ? (r) => <DocLink name={get(r)} label="📎" /> : o.kind === 'badgeIf' ? (r) => { const t = get(r); return t === '—' ? '—' : <Chip s={t} k={t.startsWith('Paid') ? 'ok' : 'i'} />; } : undefined })),
    col('version', 'Version'),
    col('status', 'Status', { r: (r) => statusChip(r.status) }),
  ];
  const canAdd = mode === 'init' && (u.role === 'Initiator' || (c.ess && u.role === 'Employee'));
  const actions = [
    { l: 'View', icon: 'eye', on: (r) => go(`?view=${r.id}`) },
    { l: 'Edit', icon: 'edit', show: (r) => mode === 'init' && canEdit(c, r), on: (r) => go(`?edit=${r.id}`) },
    { l: 'Review', icon: 'review', show: () => mode === 'rev' && u.role === 'Reviewer', on: (r) => go(`?review=${r.id}`) },
    { l: 'Approve', icon: 'award', show: () => mode === 'app' && u.role === 'Approver', on: (r) => go(`?approve=${r.id}`) },
  ];
  const tabs = [['init', c.ess && u.role === 'Employee' ? 'My Requests' : 'Requests'], ...(u.role !== 'Employee' ? [['rev', `Reviewer Landing (${nR})`], ['app', `Approver Landing (${nA})`]] : [])];
  return (
    <>
      {canAdd && <HeroActions><Btn p onClick={() => go('?new=1')}><Icon n="plus" size={16} />{c.ess ? 'New ' : 'Add '}{c.title}</Btn></HeroActions>}
      <Group title={`${c.title} · ${mode === 'rev' ? 'Reviewer Landing' : mode === 'app' ? 'Approver Landing' : 'Landing'}`} icon="layers" right={<Tag>{c.unitwise ? `Unit-wise · ${curUnit() || 'All Units'}` : 'Corporate master · applies to all units'}</Tag>}>
        <Tabs tabs={tabs.map(([, l]) => [l, null])} active={tabs.findIndex((t) => t[0] === mode)} onChange={(i) => go(tabs[i][0] === 'init' ? '?tab=init' : `?tab=${tabs[i][0]}`)} />
        {mode === 'rev' && u.role !== 'Reviewer' && <Alert>You are acting as <b>{u.label}</b>. Switch the role from the user menu to <b>Manager · Reviewer</b> to review these requests.</Alert>}
        {mode === 'app' && u.role !== 'Approver' && <Alert>You are acting as <b>{u.label}</b>. Switch the role from the user menu to <b>Competent Authority · Approver</b> to approve these requests.</Alert>}
        {defs.length > 0 && <FilterBar key={mode} defs={defs} st={fs} setSt={setFs} extra={<Btn onClick={() => setFs({})}>Clear</Btn>} />}
      </Group>
      <Table rows={rows} cols={tcols} actions={actions} exportName={c.title.replace(/\W+/g, '_')} empty="No data available in table" />
    </>
  );
}

/* ---------- request form ---------- */
function RequestForm({ k, id }) {
  const c = CFG[k];
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const editing = !!id;
  const src = id ? (S.data[k] || []).find((r) => r.id === id) : null;
  const [rec, setRec] = useState(() => {
    if (src) return clone(src);
    const r = { lines: [], ...(loc.state?.prefill || {}) };
    c.fields.forEach((f) => { if (r[f.k] === undefined && f.def) r[f.k] = f.def; });
    if (c.onNew && !loc.state?.prefill) c.onNew(r);
    return r;
  });
  const [err, setErr] = useState('');
  if (id && !src) return <Alert k="err">Record not found.</Alert>;
  const before = c.fields.filter((f) => !f.after && f.t !== 'bulk'), after = c.fields.filter((f) => f.after);
  const submit = (mode) => {
    if (mode !== 'draft') {
      const er = validateFields(c.fields, rec) || (c.lines && c.lines.req && !(rec.lines || []).length ? `Add at least one line to ${c.lines.title}` : '') || (c.validate && c.validate(rec));
      if (er) { setErr(er); window.scrollTo?.(0, 0); return; }
    }
    const newId = mutate(() => submitRecord(k, rec, editing, mode));
    notify(mode === 'draft' ? `${c.title} ${newId} saved as draft.` : `${c.title} request ${newId} has been submitted and sent to the Reviewer.`);
    nav(`/m-${k}`);
  };
  return (
    <>
      <Group title={`${editing ? 'Edit ' : ''}${c.title} Request`} icon="edit">
        <FormErr msg={err} />
        <WfFields fields={before} rec={rec} setRec={setRec} editing={editing}>
          {editing && <div className="fld"><label>Request ID</label><input readOnly value={rec.id} /></div>}
          {c.fields.some((f) => f.t === 'bulk') && <BulkUpload rec={rec} setRec={setRec} />}
        </WfFields>
      </Group>
      {c.lines && <LinesEditor cfg={c.lines} rec={rec} setRec={setRec} onError={setErr} />}
      {after.length > 0 && <Group title="Reference" icon="file"><WfFields fields={after} rec={rec} setRec={setRec} editing={editing} /></Group>}
      {c.extra === 'arrearRows' && (rec.lines || []).length > 0 && <ArrearRows r={rec} />}
      <Btns style={{ justifyContent: 'flex-end' }}>
        <Btn onClick={() => nav(`/m-${k}`)}>Cancel</Btn>
        {c.draft && <Btn onClick={() => submit('draft')}>Save as Draft</Btn>}
        <Btn p onClick={() => submit('submit')}><Icon n="save" size={16} />{editing ? 'Update' : 'Submit'}</Btn>
      </Btns>
    </>
  );
}

function ArrearRows({ r }) {
  const rows = arrearRows(r).map((x, i) => ({ ...x, _i: i }));
  return (
    <Table title="Employee-wise arrear (computed at 3% of basic per month per paycode)" plain rowKey="_i" rows={rows} cols={[col('empNo', 'Employee Number'), col('name', 'Employee Name'), col('on', 'Arrear On Paycode'), col('by', 'Pay By Paycode'), col('months', 'Months'), col('amt', 'Amount Payable', { get: (x) => x.amt, r: (x) => rs(x.amt) })]} />
  );
}

/* ---------- detail / review / approve ---------- */
export function RecordDetail({ c, r }) {
  const fs = c.fields.filter((f) => f.k && f.t !== 'empcard' && f.t !== 'bulk' && !(f.hide && f.hide(r)));
  const kv = [['Request ID', r.id], ['Status', statusChip(r.status || '')], ['Version', r.version], ...fs.map((f) => [f.l, f.t === 'file' ? (r[f.k] ? <DocLink name={r[f.k]} id={r[`${f.k}DocId`]} /> : '—') : (String(dispVal(f, r[f.k], r) ?? '') || '—')])];
  return (
    <>
      {r.empNo && c.ess && <div className="wf-kv">{[['Employee Number', r.empNo], ['Employee Name', r.empName], ['Designation', r.desig], ['Section', r.section], ['CPF Number', r.cpf]].map(([l, v]) => <div key={l}><span>{l}</span><b>{v || '—'}</b></div>)}</div>}
      <div className="wf-kv">{kv.map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}</div>
      {c.lines && (r.lines || []).length > 0 && <><h4 className="wf-subh">{c.lines.title}</h4><LinesTable cfg={c.lines} lines={r.lines} /></>}
      {c.extra === 'arrearRows' && <ArrearRows r={r} />}
    </>
  );
}

function Detail({ k, id, mode }) {
  const c = CFG[k];
  const { mutate, notify } = useApp();
  const nav = useNavigate();
  const u = U();
  const r = (S.data[k] || []).find((x) => x.id === id);
  const [rem, setRem] = useState('');
  const [docs, setDocs] = useState([]);
  const [dName, setDName] = useState('');
  const [dFile, setDFile] = useState('');
  if (!r) return <Alert k="err">Record not found.</Alert>;
  const title = mode === 'r' ? `Review ${c.title}` : mode === 'a' ? `Approve ${c.title}` : `${c.title} · View`;
  const allowed = (mode === 'r' && u.role === 'Reviewer' && r.status === 'Pending Review') || (mode === 'a' && u.role === 'Approver' && r.status === 'Pending Approval');
  const act = (action, msg) => {
    if (!rem.trim()) { notify('Remarks are required', 'bad'); return; }
    mutate(() => actRecord(k, r.id, action, rem.trim(), docs));
    notify(msg);
    nav(`/m-${k}?tab=${mode === 'r' ? 'rev' : 'app'}`);
  };
  const addDoc = () => { if (!dName.trim() || !dFile) { notify('Enter a document name and upload a file', 'w'); return; } setDocs([...docs, { name: dName.trim(), file: dFile, by: u.name }]); setDName(''); setDFile(''); };
  return (
    <>
      <Group title={title} icon="clipboard" right={<Btn onClick={() => nav(`/m-${k}?history=${r.id}`)}><Icon n="clock" size={15} />View Action History</Btn>}>
        <RecordDetail c={c} r={r} />
        {(r.docs || []).length > 0 && <><h4 className="wf-subh">Documents added during workflow</h4><Table plain rows={r.docs.map((d, i) => ({ ...d, _i: i }))} rowKey="_i" cols={[col('name', 'Document Name'), col('file', 'Supportive Document', { r: (d) => <DocLink name={d.file} /> }), col('by', 'Added By')]} /></>}
      </Group>
      {mode !== 'v' && !allowed && <Alert>This request is no longer awaiting your action, or your current role cannot act on it.</Alert>}
      {allowed && (
        <Group title={`${mode === 'r' ? 'Reviewer' : 'Approver'} action`} icon="review">
          <div className="grid c3 wf-grid">
            <div className="fld full"><label htmlFor="actRem">{mode === 'r' ? 'Reviewer' : 'Approver'} Remarks<Req /></label><textarea id="actRem" value={rem} placeholder="Enter remarks" onChange={(e) => setRem(e.target.value)} /></div>
            <div className="fld"><label>Document Name</label><input value={dName} placeholder="Enter document name" onChange={(e) => setDName(e.target.value)} /></div>
            <div className="fld"><label>Supportive Document</label><label className="drop"><input type="file" hidden onChange={(e) => setDFile(e.target.files?.[0]?.name || '')} />{dFile ? `📎 ${dFile}` : 'Upload document'}</label></div>
            <div className="fld wf-addbtn"><Btn onClick={addDoc}><Icon n="plus" size={15} />Add</Btn></div>
          </div>
          {docs.length > 0 && <Table plain rows={docs.map((d, i) => ({ ...d, _i: i }))} rowKey="_i" cols={[col('name', 'Document Name'), col('file', 'Supportive Document')]} actions={[{ l: 'Remove', icon: 'trash', d: 1, on: (d) => setDocs(docs.filter((_, j) => j !== d._i)) }]} />}
        </Group>
      )}
      <Btns style={{ justifyContent: 'flex-end' }}>
        {!allowed && <Btn onClick={() => nav(-1)}><Icon n="back" size={15} />Back</Btn>}
        {allowed && mode === 'r' && <><Btn onClick={() => nav(`/m-${k}?tab=rev`)}>Cancel</Btn><Btn className="wf-amber" onClick={() => act('Reverted', `${c.title} ${r.id} reverted to the Initiator.`)}>Revert</Btn><Btn p onClick={() => act('Reviewed', `${c.title} ${r.id} reviewed and forwarded to the Approver.`)}>Review</Btn></>}
        {allowed && mode === 'a' && <><Btn onClick={() => nav(`/m-${k}?tab=app`)}>Cancel</Btn><Btn d onClick={() => act('Rejected', `${c.title} ${r.id} has been rejected and returned to the Initiator.`)}>Reject</Btn><Btn p onClick={() => act('Approved', `${c.title} ${r.id} has been approved successfully.`)}>Approve</Btn></>}
      </Btns>
    </>
  );
}

/* ---------- action history ---------- */
function History({ k, id }) {
  const c = CFG[k];
  const nav = useNavigate();
  const r = (S.data[k] || []).find((x) => x.id === id);
  const [f, setF] = useState({});
  const [draft, setDraft] = useState({});
  if (!r) return <Alert k="err">Record not found.</Alert>;
  let h = r.history.map((x, i) => ({ ...x, i }));
  if (f.ver) h = h.filter((x) => String(x.version) === f.ver);
  if (f.from) h = h.filter((x) => x.date.slice(0, 10) >= f.from);
  if (f.to) h = h.filter((x) => x.date.slice(0, 10) <= f.to);
  if (!f.ver && !f.from && !f.to && ['Pending Review', 'Pending Approval'].includes(r.status)) {
    const rv = r.status === 'Pending Review';
    h.push({ i: -1, date: '', version: r.version, action: r.status, emp: 'N/A', desig: rv ? 'Assistant General Manager (Personnel)' : 'General Manager (Personnel)', div: 'Personnel', authority: rv ? 'Reviewer' : 'Approver', remarks: 'N/A' });
  }
  return (
    <>
      <Group title={`Action History · ${r.id}`} icon="clock">
        <div className="grid c4 wf-grid">
          <div className="fld"><label>Version</label><select value={draft.ver || ''} onChange={(e) => setDraft({ ...draft, ver: e.target.value })}><option value="">All</option>{uniq(r.history.map((x) => String(x.version))).map((v) => <option key={v}>{v}</option>)}</select></div>
          <div className="fld"><label>From Date</label><input type="date" value={draft.from || ''} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></div>
          <div className="fld"><label>To Date</label><input type="date" value={draft.to || ''} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></div>
          <div className="fld wf-addbtn"><Btn p onClick={() => setF(draft)}>Get Results</Btn></div>
        </div>
      </Group>
      <Table rows={h} rowKey={(x) => `${x.i}`} exportName={`${c.title}_${r.id}_history`} cols={[col('date', 'Date Of Action', { get: (x) => (x.date ? fD(x.date) : '') }), col('version', 'Version'), col('action', 'Action Taken'), col('emp', 'Employee Name'), col('desig', 'Designation'), col('div', 'Division'), col('authority', 'Authority'), col('remarks', 'Remarks', { wrap: 1 })]}
        actions={[{ l: 'View', icon: 'eye', show: (x) => x.i >= 0, on: (x) => nav(`/m-${k}?hv=${r.id}&i=${x.i}`) }]} />
      <Btns style={{ justifyContent: 'flex-end' }}><Btn onClick={() => nav(-1)}>Close</Btn></Btns>
    </>
  );
}

function HistoryView({ k, id, i }) {
  const c = CFG[k];
  const nav = useNavigate();
  const r = (S.data[k] || []).find((x) => x.id === id);
  const h = r?.history[i];
  if (!h) return <Alert k="err">History entry not found.</Alert>;
  return (
    <>
      <Group title="Action History View" icon="clock">
        <div className="wf-kv">{[['Division', h.div], ['Designation', h.desig], ['Authority', h.authority], ['Employee Name', h.emp], ['Version', h.version], ['Date Of Action', fD(h.date)]].map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}</div>
      </Group>
      <Group title="Record as it was at this action" icon="file">
        <RecordDetail c={c} r={{ ...h.snap, status: h.snap.status || r.status }} />
        <Note><b>Remarks:</b> {h.remarks}</Note>
      </Group>
      <Btns style={{ justifyContent: 'flex-end' }}><Btn p onClick={() => nav(-1)}><Icon n="back" size={15} />Back</Btn></Btns>
    </>
  );
}
