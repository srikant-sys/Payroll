// Shared UI kit: form fields with validation, data table, tabs, dialog and small display pieces.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { createPortal } from 'react-dom';
import { inScope } from '../../utils/engine.js';
import { dmy, inr, isYm, num, empLabel, stamp, titleCase } from '../../utils/format.js';
import { downloadCsv, downloadXls, parseCsv } from '../../utils/export.js';
import { tableToPdf } from '../../utils/pdf.js';
import { newDocId, saveDoc, viewDoc } from '../../utils/docs.js';

/* ---------- display ---------- */
const KIND = { Approved: 'ok', Active: 'ok', Done: 'ok', Computed: 'ok', Sanctioned: 'ok', Released: 'ok', Validated: 'ok', Paid: 'ok', Invoiced: 'ok', Posted: 'ok', Closed: 'ok', Authorised: 'ok', Ready: 'ok',
  Pending: 'w', Warning: 'w', Submitted: 'w', Inactive: 'w', 'In progress': 'w', Stopped: 'w', Draft: '', Held: 'w', Reverted: 'w', 'CPF pending': 'w', 'With reviewer': 'w',
  Rejected: 'b', Error: 'b', Declined: 'b', Failed: 'b', Cancelled: 'b', Reviewed: 'i', Initialised: 'i', Relieved: 'i', 'Partly approved': 'i' };
// Status pill = HRMS StatusBadge (shared/components/ui/StatusBadge.jsx): same classes and the same leading icon —
// clock for pending states, tick for approved/done, cross for rejected; neutral (Draft …) has no icon.
const STATUS_CLS = { ok: 'hrms-status-approved', w: 'hrms-status-pending', b: 'hrms-status-rejected', i: 'hrms-status-manager-approved' };
const StatusIcon = ({ k }) => {
  const d = k === 'ok' ? 'M5.3 8.2l1.8 1.8 3.6-3.8' : k === 'b' ? 'M6 6l4 4M10 6l-4 4' : k === 'w' || k === 'i' ? 'M8 4.6V8l2.4 1.4' : null;
  if (!d) return null;
  return (
    <svg className="hrms-status-icon" viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.4" />
      <path d={d} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
export const Chip = ({ s, k, children }) => {
  const kind = k ?? KIND[s] ?? '';
  return <span className={`hrms-status ${STATUS_CLS[kind] || 'hrms-status-draft'} hrms-status-sm`}><StatusIcon k={kind} />{children ?? s}</span>;
};
// Callouts (info / warning notes) are switched off everywhere. To bring them back, restore the line below.
// export const Callout = ({ k, children }) => <div className={`callout ${k || ''}`}>{children}</div>;
export const Callout = () => null;
// Summary figures on a screen, drawn as HRMS KPI tiles (icon chosen from the label).
export const Kpis = ({ items }) => <StatCards items={items.map(([v, l, sub]) => ({ v, l, sub }))} />;
export const Sum = ({ items }) => <div className="sum">{items.map(([l, v], i) => <div key={i}>{l}<b>{v}</b></div>)}</div>;
// Title Case for plain-text children of buttons and similar labels; icons and other JSX pass through.
export const tcNode = (n) => (typeof n === 'string' ? titleCase(n) : Array.isArray(n) ? n.map(tcNode) : n);
export const Btns = ({ children, style }) => <div className="btns" style={style}>{children}</div>;
// Buttons carry the HRMS button classes: p = hrms-btn-primary, s / plain = hrms-btn-secondary, d = danger.
export const Btn = ({ p, d, s, className = '', children, ...rest }) => <button type="button" className={`btn ${p ? 'p hrms-btn-primary' : d ? 'd' : 'hrms-btn-secondary'} ${s ? 's' : ''} ${className}`} {...rest}>{tcNode(children)}</button>;

export function Tabs({ tabs, active, onChange }) {
  const [own, setOwn] = useState(0);
  const cur = active ?? own;
  const set = onChange ?? setOwn;
  // HRMS tabs (HrmsTabs): white pill row, active tab tinted.
  return (
    <>
      <div className="hrms-tabs">
        <div className="hrms-tabs-row" role="tablist">
          {tabs.map(([label], i) => <button key={label} type="button" role="tab" className={`hrms-tab ${i === cur ? 'hrms-tab--active' : ''}`} aria-selected={i === cur} onClick={() => set(i)}>{titleCase(label)}</button>)}
        </div>
      </div>
      <div role="tabpanel" className="hrms-tabpanel">{tabs[cur]?.[1]}</div>
    </>
  );
}

/* ---------- icons ---------- */
// Small stroke icons (24 × 24) used by the landing page, component cards and form modals. Colour follows currentColor.
const ICONS = {
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  award: 'M12 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.2 13.9 7 23l5-3 5 3-1.2-9.1',
  review: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  ban: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4.9 4.9l14.2 14.2',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  edit:'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.4 2.6a2.1 2.1 0 1 1 3 3L12 15l-4 1 1-4z',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  calPlus: 'M8 2v4M16 2v4M3 10h18M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8M16 19h6M19 16v6',
  wallet: 'M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3M21 11h-5a2 2 0 0 0 0 4h5v-4z',
  minus: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 12h8',
  receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2zM8 8h8M8 12h8M8 16h5',
  fx: 'M5 20c2 0 3-1 3.5-3L11 5c.5-2 1.5-3 3.5-3M7 11h7M14 13l6 6M20 13l-6 6',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  rupee: 'M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10',
  tasks: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v0a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2zM9 12l2 2 4-4',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  plus: 'M12 5v14M5 12h14',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  chevDown: 'M6 9l6 6 6-6',
  chevRight: 'M9 6l6 6-6 6',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  refresh: 'M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5',
  palette: 'M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.4 3.4A1.6 1.6 0 0 1 12 22zM7.5 11.5h.01M10.5 7.5h.01M15.5 7.5h.01',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  building: 'M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  back: 'M19 12H5M12 19l-7-7 7-7',
  save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8',
  x: 'M18 6 6 18M6 6l12 12',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  layers: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  briefcase: 'M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  play: 'M5 3l14 9-14 9V3z',
  text: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  tag: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01',
  check: 'M20 6 9 17l-5-5',
  checkCircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 12l3 3 5-6',
  xCircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM15 9l-6 6M9 9l6 6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8M8 9h2',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  clipboard: 'M9 4H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M9 4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zM9 12h6M9 16h4',
  print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  piggy: 'M19 9c-.5-2.5-3-5-7-5-4.4 0-8 2.7-8 6.5 0 2 1 3.7 2.5 4.9V19h3v-2h5v2h3v-3.2c1-.7 1.8-1.7 2.2-2.8H22v-4zM16 10h.01',
};
// Stat cards = HRMS KpiCard / KpiGrid (shared/components/ui/KpiCard.jsx): tinted icon column, label above the
// count. Each item is { v, l, sub, icon, tone, on, onClick }. Payroll tones map onto the HRMS KPI tones
// (brand / ok / wa / da / sl); as in HRMS, the sub line and chip are the tile's tooltip and screen-reader text.
const TONES = ['blue', 'green', 'amber', 'purple', 'red', 'teal'];
const KPI_TONE = { blue: 'brand', teal: 'brand', green: 'ok', amber: 'wa', red: 'da', purple: 'sl' };
const kpiValue = (v) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('en-IN') : (v ?? '—'));
export const guessIcon = (l) => {
  const s = String(l).toLowerCase();
  if (/employee|labour|member|people|headcount|staff/.test(s)) return 'users';
  if (/error|exception|fail|reject|stop|held|cancel/.test(s)) return 'alert';
  if (/pending|waiting|due|process|open/.test(s)) return 'clock';
  if (/approved|done|complete|posted|paid|closed|validated|ready/.test(s)) return 'checkCircle';
  if (/loan|advance|saving/.test(s)) return 'piggy';
  if (/tax|tds/.test(s)) return 'receipt';
  if (/₹|pay|net|gross|amount|cost|wage|salary|lakh|crore|balance|interest/.test(s)) return 'rupee';
  if (/report|slip|file|document/.test(s)) return 'file';
  return 'clipboard';
};
export function StatCards({ items, cols: forceCols, lift }) {
  // KpiGrid gives each tile its own column; payroll screens can have 6–8 tiles, so above 5 they wrap evenly.
  const n = Math.max(items.length, 1);
  const cols = forceCols || (n <= 5 ? n : n % 3 === 0 ? 3 : 4);
  return (
    <div className={`hx-kpis ${lift ? 'hx-kpis--lift' : ''}`} data-cols={cols} style={{ '--hx-kpi-cols': cols }}>
      {items.map((k, i) => {
        const Tag = k.onClick ? 'button' : 'div';
        const tone = KPI_TONE[k.tone || TONES[i % TONES.length]] || 'brand';
        const hint = [k.sub, k.chip].filter(Boolean).join(' · ');
        return (
          <Tag key={i} type={k.onClick ? 'button' : undefined} title={hint || undefined}
            className={`hx-kpi hx-kpi--${tone} ${k.onClick ? 'is-clickable' : ''} ${k.on ? 'is-active' : ''}`}
            onClick={k.onClick} aria-pressed={k.onClick ? !!k.on : undefined}>
            <span className="hx-kpi-icon" aria-hidden="true"><Icon n={k.icon || guessIcon(k.l)} size={24} strokeWidth="1.6" /></span>
            <span className="hx-kpi-label">{titleCase(k.l)}</span>
            <span className="hx-kpi-bot">
              <span className="hx-kpi-count">{kpiValue(k.v)}</span>
              {k.unit && <span className="hx-kpi-unit">{titleCase(k.unit)}</span>}
              {k.pill && <span className="hx-kpi-pill">{k.pill}</span>}
              {hint && <span className="hx-kpi-sr">{hint}</span>}
            </span>
          </Tag>
        );
      })}
    </div>
  );
}
export const Icon = ({ n, size = 18, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}><path d={ICONS[n] || ''} /></svg>
);
// A field label with a leading icon, as on the Apply Leave form.
export const ILabel = ({ icon, children, req, htmlFor }) => (
  <label className="ilabel" htmlFor={htmlFor}>{icon && <Icon n={icon} size={15} />}<span>{titleCase(children)}</span>{req && <b className="req">*</b>}</label>
);

// Icon for a dialog from its title, when the caller does not give one.
export const dialogIcon = (title = '', danger) => (danger ? 'alert' : /^(add|new|create)/i.test(title) ? 'calPlus' : /^edit/i.test(title) ? 'text' : /history/i.test(title) ? 'clock' : /slip|report|letter|print|certificate/i.test(title) ? 'file' : 'clipboard');
// Modal in the HRMS form layout: icon tile, title, subtitle, close ×, an optional summary strip under the header,
// the body, and a footer row for the actions. A printable dialog gets Print / PDF and Close in its footer.
export function Modal({ title, onClose, children, narrow, printable, icon, sub, strip, foot, wide }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  const footer = foot || (printable ? <><button type="button" className="btn s no-print" onClick={onClose}>Close</button><button type="button" className="btn p fm-go no-print" onClick={() => window.print()}><Icon n="print" size={16} />Print / PDF</button></> : null);
  return (
    <dialog ref={ref} className={`fm ${narrow ? 'narrow' : ''} ${wide ? 'wide' : ''}`} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="fm-h no-print">
        <span className="fm-ico"><Icon n={icon || dialogIcon(title)} size={24} /></span>
        <div className="fm-t"><b>{titleCase(title)}</b>{sub && <span>{sub}</span>}</div>
        <button type="button" className="fm-x" aria-label="Close" onClick={onClose}><Icon n="x" size={20} /></button>
      </div>
      {strip && <div className="fm-strip">{strip}</div>}
      <div className={`fm-b ${printable ? 'print-area' : ''}`}>{children}</div>
      {footer && <div className="fm-f">{footer}</div>}
    </dialog>
  );
}

/* ---------- fields ---------- */
// F('name', 'Label*', type | options[], extras). A trailing * marks the field as required.
export const F = (n, l, t = 'text', x = {}) => {
  const req = l.endsWith('*');
  const label = req ? l.slice(0, -1) : l;
  return Array.isArray(t) ? { n, l: label, t: 'select', o: t, req, ...x } : { n, l: label, t, req, ...x };
};
const opt = (o) => (typeof o === 'object' ? o : { v: o, l: o });
export const cast = (fields, values) => {
  const out = { ...values };
  fields.forEach((f) => { if ((f.t === 'num' || f.t === 'money') && out[f.n] !== '' && out[f.n] != null) out[f.n] = num(out[f.n]); });
  return out;
};

export function useForm(initial = {}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const set = (k, v) => { setValues((p) => ({ ...p, [k]: v })); setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e)); };
  const validate = (fields) => {
    const errs = {};
    fields.forEach((f) => {
      if (f.show && !f.show(values)) return;
      if (f.t === 'ro') return;
      const v = values[f.n];
      const empty = v === '' || v == null || v === false;
      if (f.req && empty) { errs[f.n] = 'Required'; return; }
      if (empty) return;
      if (f.t === 'ym' && !isYm(v)) errs[f.n] = 'Use YYYYMM';
      if (f.t === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) errs[f.n] = 'Use HH:MM';
      if ((f.t === 'money' || f.t === 'num') && Number.isNaN(Number(String(v).replace(/[,₹\s]/g, '')))) errs[f.n] = 'Enter a number';
      if ((f.t === 'money' || f.t === 'num') && !f.neg && num(v) < 0) errs[f.n] = 'Cannot be negative';
      if (f.check && !errs[f.n]) { const m = f.check(v, values); if (m) errs[f.n] = m; }
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };
  return { values, errors, set, validate, setValues, reset: (v = initial) => { setValues(v); setErrors({}); } };
}

// Searchable list of values. The list opens directly under the field (drawn on top of dialogs, so it is never cut off),
// filters as the user types, and works with the keyboard: ↑ ↓ to move, Enter to pick, Esc to close.
// An uploaded document's name; click to open it in a new tab.
export const DocLink = ({ name, id, label }) => (name ? <button type="button" className="doclink" title={`Open ${name}`} onClick={(e) => { e.stopPropagation(); viewDoc(name, id); }}>📎 <span>{label || name}</span></button> : '—');

function Lov({ value, onChange, options, placeholder, disabled, id }) {
  const opts = options.map(opt);
  const labelOf = (v) => opts.find((o) => o.v === v)?.l ?? v ?? '';
  const [text, setText] = useState(labelOf(value));
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false); // filter only once the user types; on open, show the whole list
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState(null);
  const box = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  useEffect(() => { setText(labelOf(value)); }, [value, options.length]);
  const q = typed ? text.trim().toLowerCase() : '';
  const shown = q ? opts.filter((o) => String(o.l).toLowerCase().includes(q) || String(o.v).toLowerCase().includes(q)) : opts;
  const place = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 8, above = r.top - 8;
    const up = below < 180 && above > below;
    setPos({ host: box.current.closest('dialog') || document.body, left: r.left, width: r.width, top: up ? undefined : r.bottom + 4, bottom: up ? window.innerHeight - r.top + 4 : undefined, max: Math.max(120, Math.min(300, up ? above : below)) });
  };
  const show = () => { if (disabled) return; place(); setTyped(false); setHi(Math.max(0, opts.findIndex((o) => o.v === value))); setOpen(true); };
  const close = () => { setOpen(false); setTyped(false); };
  const pick = (o) => { setText(o.l); onChange(o.v); close(); };
  useEffect(() => {
    if (!open) return undefined;
    const onScroll = (e) => { if (!listRef.current?.contains(e.target)) place(); };
    const onDown = (e) => { if (!box.current?.contains(e.target) && !listRef.current?.contains(e.target)) { close(); setText(labelOf(value)); } };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', place); document.removeEventListener('mousedown', onDown); };
  }, [open, value]);
  useEffect(() => { if (open) listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [hi, open]);
  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { show(); return; }
      setHi((h) => Math.min(Math.max(h + (e.key === 'ArrowDown' ? 1 : -1), 0), Math.max(shown.length - 1, 0)));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (shown[hi]) pick(shown[hi]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault(); e.stopPropagation(); // close only the list, not the dialog around it
      close(); setText(labelOf(value));
    } else if (e.key === 'Tab' && open) close();
  };
  return (
    <div className={`lov ${open ? 'open' : ''}`} ref={box}>
      <input id={id} value={text} disabled={disabled} placeholder={placeholder || 'Search…'} autoComplete="off"
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        onClick={() => (open ? null : show())}
        onKeyDown={onKey}
        onChange={(e) => {
          setText(e.target.value); setTyped(true); setHi(0);
          if (!open) { place(); setOpen(true); }
          const hit = opts.find((o) => o.l === e.target.value || o.v === e.target.value);
          if (hit) onChange(hit.v); else if (!e.target.value) onChange('');
        }}
        onBlur={() => { if (!open && text && !opts.some((o) => o.l === text || o.v === text)) setText(labelOf(value)); }} />
      <span aria-hidden="true" onMouseDown={(e) => { e.preventDefault(); if (open) close(); else { show(); box.current?.querySelector('input')?.focus(); } }}>⌕</span>
      {open && pos && createPortal(
        <ul className="lov-list" id={listId} role="listbox" ref={listRef} style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.max }}>
          {shown.length ? shown.map((o, i) => (
            <li key={o.v} role="option" aria-selected={i === hi} className={`${i === hi ? 'hi' : ''} ${o.v === value ? 'sel' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setHi(i)}>{o.l}</li>
          )) : <li className="none">No match</li>}
        </ul>, pos.host)}
    </div>
  );
}

// A list of values that takes several choices. The value is the chosen codes joined by ", " (as saved before), so
// records written as text keep working. Type to search; click a row to tick or untick it; the list stays open.
export function MultiLov({ value, onChange, options, placeholder, disabled, id }) {
  const opts = options.map(opt);
  const picked = String(value || '').split(',').map((x) => x.trim()).filter(Boolean);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState(null);
  const box = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const shown = q ? opts.filter((o) => String(o.l).toLowerCase().includes(q.toLowerCase()) || String(o.v).toLowerCase().includes(q.toLowerCase())) : opts;
  const labelOf = (v) => opts.find((o) => o.v === v)?.l ?? v;
  const place = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 8, above = r.top - 8;
    const up = below < 180 && above > below;
    setPos({ host: box.current.closest('dialog') || document.body, left: r.left, width: r.width, top: up ? undefined : r.bottom + 4, bottom: up ? window.innerHeight - r.top + 4 : undefined, max: Math.max(120, Math.min(300, up ? above : below)) });
  };
  const show = () => { if (disabled) return; place(); setOpen(true); };
  const close = () => { setOpen(false); setQ(''); };
  const toggle = (v) => {
    const next = picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v];
    onChange(opts.map((o) => o.v).filter((x) => next.includes(x)).concat(next.filter((x) => !opts.some((o) => o.v === x))).join(', '));
  };
  useEffect(() => {
    if (!open) return undefined;
    const onScroll = (e) => { if (!listRef.current?.contains(e.target)) place(); };
    const onDown = (e) => { if (!box.current?.contains(e.target) && !listRef.current?.contains(e.target)) close(); };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', place); document.removeEventListener('mousedown', onDown); };
  }, [open]);
  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) { show(); return; } setHi((h) => Math.min(Math.max(h + (e.key === 'ArrowDown' ? 1 : -1), 0), Math.max(shown.length - 1, 0))); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); if (shown[hi]) toggle(shown[hi].v); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Backspace' && !q && picked.length) toggle(picked[picked.length - 1]);
    else if (e.key === 'Tab' && open) close();
  };
  return (
    <div className={`lov lovm ${open ? 'open' : ''}`} ref={box} onMouseDown={(e) => { if (e.target === box.current) { e.preventDefault(); show(); box.current.querySelector('input')?.focus(); } }}>
      <div className="lovm-in">
        {picked.map((v) => <span key={v} className="lovm-chip">{v}{!disabled && <button type="button" aria-label={`Remove ${labelOf(v)}`} onMouseDown={(e) => { e.preventDefault(); toggle(v); }}>×</button>}</span>)}
        <input id={id} value={q} disabled={disabled} placeholder={picked.length ? '' : placeholder || 'Search and select…'} autoComplete="off"
          role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-multiselectable="true"
          onClick={() => (open ? null : show())} onKeyDown={onKey} onChange={(e) => { setQ(e.target.value); setHi(0); if (!open) show(); }} />
      </div>
      <span aria-hidden="true" onMouseDown={(e) => { e.preventDefault(); if (open) close(); else { show(); box.current?.querySelector('input')?.focus(); } }}>⌕</span>
      {open && pos && createPortal(
        <ul className="lov-list" id={listId} role="listbox" aria-multiselectable="true" ref={listRef} style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.max }}>
          {shown.length ? shown.map((o, i) => (
            <li key={o.v} role="option" aria-selected={picked.includes(o.v)} className={`${i === hi ? 'hi' : ''} ${picked.includes(o.v) ? 'sel' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); toggle(o.v); }} onMouseEnter={() => setHi(i)}><input type="checkbox" readOnly tabIndex={-1} checked={picked.includes(o.v)} style={{ marginRight: 8 }} />{o.l}</li>
          )) : <li className="none">No match</li>}
        </ul>, pos.host)}
    </div>
  );
}

function EmpLov(props) {
  const { db, site } = useApp();
  const { filter, ...rest } = props;
  const list = inScope(db, site).filter(filter || (() => true)).map((e) => ({ v: e.no, l: empLabel(e) }));
  return <Lov {...rest} options={list} placeholder="Employee no. or name" />;
}

export function Field({ f, form }) {
  const value = form.values[f.n] ?? '';
  const err = form.errors[f.n];
  const set = (v) => { form.set(f.n, v); f.onSet?.(v, form); };
  const id = `f-${f.n}`;
  const dis = typeof f.dis === 'function' ? f.dis(form.values) : f.dis;
  // Every field gets a placeholder: the field's own (f.ph), else "Enter …" / "Select …" built from its label.
  const name = String(typeof f.l === 'string' ? f.l : '').replace(/\*/g, '').replace(/\s*\([^)]*\)/g, '').trim().split(/\s+/).map((w) => (/[A-Z]{2,}|\d/.test(w) ? w : w.toLowerCase())).join(' ');
  const enterPh = f.ph || (name ? `Enter ${name}` : 'Enter a value');
  const selectPh = f.ph || (name ? `Select ${name}` : 'Select…');
  let c;
  switch (f.t) {
    case 'num': case 'money': c = <input id={id} className="num" inputMode="decimal" value={value} disabled={dis} placeholder={f.ph || (f.t === 'money' ? '₹ 0.00' : enterPh)} onChange={(e) => set(e.target.value)} />; break;
    case 'date': c = <input id={id} type="date" value={value} disabled={dis} onChange={(e) => set(e.target.value)} />; break;
    case 'ym': c = <input id={id} value={value} disabled={dis} placeholder={f.ph || 'YYYYMM'} maxLength={6} onChange={(e) => set(e.target.value)} />; break;
    case 'time': c = <input id={id} value={value} disabled={dis} placeholder="HH:MM" maxLength={5} onChange={(e) => set(e.target.value)} />; break;
    case 'select': c = <select id={id} value={value} disabled={dis} onChange={(e) => set(e.target.value)}>{f.blank !== false && !f.o.map(opt).some((o) => o.v === '') && <option value="">{selectPh}</option>}{f.o.map(opt).map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}{value !== '' && !f.o.map(opt).some((o) => String(o.v) === String(value)) && <option value={value}>{value} (inactive)</option>}</select>; break;
    case 'lovm': c = <MultiLov id={id} value={value} disabled={dis} onChange={set} options={f.o} placeholder={selectPh} />; break;
    case 'lov': c = <Lov id={id} value={value} disabled={dis} onChange={set} options={f.o} placeholder={selectPh} />; break;
    case 'emp': c = <EmpLov id={id} value={value} disabled={dis} onChange={set} filter={f.filter} />; break;
    case 'ro': { const v = typeof f.v === 'function' ? f.v(form.values) : f.v ?? value; c = <div className="ro">{v === '' || v == null ? '—' : v}</div>; break; }
    case 'textarea': c = <textarea id={id} value={value} disabled={dis} placeholder={enterPh} onChange={(e) => set(e.target.value)} />; break;
    case 'check': return <div className="fld fchk"><label className="chk"><input type="checkbox" checked={!!value} disabled={dis} onChange={(e) => set(e.target.checked)} /> {titleCase(f.l)}</label>{f.note && <small>{f.note}</small>}</div>;
    case 'radio': c = <div className="radios">{f.o.map(opt).map((o) => <label key={o.v}><input type="radio" name={id} checked={value === o.v} disabled={dis} onChange={() => set(o.v)} /> {o.l}</label>)}</div>; break;
    case 'file': c = <label className="drop"><input type="file" accept={f.accept || '.pdf,.jpg,.jpeg'} hidden onChange={(e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { form.errors[f.n] = 'File is above 5 MB'; set(''); return; }
      // The record keeps the name and a document id (<field>Doc); the file itself is stored for viewing.
      const docId = newDocId();
      saveDoc(docId, file);
      set(file.name);
      form.set(`${f.n}Doc`, docId);
    }} />{value ? `📎 ${value}` : 'Browse · PDF/JPG ≤ 5 MB'}</label>; if (value) c = <div className="drop-row">{c}<DocLink name={value} label="View" id={form.values[`${f.n}Doc`]} /></div>; break;
    default: c = <input id={id} value={value} disabled={dis} placeholder={enterPh} onChange={(e) => set(e.target.value)} />;
  }
  return (
    <div className={`fld ${f.span === 2 ? 'span2' : f.span === 3 ? 'span3' : f.span === 'full' ? 'full' : ''} ${err ? 'has-err' : ''}`}>
      {f.icon ? <ILabel icon={f.icon} req={f.req} htmlFor={id}>{f.l}</ILabel> : <label htmlFor={id}>{titleCase(f.l)}{f.req && <b className="req">*</b>}</label>}
      {c}
      {err ? <small className="err">{err}</small> : f.note && <small>{typeof f.note === 'function' ? f.note(form.values) : f.note}</small>}
    </div>
  );
}

// "Display order" followed by an "Active" tick box share one row (Type masters, Crud dialogs).
export const FormBody = ({ form, fields, cols = 3 }) => {
  const list = fields.filter((f) => !f.show || f.show(form.values));
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const f = list[i]; const nx = list[i + 1];
    if (f.n === 'order' && nx?.t === 'check') { out.push(<div key={`${f.n}+${nx.n}`} className="fpair"><Field f={f} form={form} /><Field f={nx} form={form} /></div>); i += 1; }
    else out.push(<Field key={f.n} f={f} form={form} />);
  }
  return <div className={`grid c${cols}`}>{out}</div>;
};
// A form section card = HRMS card (.hrms-card) with an HRMS section head: icon box, section title, fields underneath.
export const Group = ({ title, children, right, icon }) => (
  <section className="grp hrms-card">
    {(title || right) && <div className="grp-h hrms-section-head"><span className="grp-ico hrms-icon-box"><Icon n={icon || 'clipboard'} size={16} /></span><h3 className="hrms-section-title">{titleCase(title)}</h3>{right && <span className="grp-r">{right}</span>}</div>}
    {children}
  </section>
);
export const FormGroup = ({ title, form, fields, cols }) => <Group title={title}><FormBody form={form} fields={fields} cols={cols} /></Group>;

/* ---------- table ---------- */
export const c = (k, l, x = {}) => ({ k, l, ...x });
const cellText = (col, row) => {
  if (col.get) return col.get(row);
  const v = row[col.k];
  return v == null ? '' : v;
};
// What the user sees, used for search and export. Sorting keeps cellText so ISO dates order correctly.
const cellShown = (col, row) => (col.d ? dmy(cellText(col, row)) : cellText(col, row));

// sno: a serial number column (S.No.) first, numbered across pages. On by default; pass sno={false} to leave it out.
// Drawn with the HRMS table kit: SearchBar (.hrms-searchbar), filter buttons (.hrms-filter-btn), DataTable
// (.hrms-table-wrap / .hrms-table-scroll / .hrms-table), EmptyState (.hrms-empty) and Pagination (.hrms-pagination).
const PAGE_SIZES = [10, 20, 50, 100];
export function Table({ cols, rows, rowKey = 'id', filters = [], plain, check, canCheck, selected, onSelect, actions, foot, pageSize: initialSize = 10, exportName, toolbar, onRow, rowClass, empty = 'No records found', searchPlaceholder = 'Type to search in table', sno = true, title, headRight, headTools }) {
  const uid = useId();
  // title: the table sits in its own white card with a title row (headRight on the right) and a count + pagination footer.
  const paged = !plain || !!title;
  const [q, setQ] = useState('');
  const [fv, setFv] = useState({});
  const [sort, setSort] = useState(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialSize);
  const key = (r) => (typeof rowKey === 'function' ? rowKey(r) : r[rowKey]);

  const filtered = useMemo(() => {
    let out = rows;
    filters.forEach((f) => { const v = fv[f.k]; if (v) out = out.filter((r) => String(f.get ? f.get(r) : r[f.k]) === v); });
    if (q) {
      const s = q.toLowerCase();
      out = out.filter((r) => cols.some((col) => String(cellShown(col, r)).toLowerCase().includes(s)));
    }
    if (sort) {
      const col = cols.find((x) => x.k === sort.k);
      out = [...out].sort((a, b) => {
        const x = cellText(col, a), y = cellText(col, b);
        const cmp = col.n ? num(x) - num(y) : String(x).localeCompare(String(y));
        return sort.dir * cmp;
      });
    }
    return out;
  }, [rows, q, fv, sort, cols, filters]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const shown = !paged ? filtered : filtered.slice(cur * pageSize, cur * pageSize + pageSize);
  // canCheck(row): only rows that can still be acted on (for example Pending) can be ticked.
  const checkable = shown.filter((r) => !canCheck || canCheck(r));
  const allOn = check && checkable.length > 0 && checkable.every((r) => selected?.includes(key(r)));
  const toggleAll = () => onSelect(allOn ? selected.filter((k) => !checkable.some((r) => key(r) === k)) : [...new Set([...(selected || []), ...checkable.map(key)])]);
  const exportRows = () => filtered.map((r) => cols.filter((x) => !x.noExport).map((x) => cellShown(x, r)));
  const exportCols = () => cols.filter((x) => !x.noExport).map((x) => x.l);

  // The search box and the filter dropdowns: in the toolbar, or (headTools) in the card's title row instead of the title.
  const searchAndFilters = (
    <>
      <div className="hrms-searchbar">
        <Icon n="search" size={14} className="hrms-searchbar-icon" />
        <input id={`${uid}-q`} type="text" className="hrms-searchbar-input" aria-label="Search" value={q} placeholder={searchPlaceholder} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        {q && <button type="button" className="hrms-searchbar-clear" aria-label="Clear search" onClick={() => { setQ(''); setPage(0); }}><Icon n="x" size={13} /></button>}
      </div>
      {filters.map((f) => (
        <select key={f.k} className={`hrms-filter-btn ${fv[f.k] ? 'hrms-filter-btn--active' : ''}`} id={`${uid}-${f.k}`} aria-label={f.l} title={f.l} value={fv[f.k] || ''} onChange={(e) => { setFv({ ...fv, [f.k]: e.target.value }); setPage(0); }}>
          <option value="">{titleCase(`All ${f.l.toLowerCase()}`)}</option>
          {f.o.map(opt).map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
      ))}
    </>
  );
  return (
    <div className={title ? 'tcard hrms-card' : plain ? 'tplain' : 'tpanel hrms-card'}>
      {title && (
        <div className="tcard-h">
          {headTools ? <div className="htoolbar tcard-tools">{searchAndFilters}</div> : <h2>{titleCase(title)}</h2>}
          {headRight && <div className="tcard-r">{headRight}</div>}
        </div>
      )}
      {!plain && (
        <div className="toolbar htoolbar">
          {!headTools && searchAndFilters}
          <span className="tsp" />
          <div className="btns" style={{ margin: 0 }}>
            {toolbar}
            <select className="hrms-filter-btn" id={`${uid}-export`} aria-label="Export" title="Export" value="" onChange={(e) => { const t = e.target.value; if (t === 'xls') downloadXls(exportName || 'export', exportCols(), exportRows()); else if (t === 'csv') downloadCsv(exportName || 'export', exportCols(), exportRows()); else if (t === 'pdf') tableToPdf(exportName || 'export', exportCols(), exportRows()); }}>
              <option value="" disabled hidden>Export</option>
              <option value="xls">Excel (.xls)</option>
              <option value="csv">CSV (.csv)</option>
              <option value="pdf">PDF (.pdf)</option>
            </select>
          </div>
        </div>
      )}
      <div className={`hrms-table-wrap ${plain ? 'is-plain' : ''}`}>
        <div className="hrms-table-scroll">
        <table className="hrms-table" style={{ tableLayout: 'auto', width: '100%' }}>
          <thead>
            <tr>
              {check && <th className="ck"><input type="checkbox" aria-label="Select all" checked={!!allOn} disabled={!checkable.length} onChange={toggleAll} /></th>}
              {sno && <th className="sno">S.No.</th>}
              {cols.map((col) => (
                <th key={col.k} className={col.n ? 'n' : ''} aria-sort={sort?.k === col.k ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
                  {plain || col.r && !col.get && col.noSort ? titleCase(col.l) : (
                    <button type="button" className="thb hrms-th-inner" onClick={() => setSort((s) => (s?.k === col.k ? { k: col.k, dir: -s.dir } : { k: col.k, dir: 1 }))}>
                      {titleCase(col.l)}
                      <span className="hrms-sort-icon" aria-hidden="true">{sort?.k === col.k ? (sort.dir > 0 ? '▴' : '▾') : '⇅'}</span>
                    </button>
                  )}
                </th>
              ))}
              {actions && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={cols.length + (check ? 1 : 0) + (sno ? 1 : 0) + (actions ? 1 : 0)} className="empty">
              {typeof empty === 'string' ? <div className="hrms-empty"><div className="hrms-empty-icon"><Icon n="file" size={38} /></div><p className="hrms-empty-title">{empty}</p>{(q || Object.values(fv).some(Boolean)) && <p className="hrms-empty-message">Try adjusting your search or filters.</p>}</div> : empty}
            </td></tr>}
            {shown.map((r, i) => (
              <tr key={key(r) ?? i} className={`${rowClass?.(r) || ''} ${onRow ? 'clickable' : ''}`} onClick={onRow ? (e) => { if (!e.target.closest('button,input,select,a,label')) onRow(r); } : undefined}>
                {check && <td className="ck"><input type="checkbox" aria-label="Select row" checked={!!selected?.includes(key(r))} disabled={!!canCheck && !canCheck(r)} title={canCheck && !canCheck(r) ? 'Already decided' : undefined} onChange={() => onSelect(selected.includes(key(r)) ? selected.filter((k) => k !== key(r)) : [...selected, key(r)])} /></td>}
                {sno && <td className="sno">{(paged ? cur * pageSize : 0) + i + 1}</td>}
                {cols.map((col) => {
                  // A column's get() is its value (as search and export already use); fall back to the field.
                  const raw = col.get ? col.get(r) : r[col.k];
                  const node = col.r ? col.r(r) : col.d ? dmy(raw) : col.n && raw !== '' && raw != null && !Number.isNaN(Number(raw)) ? inr(raw) : raw === '' || raw == null ? '—' : String(raw);
                  return <td key={col.k} className={`${col.n ? 'n' : ''} ${col.wrap ? 'wrap hrms-td-wrap' : ''}`}>{node}</td>;
                })}
                {actions && <td><div className="act">{actions.filter((a) => !a.show || a.show(r)).map((a) => (a.icon
                  // An action with an icon shows only the icon; its label is the tooltip and the accessible name.
                  ? <button type="button" key={a.l} className={`ico ${a.d ? 'd' : ''}`} disabled={a.dis?.(r)} onClick={() => a.on(r)} title={titleCase(a.l)} aria-label={titleCase(a.l)}><Icon n={a.icon} size={15} /></button>
                  : <button type="button" key={a.l} className={a.d ? 'd' : ''} disabled={a.dis?.(r)} onClick={() => a.on(r)}>{titleCase(a.l)}</button>))}</div></td>}
              </tr>
            ))}
          </tbody>
          {foot && <tfoot><tr>{check && <td />}{sno && <td />}{foot.map((v, i) => <td key={i} className={cols[i]?.n ? 'n' : ''}>{typeof v === 'number' ? inr(v) : v}</td>)}{actions && <td />}</tr></tfoot>}
        </table>
        </div>
      </div>
      {paged && (
        <div className="hrms-pagination">
          <span className="hrms-pagination-info">{filtered.length ? `Showing ${cur * pageSize + 1}–${Math.min((cur + 1) * pageSize, filtered.length)} of ${filtered.length} records` : 'No records'}</span>
          <div className="hrms-pagination-controls">
            <button type="button" className="hrms-page-btn" aria-label="Previous page" disabled={cur === 0} onClick={() => setPage(cur - 1)}>‹</button>
            {Array.from({ length: pages }, (_, i) => i).filter((i) => pages <= 7 || Math.abs(i - cur) <= 2 || i === 0 || i === pages - 1).map((i, j, a) => (
              <span key={i} className="hrms-page-group">
                {j > 0 && i - a[j - 1] > 1 && <span className="hrms-page-ellipsis">…</span>}
                <button type="button" className={`hrms-page-btn ${i === cur ? 'hrms-page-btn--active' : ''}`} aria-current={i === cur ? 'page' : undefined} onClick={() => setPage(i)}>{i + 1}</button>
              </span>
            ))}
            <button type="button" className="hrms-page-btn" aria-label="Next page" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>›</button>
            <select className="hrms-page-size" aria-label="Rows per page" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
              {[...new Set([initialSize, ...PAGE_SIZES])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{s} / page</option>)}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- CRUD table backed by a store collection ---------- */
export function Crud({ col, cols, fields, title = 'record', addLabel, filter, defaults, validate, onSaved, editable = true, addable = true, keepHistory, actions = [], bulk, process, plain = true, exportName, filters, pageSize, entity, extra, rowKey, saver, sort, heading, headTools }) {
  const { db, mutate, ask, notify } = useApp();
  const filtered = filter ? db[col].filter(filter) : db[col];
  const rows = sort ? [...filtered].sort(sort) : filtered;
  const edit = async (row) => {
    const v = await ask({ title: `${row ? 'Edit' : 'Add'} ${title}`, fields, value: row || (typeof defaults === 'function' ? defaults() : defaults) || {}, cols: fields.length > 6 ? 2 : 1, wide: fields.length > 6 });
    if (!v) return;
    const msg = validate?.(v, row, db);
    if (msg) { notify(msg, 'bad'); return; }
    if (saver) { saver(v, row, fields); return; }
    mutate((d) => {
      const id = row?.id ?? `${col}-${(d.counters.id = (d.counters.id || 0) + 1)}`;
      if (row) Object.assign(d[col].find((x) => x.id === row.id), v);
      else d[col].push({ ...v, id });
      onSaved?.(d, { ...v, id }, row);
      d.audit.unshift({ id: `au-${(d.counters.id = (d.counters.id || 0) + 1)}`, at: stamp(), user: d.session.user || 'system', entity: entity || title, record: id, action: row ? 'Update' : 'Insert', change: row ? changeText(fields, row, v) : '—', flag: '' });
    });
    notify(`${title[0].toUpperCase()}${title.slice(1)} saved`);
  };
  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const rowsIn = parseCsv(await file.text());
    const usable = rowsIn.map((raw) => { const v = {}; fields.forEach((f) => { v[f.n] = raw[f.l] ?? ''; }); return cast(fields, { ...(defaults || {}), ...v }); }).filter((v) => fields.filter((f) => f.req).every((f) => v[f.n] !== '' && v[f.n] != null));
    if (!usable.length) { notify('No usable rows. Use the template column headings.', 'bad'); return; }
    mutate((d) => { usable.forEach((v) => { const id = `${col}-${(d.counters.id = (d.counters.id || 0) + 1)}`; d[col].push({ ...v, id }); }); });
    notify(`${usable.length} of ${rowsIn.length} rows uploaded`);
  };
  const acts = [...(editable ? [{ l: 'Edit', on: edit }] : []), ...actions];
  const btnRow = (addable || bulk || extra) && (
        <Btns style={{ justifyContent: 'flex-end', margin: heading ? 0 : '4px 0 8px' }}>
          {extra}
          {bulk && <Btn s onClick={() => downloadCsv(`${col}-template`, fields.map((f) => f.l), [])}>Download template</Btn>}
          {bulk && <label className="btn s">Bulk upload (CSV)<input type="file" accept=".csv" hidden onChange={onFile} /></label>}
          {addable && <Btn p onClick={() => edit(null)}><Icon n="plus" size={16} />{addLabel || `Add ${title}`}</Btn>}
        </Btns>
      );
  return (
    <>
      {!heading && btnRow}
      <Table title={heading} headRight={heading ? btnRow : undefined} headTools={headTools} cols={cols} rows={rows} plain={plain} actions={acts.length ? acts : undefined} exportName={exportName || col} filters={filters} pageSize={pageSize} rowKey={rowKey} />
    </>
  );
}
const changeText = (fields, a, b) => fields.filter((f) => String(a[f.n] ?? '') !== String(b[f.n] ?? '')).map((f) => `${f.l}: ${a[f.n] ?? '—'} → ${b[f.n] ?? '—'}`).join('; ') || 'No change';
