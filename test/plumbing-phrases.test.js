import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parse} from '../src/parse.js';
import {loadPhrases, phraseCoverage} from '../tools/catalog/phrase-coverage.mjs';

const knownFailures = new Map([
  // Η άσχετη λέξη της υπαγόρευσης χωρίζει το «κολάρα» από το «για σωλήνες».
  ['δώδεκα κολαρα φαϊ για σωλήνες', 'material'],
]);

test('οι φράσεις υδραυλικού καλύπτονται τουλάχιστον κατά 95% χωρίς νέες αστοχίες', () => {
  const phrases = loadPhrases();
  assert.ok(phrases.length >= 200);
  assert.equal(new Set(phrases.map(row => row.phrase)).size, phrases.length);

  const coverage = phraseCoverage(phrases);
  const diagnostics = JSON.stringify(coverage.failures, null, 2);
  assert.ok(coverage.percent >= 95, diagnostics);
  assert.deepEqual(coverage.failures.filter(failure => knownFailures.get(failure.phrase) !== failure.result), [], diagnostics);
});

test('η διάμετρος του χαλκοσωλήνα αφήνει ανοιχτή την ποσότητα όταν λείπουν τα μέτρα', () => {
  const [line] = parse('χαλκοσωλήνα 15άρι').lines;
  assert.equal(line.code, 'ΚΩΔ. 40415');
  assert.equal(line.unit, 'μ.');
  assert.equal(line.qtyMissing, true);
});

test('οι ίντσες είναι διάσταση ενώ το μισό μέτρο είναι ποσότητα', () => {
  const [valve] = parse('τρεις σφαιρικοί μισής ίντσας').lines;
  const [pipe] = parse('μισό μέτρο χαλκοσωλήνα Φ15').lines;
  assert.equal(valve.code, 'ΚΩΔ. 26112');
  assert.equal(valve.qty, 3);
  assert.equal(pipe.code, 'ΚΩΔ. 40415');
  assert.equal(pipe.qty, 0.5);
});

test('δύο συστολές με διαφορετικά άκρα μένουν χωριστές', () => {
  const lines = parse('δύο συστολές Φ32 Φ25 και τρεις συστολές Φ25 Φ20').lines;
  assert.deepEqual(lines.map(({name, qty}) => [name, qty]), [
    ['Συστολή σωλήνα Φ32 → Φ25', 2],
    ['Συστολή σωλήνα Φ25 → Φ20', 3],
  ]);
});

test('μια άγνωστη διάμετρος PPR προτείνει μεγέθη μόνο από την ίδια οικογένεια', () => {
  const [line] = parse('δύο μέτρα PPR Φ26').lines;
  assert.equal(line.qty, 2);
  assert.equal(line.sizeCheck.said, 'Φ26');
  assert.deepEqual(line.sizeCheck.near.map(option => option.label), ['PPR Φ25', 'PPR Φ20']);
});

test('ο γωνιακός τροχός δεν ταξινομείται ως βάνα', () => {
  const [line] = parse('γωνιακός τροχός').lines;
  assert.equal(line.id, 'unknown');
});
