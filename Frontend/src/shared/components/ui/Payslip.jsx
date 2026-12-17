// Monthly payslip (earnings / deductions, arrears, net pay, advance instalments and FY-to-date figures),
// and a hook that opens it in a dialog with Download (print / save as PDF).
import { useRef } from 'react';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../store/state.js';
import { emp } from '../../utils/engine.js';
import { amt, fD, fyOf, monName, rs, today } from '../../utils/format.js';
import { printElement } from '../../utils/pdf.js';
import { Icon } from './ui.jsx';

export function Payslip({ empNo, ym, s }) {
  const e = emp(empNo); const m = S.empSal[e.empNo] || {}; const fy = fyOf(ym);
  const n = Math.max(s.earn.length, s.ded.length);
  const ytd = Object.keys(S.runs).filter((k) => fyOf(k) === fy && k <= ym).map((k) => S.runs[k].rows.find((r) => r.empNo === e.empNo)).filter((r) => r && r.earn);
  const ysum = (lbl) => ytd.reduce((a, r) => a + (r.ded || []).filter((d) => d[0] === lbl).reduce((x, d) => x + d[1], 0), 0);
  const info = [['Name', e.name], ['CPF/GPF No.', e.cpf], ['Designation', e.desig], ['Retirement Date', fD(e.dor)], ['PAN No.', e.pan || '—'], ['Pay Band / Grade', e.grade], ['Basic Pay', rs(e.basic)], ['Date of Birth', fD(e.dob)], ['Pattern', m.salaryType || ''], ['Days Paid', 30 - (s.lwp || 0)], ['Section / Division', `${e.section} / ${e.div}`], ['Bank A/c', e.bank || '—'], ['Category', e.cat], ['Tax Regime', s.regime || 'New Regime']];
  const ytdRows = [['Gross Earnings', ytd.reduce((x, r) => x + r.gross, 0)], ['Income Tax', ysum('Income Tax (TDS)')], ['CPF', ysum('CPF Deduction')]];
  return (
    <div className="wf-slip">
      <div className="wf-slip-date">{fD(today())}</div>
      <h3>iPAYROLL SYSTEM</h3>
      <p className="wf-slip-unit">{e.offName}</p>
      <div className="wf-slip-bar"><span>Emp. No. {e.empNo}</span><span>PAYSLIP FOR {monName(ym).toUpperCase()}</span><span>{s.status || ''}</span></div>
      <div className="wf-slip-info">{info.map(([l, v]) => <div key={l}><b>{l}:</b><span>{v}</span></div>)}</div>
      <table className="wf-doc-table">
        <thead><tr><th>Earnings</th><th className="n">Amount</th><th>Deductions</th><th className="n">Amount</th></tr></thead>
        <tbody>
          {Array.from({ length: n }, (_, i) => (
            <tr key={i}><td>{s.earn[i]?.[0] || ''}</td><td className="n">{s.earn[i] ? amt(s.earn[i][1]) : ''}</td><td>{s.ded[i]?.[0] || ''}</td><td className="n">{s.ded[i] ? amt(s.ded[i][1]) : ''}</td></tr>
          ))}
          <tr><td><b>Total Earnings</b></td><td className="n"><b>{amt(s.gross - (s.arrear || 0))}</b></td><td><b>Total Deduction</b></td><td className="n"><b>{amt(s.totDed)}</b></td></tr>
          <tr><td>Arrears Earnings</td><td className="n">{amt(s.arrear || 0)}</td><td>Arrears Deduction</td><td className="n">0</td></tr>
          <tr><td><b>Gross Earnings</b></td><td className="n"><b>{amt(s.gross)}</b></td><td><b>Gross Deduction</b></td><td className="n"><b>{amt(s.totDed)}</b></td></tr>
          <tr className="wf-slip-net"><td colSpan={3}><b>NET PAYMENT</b></td><td className="n"><b>{rs(s.net)}</b></td></tr>
        </tbody>
      </table>
      <table className="wf-doc-table" style={{ marginTop: 8 }}>
        <thead><tr><th>Advance (installments)</th><th>Paid / Total</th><th className="n">EMI</th><th>YTD (FY {fy})</th><th className="n">Amount</th></tr></thead>
        <tbody>
          {[0, 1, 2].map((i) => { const a = (s.adv || [])[i]; const y = ytdRows[i]; return <tr key={i}><td>{a ? a.type : i ? '' : '—'}</td><td>{a ? `${a.paid} / ${a.total}` : ''}</td><td className="n">{a ? amt(a.emi) : ''}</td><td>{y[0]}</td><td className="n">{amt(y[1])}</td></tr>; })}
        </tbody>
      </table>
      <p className="wf-slip-foot">* This is a computer-generated payslip and does not require a signature. Dummy data for demonstration purposes.</p>
    </div>
  );
}

// A payslip with its Download button, for screens that show it inline.
export function PayslipPanel({ empNo, ym, s }) {
  const ref = useRef(null);
  return (
    <div className="wf-doc-wrap">
      <div className="btns no-print" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn p hrms-btn-primary" onClick={() => printElement(ref.current, `Payslip ${empNo} ${ym}`)}><Icon n="print" size={16} />Download</button></div>
      <div ref={ref}><Payslip empNo={empNo} ym={ym} s={s} /></div>
    </div>
  );
}

// openSlip(empNo, ym): shows the processed payslip of that month in a dialog.
// eslint-disable-next-line react-refresh/only-export-components -- the hook opens the dialog defined in this file
export function useSlip() {
  const { show } = useApp();
  return (empNo, ym) => {
    const r = S.runs[ym]?.rows.find((x) => x.empNo === empNo);
    if (!r || !r.earn) return;
    show(`Payslip · ${empNo} · ${monName(ym)}`, <PayslipPanel empNo={empNo} ym={ym} s={r} />, { wide: true });
  };
}
