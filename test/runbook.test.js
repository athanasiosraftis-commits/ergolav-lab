// Runbook και λίστα launch: κάθε αρχείο που αναφέρουν υπάρχει (αλλιώς οι οδηγίες έμειναν πίσω από τον κώδικα), και
// κάθε ενότητα του runbook έχει πεδίο «Άσκηση».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

for(const doc of ['docs/security/incident.md', 'docs/launch.md']){
  test(`${doc}: όλα τα αρχεία που αναφέρει υπάρχουν`, () => {
    const paths = [...read(doc).matchAll(/`((?:src|docs|tools|test|tests|supabase|legal|\.github)\/[A-Za-z0-9_./-]+\.[a-z]+)`/g)].map(m => m[1]);
    assert.ok(paths.length > 3, doc);
    assert.deepEqual(paths.filter(p => !fs.existsSync(new URL(`../${p}`, import.meta.url))), []);
  });
}

test('runbook: οι ενότητες 1–4 έχουν πεδίο «Άσκηση»· ο διακόπτης είναι όπως στο docs/offline.md', () => {
  const s = read('docs/security/incident.md');
  for(const n of [1, 2, 3, 4]){
    const part = s.split(new RegExp(`^## ${n}\\. `, 'm'))[1]?.split(/^## /m)[0] || '';
    assert.match(part, /\*\*Άσκηση/, `ενότητα ${n}`);
  }
  assert.match(s, /cp tools\/sw-off\.js sw\.js/);
  assert.match(read('docs/offline.md'), /cp tools\/sw-off\.js sw\.js/);
  assert.match(s, /export const SW_ENABLED = false;/);
});
