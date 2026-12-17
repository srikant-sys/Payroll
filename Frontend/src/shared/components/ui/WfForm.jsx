// Form, filter and table building blocks for the payroll screens, drawn with the HRMS kit classes (.grid, .fld,
// hrms-card, hrms-table). Field definitions follow shared/store/workflow.js:
// { k, l, t: text|number|date|month|textarea|select|multi|file|radio|check|calc|empcard|bulk, o, req, ro, lock,
//   dis(r), hide(r), on(r), def, full, half, ph, v(r) } and { sep: 'Title' } for a section break.
import { useState } from 'react';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../store/state.js';
import { optList, dispVal, validateFields } from '../../store/workflow.js';
import { approved, emp } from '../../utils/engine.js';
import { clone, fD, rs } from '../../utils/format.js';
import { newDocId, saveDoc } from '../../utils/docs.js';
import { Btn, Chip, DocLink, Icon, Table, c as col } from './ui.jsx';

const opt = (o) => (typeof o === 'object' ? o : { v: o, l: o });
export const Req = () => <b className="req">*</b>;

/* ---------- one field ---------- */
export function WfField({ f, rec, onSet, editing, parent, id }) {
  if (f.sep !== undefined) return <div className="fld full wf-sep">{f.sep && <b>{f.sep}</b>}</div>;
  if (f.hide && f.hide(rec)) return null;
  const v = rec[f.k] ?? '';
  const dis = !!(f.ro || (f.dis && f.dis(rec)) || (editing && f.lock));
  const fid = `${id || 'wf'}-${f.k}`;
  const cls = `fld ${f.full ? 'full' : f.half ? 'span2' : ''}`;
  const label = <label htmlFor={fid}>{f.l}{f.req && !f.ro && <Req />}</label>;
  switch (f.t) {
    case 'calc': return <div className={cls}>{label}<input id={fid} readOnly tabIndex={-1} value={String(f.v ? f.v(rec) : v)} /></div>;
    case 'number': case 'text': case 'date': case 'month':
      return <div className={cls}>{label}<input id={fid} type={f.t} value={v} readOnly={dis} placeholder={f.ph || (f.t === 'text' ? `Enter ${f.l.toLowerCase()}` : '')} onChange={(e) => onSet(f, e.target.value)} /></div>;
    case 'textarea': return <div className={cls}>{label}<textarea id={fid} value={v} disabled={dis} placeholder={`Enter ${f.l.toLowerCase()}`} onChange={(e) => onSet(f, e.target.value)} /></div>;
    case 'select': {
      const o = optList(f, rec, parent).map(opt);
      return <div className={cls}>{label}<select id={fid} value={v} disabled={dis} onChange={(e) => onSet(f, e.target.value)}><option value="">Select</option>{o.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}{v !== '' && !o.some((x) => String(x.v) === String(v)) && <option value={v}>{v}</option>}</select></div>;
    }
    case 'multi': {
      const o = optList(f, rec, parent); const a = Array.isArray(v) ? v : [];
      return <div className={cls}>{label}<div className="wf-chips">{o.length ? o.map((x) => <label key={x}><input type="checkbox" disabled={dis} checked={a.includes(x)} onChange={(e) => onSet(f, e.target.checked ? [...a, x] : a.filter((y) => y !== x))} />{x}</label>) : <small>No approved options</small>}</div></div>;
    }
    case 'file':
      return (
        <div className={cls}>{label}
          <div className="drop-row">
            <label className="drop"><input type="file" hidden disabled={dis} onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; const docId = newDocId(); saveDoc(docId, file); onSet(f, file.name, { [`${f.k}DocId`]: docId }); }} />{v ? `📎 ${v}` : 'Upload document'}</label>
            {v && <DocLink name={v} id={rec[`${f.k}DocId`]} label="View" />}
          </div>
        </div>
      );
    case 'radio': return <div className={cls}>{label}<div className="radios">{optList(f, rec).map((x) => <label key={x}><input type="radio" name={fid} checked={v === x} disabled={dis} onChange={() => onSet(f, x)} /> {x}</label>)}</div></div>;
    case 'check': return <div className={`${cls} fchk`}><label className="chk"><input type="checkbox" checked={!!v} disabled={dis} onChange={(e) => onSet(f, e.target.checked)} /> {f.l}{f.req && <Req />}</label></div>;
    case 'empcard': return <EmpCard empNo={rec.empNo} />;
    default: return null;
  }
}

/* ---------- a set of fields bound to one record ---------- */
// setRec receives a new record; each field's on(r) runs on that copy (dependent fields, defaults).
export function WfFields({ fields, rec, setRec, editing, parent, id, cols = 3, children }) {
  const onSet = (f, v, extra) => { const r = { ...rec, [f.k]: v, ...(extra || {}) }; if (f.on) f.on(r); setRec(r); };
  return <div className={`grid c${cols} wf-grid`}>{fields.map((f, i) => <WfField key={f.k || `sep${i}`} f={f} rec={rec} onSet={onSet} editing={editing} parent={parent} id={id} />)}{children}</div>;
}

export function EmpCard({ empNo }) {
  const e = emp(empNo); if (!e) return null; const m = S.empSal[e.empNo];
  const items = [['Employee Number', e.empNo], ['Employee Name', e.name], ['Division', e.div], ['Section', e.section], ['Designation', e.desig], ['Date Of Joining', fD(e.doj)], ['Date Of Retirement', fD(e.dor)], ['CPF Number', e.cpf], ['Salary Type', m?.salaryType || 'Unmapped'], ['Basic Salary', rs(e.basic)], ['Bank Account Number', e.bank || '—']];
  return <div className="fld full"><div className="grid c3 wf-grid">{items.map(([l, x]) => <div className="fld" key={l}><label>{l}</label><input readOnly tabIndex={-1} value={x} /></div>)}</div></div>;
}

export const FormErr = ({ msg }) => (msg ? <div className="wf-alert err" role="alert"><b>Error!</b> {msg}</div> : null);
export const Alert = ({ k = 'inf', children }) => <div className={`wf-alert ${k}`}>{children}</div>;
export const Note = ({ children }) => <p className="wf-note">{children}</p>;
export const Tag = ({ children, gov }) => <span className={`wf-tag ${gov ? 'gov' : ''}`}>{children}</span>;

/* ---------- detail lines (structure paycodes, adhoc lines, arrear paycodes) ---------- */
export function LinesEditor({ cfg, rec, setRec, onError }) {
  const [line, setLine] = useState({});
  const add = () => {
    const er = validateFields(cfg.fields, line) || (cfg.validate && cfg.validate(line));
    if (er) { onError(er); return; }
    if (cfg.uniq && (rec.lines || []).some((l) => l[cfg.uniq] === line[cfg.uniq])) { onError('This paycode is already added'); return; }
    setRec({ ...rec, lines: [...(rec.lines || []), clone(line)] }); setLine({}); onError('');
  };
  const remove = (i) => setRec({ ...rec, lines: rec.lines.filter((_, j) => j !== i) });
  return (
    <section className="grp hrms-card wf-lines">
      <div className="grp-h hrms-section-head"><span className="grp-ico hrms-icon-box"><Icon n="list" size={16} /></span><h3 className="hrms-section-title">{cfg.title}</h3></div>
      <WfFields fields={cfg.fields} rec={line} setRec={setLine} parent={rec} id="ln" cols={4}>
        <div className="fld wf-addbtn"><Btn p onClick={add}><Icon n="plus" size={15} />Add</Btn></div>
      </WfFields>
      <LinesTable cfg={cfg} lines={rec.lines || []} onRemove={remove} />
    </section>
  );
}
export function LinesTable({ cfg, lines, onRemove }) {
  const rows = lines.map((l, i) => ({ ...l, _i: i }));
  const cols = cfg.fields.map((f) => col(f.k, f.l, { get: (l) => String(dispVal(f, l[f.k], l) ?? '') }));
  return <Table plain rows={rows} rowKey="_i" cols={cols} empty="No lines added yet" actions={onRemove ? [{ l: 'Remove', icon: 'trash', d: 1, on: (l) => onRemove(l._i) }] : undefined} />;
}

/* ---------- adhoc bulk upload (CSV) ---------- */
export function BulkUpload({ rec, setRec }) {
  const { notify, show } = useApp();
  const onFile = (file) => {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const rows = String(rd.result).trim().split(/\r?\n/).slice(1); let n = 0, bad = 0; const add = [];
      rows.forEach((t) => {
        const [empNo, paycode, from, to, value, remarks] = t.split(',').map((s) => s.trim());
        const e = emp(empNo), p = approved('paycode').find((x) => x.paycode === paycode);
        if (!e || !p || !from) { bad += 1; return; }
        add.push({ empNo, empName: e.name, salaryType: S.empSal[empNo]?.salaryType || 'Unmapped', paycode, pcName: p.name, compType: p.compType, from, to: to || from, value, remarks: remarks || 'Bulk upload' }); n += 1;
      });
      setRec({ ...rec, lines: [...(rec.lines || []), ...add] });
      notify(`${n} line(s) added from CSV${bad ? `, ${bad} skipped (unknown employee or paycode)` : ''}`, bad ? 'w' : 'ok');
    };
    rd.readAsText(file);
  };
  const template = () => show('Adhoc bulk upload template', <><p className="lead">Save as CSV with this header, one line per employee:</p><pre className="wf-pre">{'empNo,paycode,from,to,value,remarks\n300458,130,2026-12,2026-12,2500,Overtime Dec\n300548,118,2026-12,2027-01,300,Washing allowance'}</pre></>);
  return (
    <div className="fld">
      <label>Bulk Upload (CSV)</label>
      <label className="drop"><input type="file" accept=".csv,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />adhoc-lines.csv · Upload</label>
      <small><button type="button" className="linkbtn" onClick={template}>Download template</button></small>
    </div>
  );
}

/* ---------- filter bar ---------- */
// defs: { k, l, o(st) } select · { t: 'month' } · { t: 'ro', v(st) } read-only · { t: 'multi', o(st) } check boxes.
// Changing office type, payroll type or month applies at once (live); other filters apply on the button.
export function FilterBar({ defs, st, setSt, onGo, btn = 'Get Results', extra }) {
  const [draft, setDraft] = useState(st);
  const set = (k, v) => {
    const nx = { ...draft, [k]: v };
    if (k === 'offType') nx.offName = '';
    setDraft(nx);
    if (['offType', 'payrollType', 'ym'].includes(k)) setSt({ ...st, ...nx, ...(k === 'offType' ? { offName: '' } : {}) });
  };
  return (
    <div className="grid c4 wf-grid wf-filter">
      {defs.map((d) => {
        const v = draft[d.k] ?? '';
        if (d.t === 'month') return <div className="fld" key={d.k}><label>{d.l}</label><input type="month" value={v} onChange={(e) => set(d.k, e.target.value)} /></div>;
        if (d.t === 'ro') return <div className="fld" key={d.k}><label>{d.l}</label><input readOnly tabIndex={-1} value={d.v(draft)} /></div>;
        if (d.t === 'multi') { const a = Array.isArray(v) ? v : []; return <div className="fld" key={d.k}><label>{d.l}</label><div className="wf-chips">{d.o(draft).map((x) => <label key={x}><input type="checkbox" checked={a.includes(x)} onChange={(e) => set(d.k, e.target.checked ? [...a, x] : a.filter((y) => y !== x))} />{x}</label>)}</div></div>; }
        return <div className="fld" key={d.k}><label>{d.l}</label><select value={v} onChange={(e) => set(d.k, e.target.value)}><option value="">{d.ph || 'All'}</option>{d.o(draft).map(opt).map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select></div>;
      })}
      <div className="fld wf-addbtn"><div className="btns" style={{ margin: 0 }}><Btn p onClick={() => { setSt({ ...st, ...draft }); onGo?.({ ...st, ...draft }); }}>{btn}</Btn>{extra}</div></div>
    </div>
  );
}

/* ---------- tables ---------- */
// Wireframe-style column list → HRMS Table columns. Each column: [label, value(row), { num, node(row), noExport }].
// value() is used for search, sort and export; node() (optional) is what the cell shows.
// eslint-disable-next-line react-refresh/only-export-components -- column helper kept next to the table pieces it feeds
export function cols(list) {
  return list.map(([l, get, o = {}], i) => col(`c${i}`, l, { get: (r) => { const v = get(r); return v == null ? '' : v; }, r: o.node ? (r) => o.node(r) : undefined, n: o.num, noExport: o.noExport, wrap: o.wrap }));
}
// A tagged cell from the cycle step views (see shared/store/payrun.js).
export function Cell({ v, onSlip, nav }) {
  if (v == null || v === '') return '';
  if (typeof v !== 'object') return String(v);
  if (v.chip !== undefined) return <>{<Chip s={String(v.chip)} k={v.k} />}{v.after || ''}</>;
  if (v.b !== undefined) return <b>{v.b}</b>;
  if (v.s !== undefined) return <><s>{v.s}</s>{v.after || ''}</>;
  if (v.slip) return <button type="button" className="ico wf-ico" title="Payslip" aria-label="Payslip" onClick={() => onSlip?.(...v.slip)}><Icon n="eye" size={15} /></button>;
  if (v.to) return <button type="button" className="linkbtn" onClick={() => nav?.(v.to)}>{v.l}</button>;
  return '';
}
const cellText = (v) => (v == null ? '' : typeof v !== 'object' ? String(v) : v.chip ?? v.b ?? v.s ?? v.l ?? '');
export function DataGrid({ h, rows, onSlip, nav, empty = 'No data available in table', plain = true, exportName }) {
  const data = rows.map((r, i) => ({ _i: i, r }));
  const cs = h.map((l, i) => col(`h${i}`, l || ' ', { get: (x) => cellText(x.r[i]), r: (x) => <Cell v={x.r[i]} onSlip={onSlip} nav={nav} />, noExport: !l }));
  return <Table plain={plain} rows={data} rowKey="_i" cols={cs} empty={empty} exportName={exportName} />;
}
