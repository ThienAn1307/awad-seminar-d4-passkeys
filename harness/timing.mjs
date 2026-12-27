// npm run timing -- results/<timestamp>
//
// Time per sign-in (docs/method.md section 6), read from the raw logs of a finished run and
// written next to them as timing.json. It drives no browser and changes no other file. `ms`
// covers the page load, the WebAuthn calls, the server's answers and the awaited signal, on
// localhost with instant typing: it is the machine's time, not a person's.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spread } from './summarize.mjs';
import { writeJson } from './results.mjs';

// runs: [{ study, arm, rows }], valid executions only. Each run gives its median session; the
// spread is over the runs, as for every other metric (method.md section 9).
export function timeSummary(runs) {
  const medians = {}; // study > arm > cohort > phase > [one median per run]
  for (const { study, arm, rows } of runs) {
    if (rows.some((r) => !Number.isFinite(r.ms))) throw new Error(`${study} ${arm}: a row has no ms`);
    const cohorts = ((medians[study] ??= {})[arm] ??= {});
    for (const cohort of new Set(rows.map((r) => r.cohort))) {
      const own = rows.filter((r) => r.cohort === cohort);
      const phases = { firstSession: own.filter((r) => r.session === 1), laterSessions: own.filter((r) => r.session > 1) };
      for (const [phase, sessions] of Object.entries(phases)) {
        if (sessions.length > 0) ((cohorts[cohort] ??= {})[phase] ??= []).push(spread(sessions.map((r) => r.ms)).median);
      }
    }
  }
  const spreads = (node) => (Array.isArray(node) ? spread(node) : Object.fromEntries(Object.entries(node).map(([k, v]) => [k, spreads(v)])));
  return spreads(medians);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2];
  if (!dir) throw new Error('usage: npm run timing -- results/<timestamp>');
  const readRows = (file) => fs.readFileSync(path.join(dir, 'raw', file), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const ok = JSON.parse(fs.readFileSync(path.join(dir, 'executions.json'), 'utf8')).filter((e) => e.status === 'ok' && e.study !== 'probe'); // the probe is about lockout, not time
  const summary = { unit: 'ms per sign-in', ...timeSummary(ok.map((e) => ({ study: e.study, arm: e.arm, rows: readRows(e.file) }))) };
  writeJson(dir, 'timing.json', summary);
  for (const study of ['main', 'remedy']) {
    for (const [arm, cohorts] of Object.entries(summary[study] ?? {})) {
      for (const [cohort, phases] of Object.entries(cohorts)) {
        const text = Object.entries(phases).map(([phase, s]) => `${phase} ${s.median} (${s.min} to ${s.max})`).join('; ');
        console.log(`${study} ${arm}, ${cohort}: ${text} ms`);
      }
    }
  }
}
