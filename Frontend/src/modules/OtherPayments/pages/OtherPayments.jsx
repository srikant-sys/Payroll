// Other payments: advance disbursement and leave encashment, each with bank statement and invoice reports
// for the last processed batch.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../../app/providers/StoreProvider.jsx';
import { S } from '../../../shared/store/state.js';
import { addNote, approved, emp, empMatch, encAmt, offNames, offTypes, outstandingOf } from '../../../shared/utils/engine.js';
import { curYM, fD, fM, today } from '../../../shared/utils/format.js';
import { Btn, Btns, Chip, Group, Icon, Table } from '../../../shared/components/ui/ui.jsx';
import { FilterBar, Note, cols } from '../../../shared/components/ui/WfForm.jsx';
import { useBankReport } from '../../../shared/components/ui/BankReport.jsx';

const OFF = [{ k: 'offType', l: 'Office Type', o: () => offTypes() }, { k: 'offName', l: 'Office Name', o: (s) => offNames(s.offType) }];
const E = (x) => emp(x.empNo) || {};
const batchId = (p) => `${p}${Date.now().toString().slice(-6)}`;

function Actions({ onProcess, batch, title }) {
  const nav = useNavigate();
  const report = useBankReport();
  return (
    <Btns style={{ justifyContent: 'flex-end' }}>
      <Btn onClick={() => report({ kind: 'bank', batch, title })}><Icon n="file" size={16} />Bank Statement Report</Btn>
      <Btn onClick={() => report({ kind: 'inv', batch, title })}><Icon n="receipt" size={16} />Invoice Report</Btn>
      <Btn onClick={() => nav('/dash')}>Cancel</Btn>
      <Btn p onClick={onProcess}><Icon n="play" size={16} />Process</Btn>
    </Btns>
  );
}

/* ---------- Advances ---------- */
export function Advances() {
  const { mutate, notify } = useApp();
  const [st, setSt] = useState({});
  const [sel, setSel] = useState([]);
  const rows = approved('advReq').filter((a) => !S.advPaid[a.id] && empMatch(emp(a.empNo), st));
  const paid = approved('advReq').filter((a) => S.advPaid[a.id]);
  const process = () => {
    if (!sel.length) { notify('Select at least one record', 'w'); return; }
    mutate(() => {
      const items = sel.map((id) => { const a = approved('advReq').find((x) => x.id === id); S.advPaid[id] = curYM(); return { id, empNo: a.empNo, type: `${a.advName} Advance`, amount: Number(a.amount) }; });
      S.lastAdv = { id: batchId('ADVB'), on: today(), items };
      addNote(`${items.length} advance payment(s) processed.`);
    });
    setSel([]);
    notify('Request has been processed successfully. Bank Statement and Invoice reports are ready.');
  };
  return (
    <>
      <Group title="Advance Payments" icon="wallet">
        <Note>Approved advance requests waiting for disbursement. Processing marks them paid; recovery starts in the next payroll.</Note>
        <FilterBar defs={OFF} st={st} setSt={setSt} />
      </Group>
      <Table title="Advance Payments" rowKey="id" rows={rows} exportName="Advance_Payments" empty="No data available in table" check selected={sel} onSelect={setSel}
        cols={cols([['Office Type', (a) => E(a).offType], ['Office Name', (a) => E(a).offName], ['Advance Id', (a) => a.id], ['Requested Date', (a) => fD(a.reqDate)], ['Payroll Type Code', (a) => S.empSal[a.empNo]?.payrollType || ''], ['Employee Number', (a) => a.empNo], ['Employee Name', (a) => a.empName], ['Advance Amount', (a) => Number(a.amount), { num: 1 }], ['Type Of Advance', (a) => `${a.advName} Advance`], ['Installments', (a) => a.inst]])} />
      <Actions onProcess={process} batch={S.lastAdv} title="Advance Payments" />
      <Table title="Disbursed advances" rowKey="id" rows={paid} exportName="Disbursed_Advances"
        cols={cols([['Advance Id', (a) => a.id], ['Employee', (a) => `${a.empNo} · ${a.empName}`], ['Type', (a) => a.advName], ['Amount', (a) => Number(a.amount), { num: 1 }], ['Paid In', (a) => fM(S.advPaid[a.id])], ['Outstanding', (a) => (a.closed ? 'Foreclosed' : outstandingOf(a)), { num: 1 }]])} />
    </>
  );
}

/* ---------- Leave Encashment ---------- */
export function LeaveEncashment() {
  const { mutate, notify } = useApp();
  const [st, setSt] = useState({});
  const [sel, setSel] = useState([]);
  const rows = S.encash.filter((x) => empMatch(emp(x.empNo), st));
  const process = () => {
    if (!sel.length) { notify('Select at least one record', 'w'); return; }
    mutate(() => {
      const items = [];
      S.encash.forEach((x) => { if (sel.includes(x.id)) { x.status = 'Processed'; x.processedOn = today(); items.push({ id: x.id, empNo: x.empNo, type: `Leave Encashment (${x.days} days)`, amount: encAmt(x) }); } });
      S.lastEnc = { id: batchId('LEB'), on: today(), items };
      addNote(`${items.length} leave encashment(s) processed.`);
    });
    setSel([]);
    notify('Request has been processed successfully.');
  };
  return (
    <>
      <Group title="Leave Encashment Processing" icon="calendar">
        <Note>Amount = (Basic + DA) ÷ 30 × days encashed.</Note>
        <FilterBar defs={OFF} st={st} setSt={setSt} />
      </Group>
      <Table title="Leave Encashment" rowKey="id" rows={rows} exportName="Leave_Encashment" empty="No data available in table" check selected={sel} onSelect={setSel} canCheck={(x) => x.status !== 'Processed'}
        cols={cols([['Request Id', (x) => x.id], ['Office Type', (x) => E(x).offType], ['Office Name', (x) => E(x).offName], ['Requested Date', (x) => fD(x.reqDate)], ['Payroll Type', (x) => x.payrollType], ['Employee Number', (x) => x.empNo], ['Employee Name', (x) => E(x).name], ['Basic Plus DA', (x) => encAmt({ empNo: x.empNo, days: 30 }), { num: 1 }], ['Leave Type', (x) => x.leaveType], ['Leave Encashed', (x) => x.days], ['Amount', (x) => encAmt(x), { num: 1 }], ['Status', (x) => x.status, { node: (x) => <Chip s={x.status} k={x.status === 'Processed' ? 'ok' : 'w'} /> }]])} />
      <Actions onProcess={process} batch={S.lastEnc} title="Leave Encashment" />
    </>
  );
}
