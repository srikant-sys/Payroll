// Bank statement / invoice report for a processed payment batch (advances, leave encashment, salary bank advice).
// batch: { id, on, items: [{ id, empNo, type, amount }] }.
import { useRef } from 'react';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { emp } from '../../utils/engine.js';
import { amt, fD, rs } from '../../utils/format.js';
import { printElement } from '../../utils/pdf.js';
import { Icon } from './ui.jsx';

const HEAD = {
  bank: ['S.No.', 'Employee Number', 'Beneficiary Name', 'Account Number', 'IFSC', 'Amount', 'Mode'],
  inv: ['S.No.', 'Reference', 'Employee Number', 'Employee Name', 'Payment Type', 'Amount', 'Date'],
};

export function BankReport({ kind, batch, title }) {
  const items = batch?.items || [];
  const tot = items.reduce((a, x) => a + Number(x.amount || 0), 0);
  const rows = items.map((x, i) => {
    const e = emp(x.empNo) || { empNo: x.empNo, name: '' };
    return kind === 'bank'
      ? [i + 1, e.empNo, e.name, e.bank || 'MISSING', e.ifsc || '', rs(x.amount), 'NEFT']
      : [i + 1, x.id, e.empNo, e.name, x.type, rs(x.amount), fD(batch.on)];
  });
  return (
    <div className="wf-doc">
      <h3>{kind === 'bank' ? 'Bank Statement Report' : 'Invoice Report'} · {title}</h3>
      <p className="wf-note">Batch {batch.id} · processed {fD(batch.on)} · {items.length} payment(s) · total {rs(tot)}</p>
      <div className="wf-doc-table-wrap">
        <table className="wf-doc-table">
          <thead><tr>{HEAD[kind].map((h) => <th key={h} className={h === 'Amount' ? 'n' : ''}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r[0]}>{r.map((v, j) => <td key={j} className={HEAD[kind][j] === 'Amount' ? 'n' : ''}>{v === 'MISSING' ? <b className="wf-bad">MISSING</b> : v}</td>)}</tr>)}
            {!rows.length && <tr><td colSpan={7} className="empty">No data available in table</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr><td colSpan={5}><b>Total</b></td><td className="n"><b>{amt(tot)}</b></td><td /></tr></tfoot>}
        </table>
      </div>
    </div>
  );
}

function BankReportPanel(props) {
  const ref = useRef(null);
  return (
    <div className="wf-doc-wrap">
      <div className="btns no-print" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn p hrms-btn-primary" onClick={() => printElement(ref.current, props.title)}><Icon n="print" size={16} />Print / Save PDF</button>
      </div>
      <div ref={ref}><BankReport {...props} /></div>
    </div>
  );
}

// open({ kind: 'bank' | 'inv', batch, title }): shows the report in a dialog.
// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its dialog
export function useBankReport() {
  const { show, notify } = useApp();
  return ({ kind, batch, title }) => {
    if (!batch || !batch.items?.length) { notify('Process at least one record first', 'w'); return; }
    show(kind === 'bank' ? `Bank Statement Report · ${title}` : `Invoice Report · ${title}`, <BankReportPanel kind={kind} batch={batch} title={title} />, { printable: false, wide: true });
  };
}
