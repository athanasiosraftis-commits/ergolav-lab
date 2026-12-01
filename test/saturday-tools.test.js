// Εργαλεία του Σαββάτου (στόχοι 13–14): η δοκιμή φόρτου και η επαναφορά δεν αγγίζουν ποτέ την παραγωγή, και οι
// μετρήσεις υπολογίζονται σωστά. Χωρίς δίκτυο.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { percentile, summarize, assertDev, fakeQuote, cleanKey, DEV_REF, PROD_REF } from '../tools/load/sync-load.mjs';
import { clean } from '../src/history.js';

test('δοκιμή φόρτου: μόνο στο dev, άρνηση για το prod και για άγνωστο project', () => {
  assert.doesNotThrow(() => assertDev(`https://${DEV_REF}.supabase.co`));
  assert.throws(() => assertDev(`https://${PROD_REF}.supabase.co`), /παραγωγή/);
  assert.throws(() => assertDev('https://abcdefghijklmnopqrst.supabase.co'), /όχι το ergolav-dev/);
});

test('δοκιμή φόρτου: p50/p95/p99 και σφάλματα ανά αίτημα', () => {
  const ms = Array.from({length: 100}, (_, i) => i + 1);
  assert.deepEqual([percentile(ms, 50), percentile(ms, 95), percentile(ms, 99)], [50, 95, 99]);
  assert.equal(percentile([], 95), null);
  const s = summarize([{op: 'pull', ms: 100, ok: true, status: 200}, {op: 'pull', ms: 300, ok: true, status: 200},
    {op: 'pull', ms: 50, ok: false, status: '429 rate limit'}, {op: 'push', ms: 200, ok: true, status: 201}]);
  assert.deepEqual(s.pull, {n: 3, errors: {'429 rate limit': 1}, p50: 100, p95: 300, p99: 300, max: 300});
  assert.equal(s.push.n, 1);
});

test('δοκιμή φόρτου: η ψεύτικη προσφορά περνά τον έλεγχο της εφαρμογής (clean) και χωρά στον περιορισμό της βάσης', () => {
  const q = fakeQuote(7, 1_800_000_000_000);
  assert.ok(clean(q), 'η εφαρμογή θα την απέρριπτε');
  assert.ok(Buffer.byteLength(JSON.stringify(q)) < 60000);
});

test('επαναφορά: το script αρνείται την παραγωγή και ζητά επιβεβαίωση· κανένα μυστικό στα scripts', () => {
  const restore = fs.readFileSync(new URL('../tools/backup/restore-to-dev.sh', import.meta.url), 'utf8');
  const backup = fs.readFileSync(new URL('../tools/backup/backup.sh', import.meta.url), 'utf8');
  assert.match(restore, new RegExp(`PROD_REF=${PROD_REF}`));
  assert.match(restore, /ΑΡΝΗΣΗ: αυτή είναι η ΠΑΡΑΓΩΓΗ/);
  assert.match(restore, /--single-transaction/);
  assert.match(restore, /Γράψε ergolav-dev/);
  for(const s of [restore, backup]){
    assert.match(s, /read -r -s -p/, 'σύνδεση και κωδικοί κρυφά');
    assert.doesNotMatch(s, /postgres(ql)?:\/\/[^\s"'$]+:[^\s"'$@]+@/, 'κωδικός βάσης μέσα στο script');
  }
  assert.match(backup, /openssl enc -aes-256-cbc -pbkdf2/, 'το αντίγραφο κρυπτογραφείται');
});

test('δοκιμή φόρτου: το κλειδί καθαρίζεται από ό,τι προσθέτει η επικόλληση', () => {
  assert.equal(cleanKey('\x1b[200~sb_secret_abc-DEF_123\x1b[201~'), 'sb_secret_abc-DEF_123');
  assert.equal(cleanKey('  sb_secret_abc\r\n'), 'sb_secret_abc');
  assert.equal(cleanKey('sb_secret_abc\u200b'), 'sb_secret_abc');
});
