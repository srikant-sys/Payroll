// Income tax slab master (combined view): approved IT slabs by FY / regime / age band with a tax calculator,
// professional tax by state, and rebates / section limits. Changes go through the workflow screens (m-itSlab, m-profTax, m-itSection).
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Btn, Btns, Group, Tabs } from '../../../shared/components/ui/ui.jsx';
import { Alert, Note, Tag, Req } from '../../../shared/components/ui/WfForm.jsx';
import { approved, fyOpts, slabTax, U } from '../../../shared/utils/engine.js';
import { S } from '../../../shared/store/state.js';
import { curYM, fD, fyOf, inr, num, today } from '../../../shared/utils/format.js';
import { OFFICES } from '../../../data/constants.js';

const BANDS = [{ v: '0', l: 'Below 60', lo: 0 }, { v: '60', l: '60 to 79 (Senior citizen)', lo: 60 }, { v: '80', l: '80 and above (Super senior)', lo: 80 }];
const TABS = [['it', 'Income tax'], ['pt', 'Professional tax'], ['sec', 'Rebates']];
const isPending = (k, id) => { const r = (S.data[k] || []).find((x) => x.id === id); return r && r.status !== 'Approved'; };
const pendN = (k) => (S.data[k] || []).filter((r) => ['Pending Review', 'Pending Approval', 'Reverted', 'Draft'].includes(r.status)).length;
const amtTo = (v) => (Number(v) >= 99999999 ? 'and above' : num(v));
const inBand = (s, lo) => Number(s.fromAge) <= lo && Number(s.toAge) >= lo;

// Shared UI state across tab switches (the wireframe kept it in PF.itm).
let memo = null;

export function TaxSlabMaster() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = TABS.some((t) => t[0] === sp.get('tab')) ? sp.get('tab') : 'it';
  const [st, setStRaw] = useState(() => memo || { fy: fyOf(curYM()), regime: 'New Regime', band: '0', state: 'Maharashtra', sfy: fyOf(curYM()), calc: 1200000 });
  const setSt = (p) => setStRaw((o) => { memo = { ...o, ...p }; return memo; });
  const init = U().role === 'Initiator';
  const band = BANDS.find((b) => b.v === st.band) || BANDS[0];

  const rowAct = (k, id, editLabel = 'Edit') => (isPending(k, id) ? <Tag>Change pending</Tag>
    : init ? <Btn s onClick={() => nav(`/m-${k}?edit=${id}`)}>{editLabel}</Btn> : <Btn s onClick={() => nav(`/m-${k}?view=${id}`)}>View</Btn>);
  const foot = (k, addLabel) => (
    <Btns style={{ justifyContent: 'space-between', marginTop: 12 }}>
      {init ? <Btn p onClick={add}>{addLabel}</Btn> : <span />}
      <Btn s onClick={() => nav(`/m-${k}`)}>Requests &amp; approvals{pendN(k) > 0 && <Tag>{pendN(k)} pending</Tag>}</Btn>
    </Btns>
  );
  const fySel = (k) => (
    <div className="fld"><label htmlFor={`tm-${k}`}>Financial year<Req /></label>
      <select id={`tm-${k}`} value={st[k]} onChange={(e) => setSt({ [k]: e.target.value })}>{fyOpts().map((f) => <option key={f}>{f}</option>)}</select></div>
  );

  // "Add slab" opens the workflow form prefilled from the current selection.
  function add() {
    const fyr = approved('finYear').find((f) => f.fy === st.fy);
    let to; let prefill;
    if (tab === 'it') {
      const last = approved('itSlab').filter((s) => s.fy === st.fy && s.regime === st.regime && inBand(s, band.lo)).sort((a, b) => b.toAmt - a.toAmt)[0];
      to = '/m-itSlab?new=1';
      prefill = { fy: st.fy, taxCat: 'All', regime: st.regime, fromAge: String(st.regime === 'New Regime' ? 0 : band.lo), toAge: String(st.regime === 'New Regime' ? 120 : band.lo === 0 ? 59 : band.lo === 60 ? 79 : 120), fromAmt: last && Number(last.toAmt) < 99999999 ? String(Number(last.toAmt) + 1) : '', rebate: '0', surcharge: '0', cess: '4', effFrom: fyr?.start || '', isActive: 'Active' };
    } else if (tab === 'pt') { to = '/m-profTax?new=1'; prefill = { state: st.state, periodicity: 'Monthly', effFrom: today(), isActive: 'Active' }; }
    else { to = '/m-itSection?new=1'; prefill = { fy: st.sfy, isActive: 'Active' }; }
    nav(to, { state: { prefill } });
  }

  let body = null;
  if (tab === 'it') {
    const isNew = st.regime === 'New Regime';
    const rows = approved('itSlab').filter((s) => s.fy === st.fy && s.regime === st.regime && inBand(s, band.lo)).sort((a, b) => a.fromAmt - b.fromAmt);
    const fyr = approved('finYear').find((f) => f.fy === st.fy);
    const reb = rows.find((r) => Number(r.rebate) > 0);
    const c = Number(st.calc) || 0; const std = Number(fyr?.stdDed || 75000); const age = band.lo + 1;
    const tN = slabTax(Math.max(0, c - std), st.fy, 'New Regime', age); const tO = slabTax(Math.max(0, c - std), st.fy, 'Old Regime', age);
    body = (
      <>
        <div className="grid c3">
          {fySel('fy')}
          <div className="fld"><label>Regime<Req /></label><div className="radios">{['New Regime', 'Old Regime'].map((v) => <label key={v}><input type="radio" name="tmReg" checked={st.regime === v} onChange={() => setSt({ regime: v })} /> {v}</label>)}</div></div>
          <div className="fld"><label htmlFor="tm-band">Age band<Req /></label><select id="tm-band" value={st.band} onChange={(e) => setSt({ band: e.target.value })}>{BANDS.map((b) => <option key={b.v} value={b.v}>{b.l}</option>)}</select></div>
        </div>
        <div className="wf-chips2">
          <span>Standard deduction <b>{inr(std)}</b></span>
          {reb && <span>Rebate u/s 87A <b>up to {inr(reb.rebate)}</b> · tax-free up to <b>{inr(isNew ? 1200000 : 500000)}</b> taxable</span>}
          <span>Health &amp; education cess <b>{rows[0]?.cess || 4}%</b></span>
          {isNew && <span>Same slabs for every age under New Regime</span>}
        </div>
        <table className="wf-doc-table">
          <thead><tr><th>S.No.</th><th className="num">Amount from</th><th className="num">Amount to</th><th className="num">Rate %</th><th>Actions</th></tr></thead>
          <tbody>{rows.length ? rows.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td className="num">{num(r.fromAmt)}</td><td className="num">{amtTo(r.toAmt)}</td><td className="num">{r.taxPct}</td><td>{rowAct('itSlab', r.id)}</td></tr>)
            : <tr><td colSpan={5} className="empty">No slabs defined for {st.regime}, {band.l}, FY {st.fy}.{init && ' Use “Add slab” to create them.'}</td></tr>}</tbody>
        </table>
        {foot('itSlab', '+ Add slab')}
        <div className="wf-calc">
          <div>
            <h3>Try it: tax on an annual salary</h3>
            <Note>Uses the approved slabs above for FY {st.fy} ({band.l}), after the {inr(std)} standard deduction. Old Regime figure ignores declarations.</Note>
            <div className="fld"><label htmlFor="tm-calc">Annual gross salary (₹)</label><input id="tm-calc" type="number" min="0" step="10000" value={st.calc} onChange={(e) => setSt({ calc: Number(e.target.value) || 0 })} /></div>
          </div>
          <div className="wf-cmp">
            {[['New regime', tN], ['Old regime', tO]].map(([l, t]) => (
              <div key={l} className={(l === 'New regime') === (tN.total <= tO.total) ? 'win' : ''}>
                <small>{l}</small><b>{inr(t.total)}</b>
                <span>Tax {num(t.tax)} − rebate {num(t.rebate)} + cess {num(t.cess)}</span>
                <span>{inr(Math.round(t.total / 12))} per month</span>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }
  if (tab === 'pt') {
    const states = [...new Set(approved('profTax').map((p) => p.state))].sort();
    const state = states.includes(st.state) ? st.state : states[0] || '';
    const rows = approved('profTax').filter((p) => p.state === state).sort((a, b) => a.from - b.from);
    const none = rows.length > 0 && rows.every((r) => Number(r.amount) === 0);
    body = (
      <>
        <div className="grid c2">
          <div className="fld"><label htmlFor="tm-state">State<Req /></label><select id="tm-state" value={state} onChange={(e) => setSt({ state: e.target.value })}>{states.map((s) => <option key={s}>{s}</option>)}</select></div>
          <Note>Professional tax is deducted from monthly gross earnings as per the state slab. Employees are matched by the state of their unit.</Note>
        </div>
        {none && <Alert k="inf">No professional tax is levied in {state} – the slab is kept at ₹0 so the payroll check passes.</Alert>}
        <table className="wf-doc-table">
          <thead><tr><th>S.No.</th><th className="num">Monthly gross from</th><th className="num">Monthly gross to</th><th className="num">Tax amount (₹)</th><th>Periodicity</th><th>Effective from</th><th>Actions</th></tr></thead>
          <tbody>{rows.length ? rows.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td className="num">{num(r.from)}</td><td className="num">{amtTo(r.to)}</td><td className="num">{num(r.amount)}</td><td>{r.periodicity}</td><td>{fD(r.effFrom)}</td><td>{rowAct('profTax', r.id)}</td></tr>)
            : <tr><td colSpan={7} className="empty">No slabs for this state.</td></tr>}</tbody>
        </table>
        <Note>Employees in this state: {S.emps.filter((e) => e.state === state).length} · units: {OFFICES.filter((o) => o.state === state).map((o) => o.n).join(', ') || 'none'}</Note>
        {foot('profTax', '+ Add slab')}
      </>
    );
  }
  if (tab === 'sec') {
    const rows = approved('itSection').filter((s) => s.fy === st.sfy);
    const items = (s) => (s.section === 'Section 10' ? approved('sec10').filter((i) => i.fy === st.sfy) : s.section === 'Section 24' ? approved('sec24').filter((i) => i.fy === st.sfy) : approved('chapVIA').filter((i) => i.fy === st.sfy && i.section === s.section));
    const link = (s) => (s.section === 'Section 10' ? '/m-sec10' : s.section === 'Section 24' ? '/m-sec24' : '/m-chapVIA');
    const R87 = ['New Regime', 'Old Regime'].map((g) => { const sl = approved('itSlab').filter((s) => s.fy === st.sfy && s.regime === g && Number(s.rebate) > 0); return { g, max: sl.length ? Math.max(...sl.map((s) => Number(s.rebate))) : 0, upto: g === 'New Regime' ? 1200000 : 500000, id: sl[0]?.id }; });
    body = (
      <>
        <div className="grid c2">
          {fySel('sfy')}
          <Note>Rebates reduce the tax payable; section limits cap what employees can declare in their IT declaration.</Note>
        </div>
        <h3 className="wf-subh">Rebate under section 87A</h3>
        <table className="wf-doc-table">
          <thead><tr><th>S.No.</th><th>Regime</th><th className="num">Taxable income up to (₹)</th><th className="num">Maximum rebate (₹)</th><th>Effect</th><th>Actions</th></tr></thead>
          <tbody>{R87.map((x, i) => <tr key={x.g}><td>{i + 1}</td><td><b>{x.g}</b></td><td className="num">{num(x.upto)}</td><td className="num">{num(x.max)}</td><td>{x.max ? `No tax payable up to ${inr(x.upto)} taxable income` : 'No rebate configured'}</td><td>{x.id && init && <Btn s onClick={() => setSp({ tab: 'it' })}>View slabs</Btn>}</td></tr>)}</tbody>
        </table>
        <h3 className="wf-subh">Deduction limits by section</h3>
        <table className="wf-doc-table">
          <thead><tr><th>S.No.</th><th>Section</th><th className="num">Section limit (₹)</th><th>Declarable items</th><th>Actions</th></tr></thead>
          <tbody>{rows.length ? rows.map((s, i) => {
            const it = items(s);
            return (
              <tr key={s.id}><td>{i + 1}</td><td><b>{s.section}</b></td><td className="num">{Number(s.limit) >= 99999999 ? 'No limit' : num(s.limit)}</td>
                <td>{it.length ? it.map((x) => <Tag key={x.id}>{x.itemCode} {x.itemDesc}</Tag>) : <span className="muted">No items yet</span>} <Link to={link(s)} className="wf-small">manage</Link></td>
                <td>{isPending('itSection', s.id) ? <Tag>Change pending</Tag> : init ? <Btn s onClick={() => nav(`/m-itSection?edit=${s.id}`)}>Edit</Btn> : null}</td></tr>
            );
          }) : <tr><td colSpan={5} className="empty">No sections for this year.</td></tr>}</tbody>
        </table>
        {foot('itSection', '+ Add section')}
      </>
    );
  }

  return (
    <Group title="Income tax slab master" icon="receipt">
      <p className="lead">Financial-year tax rules by regime, plus professional tax by state.</p>
      <Tabs tabs={TABS.map(([, l]) => [l, null])} active={TABS.findIndex((t) => t[0] === tab)} onChange={(i) => setSp({ tab: TABS[i][0] })} />
      <div className="wf-tm">{body}</div>
    </Group>
  );
}
