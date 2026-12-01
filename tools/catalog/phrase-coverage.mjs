import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from '../../src/parse.js';

export const loadPhrases = () => JSON.parse(readFileSync(new URL('../../test/fixtures/plumbing-phrases.json', import.meta.url), 'utf8'));

export function phraseCoverage(phrases){
  const counts = {correct: 0, unknown: 0, material: 0, quantity: 0};
  const failures = [];
  for(const {phrase, expected} of phrases){
    const actual = parse(phrase).lines.filter(line => !line.suggest).map(line => ({
      id: line.id, code: line.code, qty: line.qty, unit: line.unit,
      ...(line.qtyMissing ? {qtyMissing: true} : {}), ...(line.qtyWhy ? {qtyWhy: line.qtyWhy} : {}),
    }));
    const material = (line, want) => line.id === want.id && (!want.code || line.code === want.code);
    const quantity = (line, want) => line.qty === want.qty && line.unit === want.unit
      && Boolean(line.qtyMissing) === Boolean(want.qtyMissing) && line.qtyWhy === want.qtyWhy;
    function matches(check){
      if(actual.length !== expected.length) return false;
      const remaining = [...actual];
      // Οι συγκεκριμένοι τύποι δεσμεύουν πρώτοι τη γραμμή τους όταν υπάρχει και γενική προσδοκία.
      return [...expected].sort((a, b) => Number(Boolean(b.code)) - Number(Boolean(a.code))).every(want => {
        const index = remaining.findIndex(line => check(line, want));
        if(index < 0) return false;
        remaining.splice(index, 1);
        return true;
      });
    }
    const result = !actual.length || actual.some(line => line.id === 'unknown') ? 'unknown'
      : !matches(material) ? 'material' : !matches((line, want) => material(line, want) && quantity(line, want)) ? 'quantity' : 'correct';
    counts[result]++;
    if(result !== 'correct') failures.push({result, phrase, expected, actual});
  }
  return {total: phrases.length, counts, percent: phrases.length ? 100 * counts.correct / phrases.length : 0, failures};
}

if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  const result = phraseCoverage(loadPhrases());
  if(process.argv.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else {
    const {correct, unknown, material, quantity} = result.counts;
    console.log(`Σωστές ${correct}/${result.total} (${result.percent.toFixed(2)}%) · άγνωστες ${unknown} · λάθος υλικό/τύπος ${material} · λάθος ποσότητα/μονάδα ${quantity}`);
    const labels = {unknown: 'Άγνωστο υλικό', material: 'Λάθος υλικό ή τύπος', quantity: 'Λάθος ποσότητα ή μονάδα'};
    for(const [kind, label] of Object.entries(labels)){
      const rows = result.failures.filter(failure => failure.result === kind);
      if(!rows.length) continue;
      console.log(`\n${label}`);
      for(const row of rows) console.log(`- «${row.phrase}»\n  αναμενόμενο ${JSON.stringify(row.expected)}\n  αποτέλεσμα ${JSON.stringify(row.actual)}`);
    }
  }
}
