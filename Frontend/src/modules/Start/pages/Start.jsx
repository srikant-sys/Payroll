// Start: sign-in (same as the HRMS Frontend), home tiles and the manager dashboard.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp, logAudit } from '../../../app/providers/StoreProvider.jsx';
import { Btn, Btns, Callout, F, FormBody, Group, Icon, StatCards, useForm } from '../../../shared/components/ui/ui.jsx';
import { ROLE_USERS } from '../../../data/seed.js';
import { rule } from '../../../shared/utils/params.js';
import { unit, U, emp, inUnit, curUnit } from '../../../shared/utils/engine.js';
import { CFG, ORDER, pendingFor } from '../../../shared/store/workflow.js';
import { S } from '../../../shared/store/state.js';
import { fD, fM, inr } from '../../../shared/utils/format.js';
import { CycleStatusCard } from '../../MonthlyPayroll/pages/PayrollCycle.jsx';

const newCaptcha = () => Array.from({ length: 5 }, () => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 32)]).join('');
const PASSWORD = 'demo@123', OTP = '123456';

export function Login() {
  const { db, mutate, notify } = useApp();
  const form = useForm({ user: '', password: '', site: '', captcha: '', otp: '' });
  const [captcha, setCaptcha] = useState(newCaptcha);
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState('');
  const nav = useNavigate();
  const u = db.users.find((x) => x.user === form.values.user.trim());
  const sites = (u?.sites || []).map((code) => ({ v: code, l: `${unit(db, code)?.name} (${code})` }));
  const needOtp = u?.twoFA === 'Yes';
  const fields = [
    F('user', 'User ID*', 'text', { ph: 'e.g. a.sharma or 276401' }),
    { ...F('password', 'Password*'), type: 'password' },
    F('site', 'Login location*', sites.length ? sites : [{ v: '', l: 'Enter your user ID first' }], { note: 'Only sites mapped to this user are listed.' }),
    ...(needOtp ? [F('otp', 'One-time password*', 'text', { ph: 'Sent to registered mobile', note: `Demo OTP: ${OTP}` })] : []),
  ];
  const fill = (user) => {
    const x = db.users.find((a) => a.user === user);
    form.setValues({ ...form.values, user, password: PASSWORD, site: x.sites[0], captcha: attempts ? '' : form.values.captcha, otp: x.twoFA === 'Yes' ? OTP : '' });
    setError('');
  };
  const submit = (e) => {
    e.preventDefault();
    if (!form.validate(fields)) return;
    const name = form.values.user.trim();
    const fails = db.loginFails[name];
    if (fails?.until > Date.now()) { setError(`Account locked after ${rule(db, 'loginMaxFails')} failed attempts. Try again in ${Math.ceil((fails.until - Date.now()) / 60000)} minutes.`); return; }
    const fail = (msg) => {
      setAttempts((a) => a + 1);
      setCaptcha(newCaptcha());
      form.set('captcha', '');
      mutate((d) => {
        const f = d.loginFails[name] || { n: 0 };
        f.n += 1;
        if (f.n >= rule(d, 'loginMaxFails')) { f.until = Date.now() + rule(d, 'loginLockMinutes') * 60000; f.n = 0; }
        d.loginFails[name] = f;
      });
      setError((fails?.n || 0) + 1 >= rule(db, 'loginMaxFails') ? `Account locked after ${rule(db, 'loginMaxFails')} failed attempts for ${rule(db, 'loginLockMinutes')} minutes.` : msg);
    };
    if (attempts > 0 && form.values.captcha.toUpperCase() !== captcha) { fail('The captcha did not match.'); return; }
    if (!u || form.values.password !== PASSWORD) { fail('User ID or password is not correct.'); return; }
    if (needOtp && form.values.otp !== OTP) { fail('The one-time password is not correct.'); return; }
    mutate((d) => {
      d.session.user = u.user;
      d.session.role = u.roleKey;
      d.session.site = form.values.site;
      delete d.loginFails[name];
      logAudit(d, 'Session', u.user, 'Sign in', `Location ${form.values.site}`);
    });
    notify(`Welcome, ${u.name}`);
    nav(u.roleKey === 'ess' ? '/s-home' : '/dash');
  };
  return (
    <div className="login-page">
      <div className="login">
        <div className="l"><div><div className="logo">iONE</div><b>iONE IT SOLUTIONS Pvt Ltd</b><br />Payroll Management System<br /><span className="hi">वेतन प्रणाली</span></div></div>
        <form className="r" onSubmit={submit}>
          <h1>Sign In</h1>
          <p className="lead">Use your HRMS user ID.</p>
          {error && <Callout k="b">{error}</Callout>}
          <PasswordAwareBody form={form} fields={fields} />
          {attempts > 0 && (
            <div className="fld" style={{ marginTop: 10 }}>
              <label htmlFor="cap">Captcha<b className="req">*</b></label>
              <div style={{ display: 'flex', gap: 8 }}>
                <div className="captcha" aria-label={`Captcha ${captcha}`}>{captcha}</div>
                <input id="cap" placeholder="Enter the characters" value={form.values.captcha} onChange={(e) => form.set('captcha', e.target.value)} />
              </div>
            </div>
          )}
          <Btns style={{ marginTop: 14 }}>
            <button type="submit" className="btn p">Sign In</button>
            <Btn s onClick={() => notify('A reset link would go to the registered email. Demo password: demo@123', 'w')}>Forgot password</Btn>
          </Btns>
          <small className="muted">Session expires after {rule(db, 'idleMinutes')} minutes of inactivity.</small>
          <h3>Demo Accounts</h3>
          <div className="demo-users">{Object.values(ROLE_USERS).map((r) => <Btn s key={r.user} onClick={() => fill(r.user)}>{r.label}</Btn>)}</div>
          <small className="muted">Fills the form. Password for all: {PASSWORD}</small>
        </form>
      </div>
    </div>
  );
}
const PasswordAwareBody = ({ form, fields }) => (
  <div className="grid c1">
    {fields.map((f) => (f.type === 'password' ? (
      <div className={`fld ${form.errors[f.n] ? 'has-err' : ''}`} key={f.n}>
        <label htmlFor="pw">{f.l}<b className="req">*</b></label>
        <input id="pw" type="password" placeholder="Enter password" autoComplete="current-password" value={form.values[f.n]} onChange={(e) => form.set(f.n, e.target.value)} />
        {form.errors[f.n] && <small className="err">{form.errors[f.n]}</small>}
      </div>
    ) : <FormBody key={f.n} form={form} fields={[f]} cols={1} />))}
  </div>
);

// Home: welcome band and module tiles (tiles outside payroll are shown dimmed).
const TILES = [
  ['Employee Dashboard', 's-home', 'user'], ['Manager Dashboard', 'mss', 'activity', 1], ['Payroll Masters', 'm-payrollType', 'layers', 1],
  ['Payroll Cycle', 'cycles', 'wallet', 1], ['Salary Slip', 'slip', 'file'], ['Reports Hub', 'rpts', 'activity'], ['Advance Request', 'm-advReq', 'rupee'],
  ['IT Declaration', 'itd', 'checkCircle'], ['Stop Payment', 'stopPay', 'ban', 1], ['Attendance', '', 'calendar'], ['Leave', '', 'calendar'],
  ['Reimbursement', '', 'receipt'], ['Directory', '', 'users'],
];
export function Dashboard() {
  const { notify } = useApp();
  const nav = useNavigate();
  const u = U();
  const ess = u.role === 'Employee';
  return (
    <>
      <section className="wf-welcome">
        <h1>Welcome, {u.name}</h1>
        <p>{u.desig} · acting as <b>{u.label}</b>. Pick a module to continue.</p>
      </section>
      <div className="wf-tiles">
        {TILES.filter((t) => !t[3] || !ess).map(([l, to, ic]) => {
          const dest = to === 'itd' && ess ? 'myItd' : to;
          return (
            <button type="button" key={l} className={`wf-tile ${dest ? '' : 'dim'}`} onClick={() => (dest ? nav(`/${dest}`) : notify('Outside the Payroll module', 'w'))}>
              <Icon n={ic} size={30} /><span>{l}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

// Manager dashboard: KPIs, to-do list by module, reminders, net pay by office, cycle status and recent activity.
const MODE_Q = { init: 'tab=init', rev: 'tab=rev', app: 'tab=app' };
export function ManagerDashboard() {
  const { db } = useApp();
  const nav = useNavigate();
  const u = U();
  const role = u.role === 'Employee' ? 'Initiator' : u.role;
  const P = pendingFor(role);
  const months = Object.keys(db.runs).sort();
  const lm = months[months.length - 1];
  const run = db.runs[lm];
  const byMod = {};
  P.forEach(([k, , p]) => { byMod[k] = byMod[k] || { n: 0, p }; byMod[k].n += 1; });
  const byOff = {};
  (run?.rows || []).filter((r) => inUnit(emp(r.empNo))).forEach((r) => { const o = emp(r.empNo).offName; byOff[o] = (byOff[o] || 0) + r.net; });
  const mx = Math.max(1, ...Object.values(byOff));
  const allPend = ORDER.map((k) => [k, (db.data[k] || []).filter((r) => ['Pending Review', 'Pending Approval'].includes(r.status)).length]).filter((x) => x[1]);
  const scoped = S.emps.filter(inUnit);
  return (
    <>
      <StatCards items={[
        { v: scoped.length, l: `Employees · ${curUnit() || 'All Units'}` },
        { v: `${scoped.filter((e) => db.empSal[e.empNo]).length}/${scoped.length}`, l: 'Salary type mapped' },
        { v: P.length, l: role === 'Initiator' ? 'Awaiting your correction' : 'Awaiting your action' },
        { v: run ? inr(run.rows.reduce((a, r) => a + r.net, 0)) : '—', l: `Net pay · ${lm ? fM(lm) : '—'}` },
      ]} />
      <div className="wf-two">
        <Group title="To-Do List" icon="tasks" right={<span className="muted">{u.label}</span>}>
          {Object.keys(byMod).length ? (
            <ul className="wf-list">{Object.entries(byMod).map(([k, v]) => <li key={k}><Link to={`/m-${k}?${MODE_Q[v.p]}`}>{CFG[k].title}</Link><b>{v.n}</b></li>)}</ul>
          ) : <p className="wf-note">Nothing waiting for {u.label}. Try switching the role from the user menu.</p>}
        </Group>
        <Group title="Reminders For Pending Requests" icon="bell">
          <ul className="wf-list">{allPend.length ? allPend.map(([k, n]) => <li key={k}><span>{CFG[k].title}</span><b>{n}</b></li>) : <li>No pending requests</li>}</ul>
        </Group>
      </div>
      <div className="wf-two">
        <Group title={`Net pay by office · ${lm ? fM(lm) : ''}`} icon="activity">
          {Object.keys(byOff).length ? (
            <div className="wf-bars">{Object.entries(byOff).map(([o, v]) => <div key={o}><span>{o}</span><i style={{ width: `${(v / mx) * 100}%` }} /><b>{inr(v)}</b></div>)}</div>
          ) : <p className="wf-note">No payroll run yet</p>}
          <Btns style={{ marginTop: 12 }}><Btn p onClick={() => nav('/payProc')}>Payroll Processing</Btn><Btn s onClick={() => nav('/reconcile')}>Reconcile</Btn></Btns>
        </Group>
        <CycleStatusCard />
      </div>
      <Group title="Recent activity" icon="clock">
        <ul className="wf-list">{db.notes.slice(0, 7).map((n, i) => <li key={i}><span>{n.m}</span><small className="muted">{fD(n.t.slice(0, 10))}</small></li>)}</ul>
      </Group>
    </>
  );
}
