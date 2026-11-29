// Άσκηση του διακόπτη ανάγκης (docs/security/incident.md, «Διακόπτης του service worker»): σε αντίγραφο του repo,
// ακριβώς τα βήματα του runbook (cp tools/sw-off.js sw.js + SW_ENABLED = false) και μετά ΟΛΟ το npm test. Αν αποτύχει,
// το deploy του διακόπτη θα σταματούσε στο npm test τη στιγμή που τον χρειαζόμαστε. (Βρέθηκε στην άσκηση της 29/11.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const inner = process.env.ERGOLAV_SW_OFF_DRILL === '1';     // το test μέσα στο αντίγραφο δεν ξανατρέχει τον εαυτό του

test('με τον διακόπτη ανάγκης ενεργό, το npm test περνά (αλλιώς δεν γίνεται deploy του διακόπτη)', {skip: inner}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ergolav-sw-off-'));
  try {
    // Όλο το repo εκτός από .git, node_modules και caches.
    fs.cpSync(ROOT, dir, {recursive: true, filter: src => !/(^|\/)(\.git|node_modules|\.cache|\.data|\.service-data)(\/|$)/.test(path.relative(ROOT, src))});
    fs.copyFileSync(path.join(dir, 'tools/sw-off.js'), path.join(dir, 'sw.js'));
    const off = path.join(dir, 'src/offline.js');
    const src = fs.readFileSync(off, 'utf8');
    assert.match(src, /export const SW_ENABLED = true;/);
    fs.writeFileSync(off, src.replace('export const SW_ENABLED = true;', 'export const SW_ENABLED = false;'));
    // Χωρίς το NODE_TEST_CONTEXT του εξωτερικού test runner: αλλιώς το εσωτερικό γράφει σε άλλη μορφή και δεν μετριέται.
    const env = {...process.env, ERGOLAV_SW_OFF_DRILL: '1'}; delete env.NODE_TEST_CONTEXT;
    const files = fs.readdirSync(path.join(dir, 'test')).filter(f => f.endsWith('.test.js')).map(f => `test/${f}`);
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], {cwd: dir, encoding: 'utf8', env, timeout: 240000});
    const failed = (r.stdout.match(/^(?:✖|not ok) .*$/gm) || []).filter(l => !/failing tests/.test(l));
    // Η μορφή εξόδου διαφέρει ανά έκδοση Node (22: TAP «# pass N» χωρίς τερματικό, 24: «ℹ pass N»)· διαβάζονται και οι δύο.
    const ran = +(/^(?:ℹ|#) pass (\d+)/m.exec(r.stdout) || [])[1] || 0;
    assert.ok(ran > 400, `έτρεξαν μόνο ${ran} tests`);
    assert.equal(r.status, 0, `npm test με τον διακόπτη: ${[...new Set(failed)].slice(0, 8).join(' | ') || r.stderr.slice(0, 300)}`);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
