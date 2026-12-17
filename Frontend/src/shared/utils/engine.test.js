// Engine smoke tests: seed data, payroll run, tax and the maker → reviewer → approver workflow.
// Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSeed } from '../../data/seed.js';
import { bindState, S } from '../store/state.js';
import { approved, processRun, slabTax, salaryFor, emp } from './engine.js';
import { submitRecord, actRecord, pendingFor } from '../store/workflow.js';
import { STEPS, newCycle } from '../store/payrun.js';

const fresh = () => { const db = buildSeed(); bindState(db); return db; };

test('seed builds employees, masters and eight authorised months', () => {
  const db = fresh();
  assert.equal(db.emps.length, 16);
  assert.deepEqual(Object.keys(db.runs).sort(), ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
  assert.ok(approved('paycode').length >= 10);
  assert.equal(STEPS.length, 19);
});

test('new regime: no tax up to 12 lakh taxable (87A rebate), tax above it', () => {
  fresh();
  assert.equal(slabTax(1200000, '2026-27', 'New Regime', 40).total, 0);
  assert.ok(slabTax(1600000, '2026-27', 'New Regime', 40).total > 0);
});

test('salary: gross − deductions = net for every employee', () => {
  fresh();
  S.emps.forEach((e) => {
    const s = salaryFor(emp(e.empNo), '2026-12');
    if (!s || !s.earn) return;
    assert.equal(s.gross - s.totDed, s.net, e.empNo);
  });
  const run = processRun('2026-12', {});
  assert.ok(run.rows.length > 0);
});

test('workflow: initiate → review → approve makes the record approved', () => {
  const db = fresh();
  db.session.role = 'init';
  const id = submitRecord('costCenter', { code: 'CC-T1', name: 'Test centre', isActive: 'Active', lines: [] }, false, 'submit');
  db.session.role = 'rev';
  assert.ok(pendingFor('Reviewer').some(([k, r]) => k === 'costCenter' && r.id === id));
  actRecord('costCenter', id, 'Reviewed', 'ok');
  db.session.role = 'app';
  actRecord('costCenter', id, 'Approved', 'ok');
  assert.ok(approved('costCenter').some((r) => r.id === id));
});

test('cycle: a new cycle completes the create step and moves to step 2', () => {
  fresh();
  const before = S.cycles.length;
  const c = newCycle('2027-01', 'RO Pune', 'IDA', ['IDA']);
  assert.equal(S.cycles.length, before + 1);
  assert.equal(c.steps[0].status, 'Done');
  assert.equal(c.cur, 1);
});
