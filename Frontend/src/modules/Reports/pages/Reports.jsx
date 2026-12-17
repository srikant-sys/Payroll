// Reports: the Reports Hub (category cards, search, report runner at ?r=<id>) and the Salary Slip screen.
// The registry lives in shared/store/runReport.jsx; statutory forms are drawn by StatutoryForms.jsx.
import { useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../../shared/store/state.js';
import { Q_OPTS, RCAT, REPORTS, reportById } from '../../../shared/store/runReport.jsx';
import { curUnit, emp, empOpts, fyOpts, inUnit, lastRunYm, U, uEmps, UNITS } from '../../../shared/utils/engine.js';
import { curYM, fM, fyOf, ymDiff } from '../../../shared/utils/format.js';
import { printElement } from '../../../shared/utils/pdf.js';
import { Btn, Group, Icon, Table } from '../../../shared/components/ui/ui.jsx';
import { Alert, FilterBar, Note, Req, Tag, cols } from '../../../shared/components/ui/WfForm.jsx';
import { PayslipPanel } from '../../../shared/components/ui/Payslip.jsx';
import { CompSheet, Form12BA, Form12BB, Form16A, Form16AVendor, Form16B, Form3A } from './StatutoryForms.jsx';

// Report doc key → statutory form, given the report filters P ({ emp, fy, q, ven }).
const FORMS = {
  f16a: (P) => <Form16A no={P.emp} fy={P.fy} />,
  f16b: (P) => <Form16B no={P.emp} fy={P.fy} />,
  f16av: (P) => <Form16AVendor vid={P.ven} fy={P.fy} q={Number(P.q)} />,
  f12ba: (P) => <Form12BA no={P.emp} fy={P.fy} />,
  f12bb: (P) => <Form12BB no={P.emp} fy={P.fy} />,
  itcomp: (P) => <CompSheet no={P.emp} fy={P.fy} />,
  f3a: (P) => <Form3A no={P.emp} fy={P.fy} />,
};

// Filters and hub choices are kept while the app is open, as in the wireframe.
const PF = { cat: 'all', q: '' };
const remember = (k, v) => { PF[k] = v; };
const isEss = () => U().role === 'Employee';
const visibleReports = () => REPORTS.filter((r) => !isEss() || r.ess);

/* ---------- hub ---------- */
export function ReportsHub() {
  const [sp] = useSearchParams();
  useApp();
  const id = sp.get('r');
  if (id) return <ReportRunner key={id} id={id} />;
  return <Hub />;
}

function Hub() {
  const nav = useNavigate();
  const [cat, setCat] = useState(PF.cat);
  const [q, setQ] = useState(PF.q);
  const L = visibleReports();
  const ql = q.toLowerCase();
  const list = L.filter((r) => (cat === 'all' || r.cat === cat) && (!ql || `${r.n} ${r.d}`.toLowerCase().includes(ql)));
  const pick = (k) => { remember('cat', k); setCat(k); };
  return (
    <div className="wf-reports">
      <p className="wf-note">Every report runs on processed payroll for {curUnit() || 'all units'} – choose filters, generate, then download PDF, export Excel or print.</p>
      <div className="wf-rcards">
        {Object.entries(RCAT).map(([k, c]) => (
          <button type="button" key={k} className={`wf-rc wf-rc-${k} ${cat === k ? 'on' : ''}`} aria-pressed={cat === k} onClick={() => pick(k)}>
            <span className="wf-ri"><Icon n={c.icon} size={22} /></span>
            <span className="wf-rt"><b>{k === 'all' ? L.length : L.filter((r) => r.cat === k).length}</b><strong>{c.l}</strong><span>{c.sub(L)}</span></span>
          </button>
        ))}
      </div>
      <Group title={RCAT[cat].l} icon="file" right={<input className="wf-rsearch" placeholder="Search reports" aria-label="Search reports" value={q} onChange={(e) => { remember('q', e.target.value); setQ(e.target.value); }} />}>
        {list.length ? (
          <div className="wf-rlist">
            {list.map((r) => (
              <div className="wf-ritem" key={r.id}>
                <h4>{r.n}</h4>
                <p>{r.d}</p>
                <div className="wf-rtags">{r.gov && <Tag gov>Govt format</Tag>}<Tag>{r.f}</Tag>{(r.p || []).some((p) => p.k === 'unit') && <Tag>Unit-wise</Tag>}</div>
                <div><Btn p onClick={() => nav(r.go || `/rpts?r=${r.id}`)}>Generate</Btn></div>
              </div>
            ))}
          </div>
        ) : <Note>No reports match.</Note>}
      </Group>
    </div>
  );
}

/* ---------- report runner ---------- */
const initFilters = () => {
  const last = lastRunYm(); const fy = fyOf(last);
  return { unit: curUnit(), ym: last, fy, q: String(Math.floor(ymDiff(`${fy.slice(0, 4)}-04`, last) / 3) + 1), emp: isEss() ? U().empNo : '', ven: '', go: 0 };
};

function ReportRunner({ id }) {
  const { show } = useApp();
  const nav = useNavigate();
  const r = reportById(id);
  const ess = isEss(); const u = U();
  const [P, setP] = useState(() => ({ ...initFilters(), ...(PF[`r_${id}`] || {}) }));
  const docRef = useRef(null);
  // The unit in the header and the employee's own number always win.
  const F = { ...P, ...(curUnit() ? { unit: curUnit() } : {}), ...(ess ? { emp: u.empNo } : {}) };
  const save = (nx) => { remember(`r_${id}`, nx); setP(nx); };
  const defs = (r?.p || []).map((p) => {
    switch (p.t) {
      case 'unit': return curUnit() ? { k: 'unitRo', l: 'Unit', t: 'ro', v: () => curUnit() } : { k: 'unit', l: 'Unit', o: () => UNITS(), ph: 'All Units' };
      case 'month': return { k: 'ym', l: p.l, t: 'month' };
      case 'fy': return { k: 'fy', l: p.l, o: () => fyOpts(), ph: 'Select' };
      case 'q': return { k: 'q', l: p.l, o: () => Q_OPTS, ph: 'Select' };
      case 'emp': return ess ? { k: 'empRo', l: p.l, t: 'ro', v: () => `${u.empNo} · ${u.name}` } : { k: 'emp', l: p.l, o: (st) => uEmps(st.unit).filter(inUnit).map((e) => ({ v: e.empNo, l: `${e.empNo} · ${e.name}` })), ph: 'Select' };
      case 'ven': return { k: 'ven', l: p.l, o: (st) => (S.vendors || []).filter((v) => !st.unit || v.unit === st.unit).map((v) => ({ v: v.id, l: `${v.name} (${v.sec})` })), ph: 'Select' };
      default: return null;
    }
  }).filter(Boolean);

  if (!r || (ess && !r.ess)) return <Hub />;
  if (r.go) return <Navigate to={r.go} replace />;

  const generate = (st) => {
    const nx = { ...P, ...st, go: 1 };
    // An employee or deductee from another unit is cleared when the unit changes.
    if (!ess && nx.emp && !uEmps(curUnit() || nx.unit).some((e) => e.empNo === nx.emp)) nx.emp = '';
    if (nx.ven && !(S.vendors || []).some((v) => v.id === nx.ven && (!(curUnit() || nx.unit) || v.unit === (curUnit() || nx.unit)))) nx.ven = '';
    save(nx);
  };
  const has = (k) => (r.p || []).some((p) => p.k === k);
  const need = F.go ? (r.p || []).find((p) => ['emp', 'ven', 'fy', 'q'].includes(p.t) && !F[p.k]) : null;
  let out = null;
  if (F.go && need) out = <Alert k="inf">Select {need.l} and generate.</Alert>;
  else if (F.go && r.doc) {
    out = (
      <>
        <div className="btns no-print" style={{ justifyContent: 'flex-start' }}><Btn p onClick={() => printElement(docRef.current, `${r.n} ${F.emp || F.ven}`)}><Icon n="print" size={16} />Download PDF / Print</Btn></div>
        <div className="wf-doc-wrap" ref={docRef}>{FORMS[r.doc](F)}</div>
      </>
    );
  } else if (F.go) {
    const T = r.run(F);
    const data = T.rows.map((x, i) => ({ _i: i, x }));
    const cs = cols(T.cols.map(([l, get, o = {}]) => [l, (w) => get(w.x), { ...o, node: o.node ? (w) => o.node(w.x) : undefined }]));
    const title = `${r.n} · ${F.unit || 'All Units'}${F.ym && has('ym') ? ` · ${fM(F.ym)}` : ''}${F.fy && has('fy') ? ` · FY ${F.fy}` : ''}`;
    out = (
      <>
        {T.text && <div className="btns" style={{ justifyContent: 'flex-start' }}><Btn onClick={() => show('ECR upload file (#~# separated)', <textarea className="wf-pre" readOnly rows={14} value={T.text(T.rows)} />, { wide: true })}>View ECR upload text</Btn></div>}
        <Table title={title} rows={data} rowKey="_i" cols={cs} foot={T.foot ? T.foot(T.rows) : undefined} exportName={`${r.id}-${F.ym || F.fy || ''}`} empty="No data for the selected filters" />
      </>
    );
  }
  return (
    <div className="wf-reports">
      <Group title={r.n} icon="file" right={<Btn s onClick={() => nav('/rpts')}><Icon n="back" size={15} />Back</Btn>}>
        <p className="wf-note">{r.d} {r.gov && <Tag gov>Govt format</Tag>}<Tag>{r.f}</Tag></p>
        <FilterBar defs={defs} st={F} setSt={(st) => save({ ...P, ...st })} onGo={generate} btn="Generate" />
      </Group>
      {out && <div className="wf-rout">{out}</div>}
    </div>
  );
}

/* ---------- salary slip ---------- */
export function SalarySlip() {
  useApp();
  const u = U(); const ess = isEss();
  const [st, setSt] = useState(() => PF.sl || { ym: Object.keys(S.runs).sort().pop() || curYM(), empNo: emp(u.empNo) ? u.empNo : '300310', go: 0 });
  const [draft, setDraft] = useState(st);
  const [err, setErr] = useState('');
  const empNo = ess ? u.empNo : st.empNo;
  const r = st.go ? S.runs[st.ym]?.rows.find((x) => x.empNo === empNo) : null;
  const ok = r && r.earn && (r.status === 'Authorized' || !ess);
  const go = () => {
    const nx = { ...draft, empNo: ess ? u.empNo : draft.empNo, go: 1 };
    if (!nx.ym || !nx.empNo) { setErr('Select month and employee'); return; }
    setErr(''); remember('sl', nx); setSt(nx);
  };
  const why = () => {
    if (r && r.status === 'Stopped') return `Salary for ${fM(st.ym)} is on hold (stop payment).`;
    if (r && r.status === 'Processed') return `Payroll for ${fM(st.ym)} is processed but not yet authorised.`;
    return `Payroll for ${fM(st.ym)} has not been processed for this employee. Processed months: ${Object.keys(S.runs).sort().map(fM).join(', ') || 'none'}.`;
  };
  return (
    <div className="wf-reports">
      <Group title="Generate Payslip" icon="file">
        <div className="grid c4 wf-grid wf-filter">
          <div className="fld"><label htmlFor="slYm">Select Month-Year<Req /></label><input id="slYm" type="month" value={draft.ym} onChange={(e) => setDraft({ ...draft, ym: e.target.value })} /></div>
          {!ess && (
            <div className="fld"><label htmlFor="slEmp">Employee</label>
              <select id="slEmp" value={draft.empNo} onChange={(e) => setDraft({ ...draft, empNo: e.target.value })}><option value="">Select</option>{empOpts().map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
            </div>
          )}
          <div className="fld wf-addbtn"><div className="btns" style={{ margin: 0 }}><Btn p onClick={go}>Get Results</Btn></div></div>
        </div>
        {err && <Alert k="err">{err}</Alert>}
      </Group>
      {st.go ? (ok ? <PayslipPanel empNo={empNo} ym={st.ym} s={r} /> : <Alert k="err">{why()}</Alert>) : null}
    </div>
  );
}
