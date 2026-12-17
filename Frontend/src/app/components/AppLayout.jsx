import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../providers/StoreProvider.jsx';
import { ROLE_USERS } from '../../data/seed.js';
import { tasksFor } from '../../shared/store/workflow.js';
import { USERS } from '../../data/constants.js';
import { curUnit, U } from '../../shared/utils/engine.js';
import { SCREENS, ESS_SCREENS } from '../routeComponents.js';
import { Callout, Icon } from '../../shared/components/ui/ui.jsx';
import { availableThemes, getTheme, setTheme } from '../../shared/theme/theme.js';
import { titleCase } from '../../shared/utils/format.js';

// Header icon for each menu section, and the main actions shown in a page's header.
const GROUP_ICON = { Start: 'home', Masters: 'layers', 'Income tax masters': 'receipt', 'Monthly payroll run': 'play', Transactions: 'rupee', 'Other payments': 'wallet', Reports: 'file', 'Employee self service': 'user' };
// Side menu tree, as in the wireframe's NAV(). A string is a screen key, [key, label] renames it,
// { section } is a small heading, { group, items } is a section that opens and closes (and can hold sub-sections).
const ADMIN_MENU = [
  ['dash', 'Home'], ['s-home', 'Employee Dashboard'], ['mss', 'Manager Dashboard'],
  { section: 'Payroll' },
  { group: 'Masters', items: ['m-payrollType', 'm-salaryType', 'm-paycode', 'm-salaryStructure', 'm-costCenter',
    { group: 'Income Tax Slab Master', items: [['itm', 'Slab Overview'], 'm-finYear', 'm-itSlab', 'm-profTax'] },
    { group: 'Income Tax Return Master', items: ['m-itSection', 'm-chapVIA', 'm-sec10', 'm-sec24', 'm-itHRA'] },
    { group: 'Payroll Advance', items: ['m-advMaster'] }] },
  { group: 'Monthly Payroll Run', items: [['cycles', 'Payroll Cycles (Unit-wise)']] },
  { group: 'Transactions', items: ['empSal', 'empCC', 'm-adhoc', 'm-arrears', 'm-advReq', 'm-foreclose', 'readiness', 'stopPay',
    ['absent', 'Absenteeism/Leave Statement'], 'itd', 'payProc', 'reconcile', 'payAuth',
    { group: 'Other Payment', items: ['opAdv', 'opEnc'] }] },
  { group: 'Reports', items: ['rpts', 'slip'] },
];
const ESS_MENU = [
  { section: 'Self Service' },
  ['s-home', 'Employee Dashboard'], 'm-advReq', 'm-foreclose', 'myItd', 'slip', ['rpts', 'My Tax Reports'],
];
const leafKey = (n) => (Array.isArray(n) ? n[0] : n);
// Names of the sections that lead to screen k, outermost first ([] when k is not inside a section).
const pathTo = (nodes, k, trail = []) => {
  for (const n of nodes) {
    if (n.group) { const r = pathTo(n.items, k, [...trail, n.group]); if (r) return r; } else if (!n.section && leafKey(n) === k) return trail;
  }
  return null;
};
const HERO_ACTIONS = {
  dash: [['To-do list', 'tasks', '/mss'], ['Payroll cycles', 'play', '/cycles']],
  mss: [['Payroll processing', 'play', '/payProc']],
  payProc: [['Salary slip', 'file', '/slip']],
};
const initials = (name) => String(name).replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export default function AppLayout() {
  const { key } = useParams();
  const { db, mutate, role, site, confirm, resetAll, notify, show, closeDialog } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [specOn, setSpecOn] = useState(false);
  const [navOpen, setNavOpen] = useState(false); // phone: menu slides over the page
  const [navHidden, setNavHidden] = useState(false); // desktop: menu hidden by the ☰ button
  const [userMenu, setUserMenu] = useState(false);
  const [theme, setThemeState] = useState(getTheme);
  const userRef = useRef(null);
  const [q, setQ] = useState('');
  const s = SCREENS.find((x) => x.key === key);
  // Each menu section opens and closes on its own. The top sections start open (as in the wireframe); a sub-section
  // starts closed unless it holds the current screen. Searching opens every section with a match.
  const menu = role === 'ess' ? ESS_MENU : ADMIN_MENU;
  const [openGroups, setOpenGroups] = useState(() => new Set([...menu.filter((n) => n.group).map((n) => n.group), ...(pathTo(menu, key) || [])]));
  const groupOpen = (g) => (q ? true : openGroups.has(g));
  const toggleGroup = (g) => setOpenGroups((cur) => { const n = new Set(cur); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  // Moving to a screen opens the sections that lead to it, so the current screen is visible.
  useEffect(() => {
    const path = pathTo(menu, key) || [];
    if (path.some((g) => !openGroups.has(g))) setOpenGroups((cur) => new Set([...cur, ...path]));
  }, [key, role]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.querySelector('nav.side2 a.active')?.scrollIntoView?.({ block: 'nearest' }); }, [key]);
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0); setNavOpen(false); setUserMenu(false); }, [loc.pathname]);
  // The user menu closes on a click outside it or on Escape.
  useEffect(() => {
    if (!userMenu) return undefined;
    const onDown = (e) => { if (!userRef.current?.contains(e.target)) setUserMenu(false); };
    const onKey = (e) => { if (e.key === 'Escape') setUserMenu(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [userMenu]);
  if (!s || key === 'login') return <Navigate to={role === 'ess' ? '/s-home' : '/dash'} replace />;

  const visible = SCREENS.filter((x) => x.key !== 'login' && (role !== 'ess' || ESS_SCREENS.includes(x.key)));
  const allowed = visible.some((x) => x.key === key);
  const pending = tasksFor(db, role).length;
  const me = ROLE_USERS[role];
  const home = role === 'ess' ? '/s-home' : '/dash';
  // Renders a list of menu nodes; a section with no screen to show (none allowed, or none matching the search) is left out.
  const renderMenu = (nodes, depth) => {
    const out = [];
    nodes.forEach((n, i) => {
      if (n.section) { out.push({ section: n.section, el: <div key={`s${i}`} className="ssection">{n.section}</div> }); return; }
      if (n.group) {
        const kids = renderMenu(n.items, depth + 1);
        if (!kids.length) return;
        const isOpen = groupOpen(n.group);
        out.push({ el: (
          <div key={n.group} className={`sgroup d${depth} ${isOpen ? 'open' : ''}`}>
            <button type="button" className="sgrp" aria-expanded={isOpen} onClick={() => toggleGroup(n.group)}>
              <span className="schev" aria-hidden="true"><Icon n="chevRight" size={14} /></span>
              <span className="gname">{n.group}</span>
            </button>
            {isOpen && <div className="sitems">{kids}</div>}
          </div>
        ) });
        return;
      }
      const [k, label] = Array.isArray(n) ? n : [n];
      const x = visible.find((v) => v.key === k);
      if (!x) return;
      const text = label || titleCase(x.title);
      if (q && !`${text}${x.title}${x.id}`.toLowerCase().includes(q.toLowerCase())) return;
      out.push({ el: (
        <Link key={k} to={`/${k}`} className={`slink d${depth} ${k === key ? 'active' : ''}`} aria-current={k === key ? 'page' : undefined} data-id={x.id}>
          <span className="slabel">{text}</span>
          {k === 'mss' && pending > 0 && <span className="badge">{pending}</span>}
        </Link>
      ) });
    });
    // Drop a heading with nothing under it.
    return out.filter((o, i) => !o.section || (out[i + 1] && !out[i + 1].section)).map((o) => o.el);
  };
  const menuEls = renderMenu(menu, 0);
  // HRMS central theme: cycle through its palettes (blue / green), saved under the same key as HRMS-Frontend.
  const toggleTheme = () => {
    const i = availableThemes.indexOf(getTheme());
    setThemeState(setTheme(availableThemes[(i + 1) % availableThemes.length]));
  };
  const resetData = async () => {
    setUserMenu(false);
    if (await confirm('Reset demo data', 'This discards every change and restores the original static data.', { danger: true, ok: 'Reset' })) { resetAll(); notify('Demo data restored'); nav('/'); }
  };
  const unitLocked = role === 'ess' || (U().units || []).length === 1;
  // Acting as another persona (the wireframe's role switch): the workflow follows the selected role.
  const switchRole = (id) => {
    setUserMenu(false);
    const u = db.users.find((x) => x.roleKey === id);
    mutate((d) => { d.session.role = id; d.session.user = u?.user || d.session.user; if (u && !u.sites.includes(d.session.site)) d.session.site = u.sites[0]; });
    notify(`Now acting as ${USERS[id].name} · ${USERS[id].label}`);
    nav(id === 'ess' ? '/s-home' : `/${key}`);
  };
  const showNotes = () => {
    setUserMenu(false);
    show('Notifications', db.notes.length ? <ul className="wf-list">{db.notes.map((n, i) => <li key={i}><span>{n.m}</span><small>{n.t.slice(0, 16)}</small></li>)}</ul> : <p className="lead">No notifications</p>,
      { foot: <><button type="button" className="btn s" onClick={() => { mutate((d) => { d.notes = []; }); closeDialog(); }}>Clear all</button><button type="button" className="btn p" onClick={closeDialog}>Close</button></> });
  };
  const Comp = s.Comp;
  return (
    <div className={`app2 ${navOpen ? 'navopen' : ''} ${navHidden ? 'navhidden' : ''}`}>
      {/* Side menu in the iHRMS style: brand, menu search, sections with icons and chevrons, settings and wave at the bottom. */}
      <nav className="side2 no-print" aria-label="Screens">
        <div className="sbrand"><Icon n="wallet" size={28} /><span>iPayroll</span></div>
        <div className="ssearch"><Icon n="search" size={15} /><input placeholder="Search menu..." aria-label="Search menu" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button type="button" className="sclear" aria-label="Clear search" onClick={() => setQ('')}><Icon n="x" size={14} /></button>}</div>
        <div className="smenu">
          {menuEls}
          {q && !menuEls.length && <p className="snone">No menu items match “{q}”.</p>}
        </div>
        <div className="sfoot">
          <button type="button" className="sgrp" aria-pressed={specOn} onClick={() => setSpecOn((v) => !v)} title="Show the business rules for this screen">
            <Icon n="settings" size={18} /><span className="gname">Business Rules</span>
          </button>
          <svg className="swave" viewBox="0 0 240 64" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 30 C 40 14, 80 44, 130 30 S 210 12, 240 26 L240 64 L0 64 Z" />
            <path d="M0 42 C 50 28, 100 56, 150 42 S 220 30, 240 38 L240 64 L0 64 Z" />
          </svg>
        </div>
      </nav>
      {navOpen && <div className="scrim no-print" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <div className="appmain">
      {/* Top bar in the iHRMS style: menu button, Home pill, context pills, notifications and the user chip. */}
      <header className="top no-print">
        <div className="hx-left">
          <button type="button" className="hamb" aria-label="Show or hide the menu" onClick={() => (matchMedia('(max-width: 820px)').matches ? setNavOpen((v) => !v) : setNavHidden((v) => !v))}><Icon n="list" size={20} /></button>
          <Link to={home} className="hx-pill"><Icon n="home" size={18} /><span>Home</span></Link>
        </div>
        <div className="hx-right">
          <label className="hx-sel" title="Unit"><Icon n="building" size={17} /><span className="hx-sel-l">Unit</span>
            {unitLocked ? <select value="x" disabled><option value="x">{curUnit()}</option></select>
              : <select value={site} onChange={(e) => { const v = e.target.value; mutate((d) => { d.session.site = v; }); notify(`Unit: ${db.orgUnits.find((o) => o.code === v)?.name}`); }}>{db.orgUnits.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>}
          </label>
          {role !== 'ess' && (
            <button type="button" className="hx-bell" title={pending ? `${pending} waiting on you` : 'Nothing waiting on you'} aria-label="To-do list" onClick={() => nav('/mss')}>
              <Icon n="bell" size={20} />{pending > 0 && <span className="hx-count">{pending}</span>}
            </button>
          )}
          <div className="hx-userwrap" ref={userRef}>
            <button type="button" className={`hx-userchip ${userMenu ? 'is-open' : ''}`} aria-haspopup="menu" aria-expanded={userMenu} onClick={() => setUserMenu((v) => !v)}>
              <span className="hx-avatar">{initials(me.name)}</span>
              <span className="hx-user-name">{me.name}</span>
              <Icon n="chevDown" size={16} />
            </button>
            {userMenu && (
              <div className="hx-menu" role="menu">
                <div className="hx-menu-who"><b>{me.name}</b><span>{me.label}</span></div>
                <div className="hx-menu-sep" />
                <div className="hx-menu-sub">Acting as</div>
                {Object.values(USERS).map((u) => (
                  <button key={u.id} type="button" role="menuitem" className={`hx-menu-item ${u.id === role ? 'is-on' : ''}`} onClick={() => switchRole(u.id)}><Icon n={u.id === role ? 'checkCircle' : 'user'} size={17} />{u.name} · {u.label}</button>
                ))}
                <button type="button" role="menuitem" className="hx-menu-item" onClick={showNotes}><Icon n="bell" size={17} />Notifications ({db.notes.length})</button>
                <div className="hx-menu-sep" />
                <button type="button" role="menuitem" className="hx-menu-item" onClick={() => { setSpecOn((v) => !v); setUserMenu(false); }}><Icon n="clipboard" size={17} />{specOn ? 'Hide business rules' : 'Business rules'}</button>
                <button type="button" role="menuitem" className="hx-menu-item" onClick={toggleTheme}><Icon n="palette" size={17} />Theme: {theme === 'green' ? 'Green' : 'Blue'}</button>
                <button type="button" role="menuitem" className="hx-menu-item" onClick={resetData}><Icon n="refresh" size={17} />Reset Data</button>
                <div className="hx-menu-sep" />
                <button type="button" role="menuitem" className="hx-menu-item is-danger" onClick={() => mutate((d) => { d.session.user = null; })}><Icon n="logout" size={17} />Sign Out</button>
              </div>
            )}
          </div>
        </div>
      </header>
      <div className={`body ${specOn ? 'spec-on' : ''}`}>
        <main tabIndex={-1}>
          <div className="frame hrms-page">
            {/* Page header = HRMS PageTitle navy band (shared/components/layout/PageTitle.jsx): icon tile, title,
                subtitle, Back (secondary) and the page's main actions (primary). */}
            <div className="hx-band no-print">
              <div className="hx-band-left">
                <div className="hx-band-icon"><Icon n={GROUP_ICON[s.group] || 'clipboard'} size={20} /></div>
                <div className="hx-band-text">
                  <h1 className="hx-band-title" title={s.id}>{titleCase(s.title)}</h1>
                  <p className="hx-band-sub">{s.desc}</p>
                </div>
              </div>
              <div className="hx-band-actions">
                {(HERO_ACTIONS[s.key] || []).filter((a) => a[3]?.first).map(([label, icon, to]) => <button key={label} type="button" className="hrms-btn-primary" onClick={() => nav(typeof to === 'function' ? to() : to)}><Icon n={icon} size={16} />{titleCase(label)}</button>)}
                {/* A page can put its own buttons here with a portal (Salary structure: "All Structures" while one is open). */}
                <span id="hero-slot" className="hx-band-slot" />
                {/* Back to the page the user came from; shown only after moving between pages in the app. */}
                {/* A page can hide it for a while with the body class hide-hero-back (Salary structure, while one is open). */}
                {loc.key !== 'default' && <button type="button" className="candidate-back-btn hrms-btn-secondary" onClick={() => nav(-1)}><Icon n="back" size={16} />Back</button>}
                {(HERO_ACTIONS[s.key] || []).filter((a) => !a[3]?.first).map(([label, icon, to]) => <button key={label} type="button" className="hrms-btn-primary" onClick={() => nav(to)}><Icon n={icon} size={16} />{titleCase(label)}</button>)}
              </div>
            </div>
            <div className="fbody">
              {allowed ? <ErrorBoundary key={`${key}|${site}|${role}`}><Comp key={`${site}|${role}|${loc.search}`} /></ErrorBoundary> : <Callout k="w">Employees can only see their own records. Switch the role from the user menu to open this screen.</Callout>}
            </div>
          </div>
        </main>
        {specOn && (
          <aside className="spec no-print" aria-label="Business rules">
            <button type="button" className="iconbtn" style={{ float: 'right' }} onClick={() => setSpecOn(false)}>Close</button>
            <div className="sid">{s.id}</div>
            <div className="stitle">{s.title}</div>
            <h4>Rules and Validations</h4>
            <ol>{s.rules.map((r) => <li key={r}>{r}</li>)}</ol>
            <h4>Build Notes</h4>
            <div className="kv"><b>API</b><span><code>{s.api}</code></span><b>Tables</b><span><code>{s.tables}</code></span><b>LLD</b><span>{s.lld}</span></div>
          </aside>
        )}
      </div>
      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (this.state.err) return <Callout k="b">This screen hit an error: {String(this.state.err.message)}. Use “Reset data” if it persists.</Callout>;
    return this.props.children;
  }
}
