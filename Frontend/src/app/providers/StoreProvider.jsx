// Global store: one JSON object in React state, persisted to localStorage so a demo survives reload.
// Screens change it through mutate(draft => ...), which works on a deep copy. The payroll engine, workflow,
// cycle and report modules read the same object through S (shared/store/state.js): it is bound to the state
// on every render and to the working copy while a mutate callback runs.
// The updater may run twice under StrictMode, so mutate callbacks must stay pure: no toasts or navigation.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildSeed, DATA_VERSION, ROLE_USERS } from '../../data/seed.js';
import { bindState } from '../../shared/store/state.js';
import { stamp } from '../../shared/utils/format.js';
import { Modal, FormBody, Icon, dialogIcon, useForm, cast } from '../../shared/components/ui/ui.jsx';

const KEY = 'ipayroll-app';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.version === DATA_VERSION) return parsed;
    }
  } catch (_) { /* private window or corrupt data: fall through to a fresh seed */ }
  return buildSeed();
}

export const nextId = (d, prefix = 'id') => { d.counters.id = (d.counters.id || 0) + 1; return `${prefix}-${d.counters.id}`; };

export const logAudit = (d, entity, record, action, change = '—', flag = '') => {
  const who = ROLE_USERS[d.session.role]?.user || d.session.user || 'system';
  d.audit.unshift({ id: nextId(d, 'au'), at: stamp(), user: who, entity, record: String(record), action, change, flag });
  d.audit = d.audit.slice(0, 200);
};

export function AppProvider({ children }) {
  const [db, setDb] = useState(load);
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const saveTimer = useRef();
  bindState(db);

  useEffect(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (_) { /* storage full or blocked: demo still runs in memory */ }
    }, 200);
  }, [db]);
  // A reload or tab close inside the 200 ms window still saves the latest change.
  useEffect(() => {
    const flush = () => { try { localStorage.setItem(KEY, JSON.stringify(latest.current)); } catch (_) { /* ignored */ } };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  // mutate(fn): fn(draft) runs once, right away, on a copy of the latest data; its return value is returned.
  // Several mutate calls in one handler build on each other (latest copy kept in latest.current).
  const latest = useRef(db);
  latest.current = db;
  const mutate = useCallback((fn) => {
    const d = structuredClone(latest.current);
    bindState(d);
    const out = fn(d);
    latest.current = d;
    setDb(d);
    return out;
  }, []);

  const notify = useCallback((text, kind = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'bad' ? 6000 : 3500);
  }, []);

  // ask(): promise-based form dialog. Resolves to the cast values, or null on cancel.
  const ask = useCallback((opts) => new Promise((resolve) => setDialog({ kind: 'ask', ...opts, resolve })), []);
  const confirm = useCallback((title, message, opts = {}) => ask({ title, message, fields: [], ok: opts.ok || 'Confirm', danger: opts.danger }).then((v) => !!v), [ask]);
  // show(): read-only content dialog.
  const show = useCallback((title, body, opts = {}) => setDialog({ kind: 'show', title, body, ...opts }), []);
  const closeDialog = useCallback(() => setDialog(null), []);

  const resetAll = useCallback(() => {
    try { localStorage.removeItem(KEY); } catch (_) { /* ignored */ }
    setDb((prev) => { const fresh = buildSeed(); fresh.session = { ...prev.session }; bindState(fresh); return fresh; });
  }, []);

  const session = db.session;
  const me = ROLE_USERS[session.role] || ROLE_USERS.init;

  const value = useMemo(() => ({ db, mutate, notify, ask, confirm, show, closeDialog, resetAll, me, role: session.role, site: session.site }),
    [db, mutate, notify, ask, confirm, show, closeDialog, resetAll, me, session.role, session.site]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {dialog?.kind === 'ask' && <AskDialog d={dialog} onDone={(v) => { dialog.resolve(v); setDialog(null); }} />}
      {dialog?.kind === 'show' && (
        <Modal title={dialog.title} onClose={closeDialog} printable={dialog.printable} wide={dialog.wide} foot={dialog.foot}>{dialog.body}</Modal>
      )}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
      </div>
    </Ctx.Provider>
  );
}

function AskDialog({ d, onDone }) {
  const fields = d.fields || [];
  const form = useForm(d.value || {});
  const submit = (e) => {
    e?.preventDefault();
    if (fields.length && !form.validate(fields)) return;
    onDone(fields.length ? cast(fields, form.values) : { ok: true });
  };
  // Every form dialog uses the HRMS form-modal layout (icon, subtitle, summary strip, footer with the actions).
  return (
    <Modal title={d.title} sub={d.sub || (fields.length ? <>Fields marked <i style={{ display: 'inline', fontStyle: 'normal', fontSize: 'inherit', fontWeight: 700, color: 'var(--theme-danger, #d92d20)', margin: 0 }}>*</i> are required</> : '')} icon={d.icon || dialogIcon(d.title, d.danger)} strip={typeof d.strip === 'function' ? d.strip(form.values) : d.strip} onClose={() => onDone(null)} narrow={!d.wide}
      foot={<><button type="button" className="btn s" onClick={() => onDone(null)}>Cancel</button><button type="submit" form="ask-form" autoFocus={!fields.length} className={`btn ${d.danger ? 'dp' : 'p'} fm-go`}><Icon n={d.okIcon || (fields.length ? 'save' : 'check')} size={16} />{d.ok || 'Save'}</button></>}>
      <form id="ask-form" onSubmit={submit}>
        {d.message && <p className="lead" style={{ whiteSpace: 'pre-line' }}>{d.message}</p>}
        {fields.length > 0 && <FormBody form={form} fields={fields} cols={d.cols || 2} />}
        {d.after && d.after(form)}
      </form>
    </Modal>
  );
}
