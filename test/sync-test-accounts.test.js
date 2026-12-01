// Συγχρονισμός μόνο για λογαριασμούς δοκιμής (QUOTES_SYNC_ENABLED = 'test', απόφαση 2/12). Ποιος συγχρονίζει το
// αποφασίζει ΜΟΝΟ το app_metadata.sync_test (το αλλάζει μόνο ο διαχειριστής)· ποτέ το user_metadata (το αλλάζει ο χρήστης).
// Σε πραγματικό browser: tests/browser/sync-test-accounts.e2e.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncMode, syncAllowed } from '../src/sync.js';
import { summarize } from '../src/account.js';
import * as CONFIG from '../src/config.js';

const U = '00000000-0000-4000-8000-0000000000aa';
const raw = (app = {}, meta = {}) => ({id: U, email: 't@example.com', app_metadata: {provider: 'email', ...app}, user_metadata: meta});

test('QUOTES_SYNC_ENABLED: false → off, \'test\' → test, true → all, οτιδήποτε άλλο → off', () => {
  assert.equal(syncMode(false), 'off');
  assert.equal(syncMode('test'), 'test');
  assert.equal(syncMode(true), 'all');
  for(const v of ['true', 1, 'TEST', null, undefined, {}]) assert.equal(syncMode(v), 'off', String(v));
});

test('λογαριασμός δοκιμής: μόνο app_metadata.sync_test === true, ποτέ το user_metadata', () => {
  assert.equal(summarize(raw({sync_test: true})).syncTest, true);
  assert.equal(summarize(raw({sync_test: 'true'})).syncTest, false);
  assert.equal(summarize(raw({}, {sync_test: true})).syncTest, false, 'το user_metadata το γράφει ο ίδιος ο χρήστης');
  assert.equal(summarize(raw()).syncTest, false);
});

test('ποιος συγχρονίζει: test → μόνο λογαριασμοί δοκιμής· all → όλοι οι συνδεδεμένοι· off → κανείς', () => {
  const tester = summarize(raw({sync_test: true})), plain = summarize(raw()), sneaky = summarize(raw({}, {sync_test: true}));
  assert.equal(syncAllowed('test', tester), true);
  assert.equal(syncAllowed('test', plain), false);
  assert.equal(syncAllowed('test', sneaky), false);
  assert.equal(syncAllowed('all', plain), true);
  assert.equal(syncAllowed('off', tester), false);
  for(const m of ['test', 'all']) assert.equal(syncAllowed(m, null), false, 'χωρίς σύνδεση κανείς');
});

test('η εφαρμογή: στο \'test\' η βάση και ο χρήστης του συγχρονισμού περνούν από το syncAllowed', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /const SYNC_MODE = syncMode\(CONFIG\.QUOTES_SYNC_ENABLED\)/);
  assert.match(app, /getDb: \(\) => syncOn\(\) \? account\.db\(\) : null/);
  assert.match(app, /userId: \(\) => syncOn\(\) \? /);
  assert.doesNotMatch(app, /CONFIG\.QUOTES_SYNC_ENABLED === true/, 'το \'test\' θα έκλεινε τον συγχρονισμό για όλους');
});

test('config: στο launch ο συγχρονισμός είναι false ή \'test\', όχι για όλους πριν περάσουν οι 4 έλεγχοι', () => {
  assert.ok([false, 'test'].includes(CONFIG.QUOTES_SYNC_ENABLED), `QUOTES_SYNC_ENABLED = ${CONFIG.QUOTES_SYNC_ENABLED}`);
});
