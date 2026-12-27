// Time per sign-in (docs/method.md section 6, "Thời gian").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeSummary } from '../../harness/timing.mjs';

const row = (session, ms, cohort = 'stale') => ({ cohort, session, ms });

test('each run gives its median, then the spread is taken over the runs', () => {
  const runs = [
    { study: 'main', arm: 'change', rows: [row(2, 10), row(3, 20), row(4, 900)] },
    { study: 'main', arm: 'change', rows: [row(2, 30), row(3, 40), row(4, 50)] },
    { study: 'main', arm: 'change', rows: [row(2, 60), row(3, 60), row(4, 60)] },
  ];
  assert.deepEqual(timeSummary(runs).main.change.stale.laterSessions, { median: 40, min: 20, max: 60, n: 3, identical: false });
});

test('session 1, where the signal is sent, is kept apart from the later sessions', () => {
  const t = timeSummary([{ study: 'main', arm: 'change', rows: [row(1, 300), row(2, 100)] }]).main.change.stale;
  assert.equal(t.firstSession.median, 300);
  assert.equal(t.laterSessions.median, 100);
});

test('studies, arms and cohorts do not mix', () => {
  const t = timeSummary([
    { study: 'main', arm: 'baseline', rows: [row(2, 1), row(2, 2, 'valid')] },
    { study: 'remedy', arm: 'baseline', rows: [row(2, 3)] },
  ]);
  assert.equal(t.main.baseline.stale.laterSessions.median, 1);
  assert.equal(t.main.baseline.valid.laterSessions.median, 2);
  assert.equal(t.remedy.baseline.stale.laterSessions.median, 3);
});

test('a row without a time is an error, not a silent gap', () => {
  assert.throws(() => timeSummary([{ study: 'main', arm: 'change', rows: [{ cohort: 'stale', session: 2 }] }]), /ms/);
});
