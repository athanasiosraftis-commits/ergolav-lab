// Security Advisor 1/12: δικαιώματα των SECURITY DEFINER functions (migration 20261201000000_definer_grants.sql).
// Έλεγχος κειμένου των migrations (το npm test δεν έχει PostgreSQL). Ο έλεγχος σε βάση: supabase/tests/definer-grants.sql.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dir = new URL('../supabase/migrations/', import.meta.url);
const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
const sql = Object.fromEntries(files.map(f => [f, fs.readFileSync(new URL(f, dir), 'utf8').replace(/--.*$/gm, '')]));
const all = files.map(f => sql[f]).join('\n');
const MIG = sql['20261201000000_definer_grants.sql'];
const src = ['src', 'worker/src'].flatMap(d => fs.readdirSync(new URL(`../${d}/`, import.meta.url)).filter(f => /\.m?js$/.test(f))
  .map(f => fs.readFileSync(new URL(`../${d}/${f}`, import.meta.url), 'utf8'))).join('\n');
const norm = s => s.replace(/\s+/g, ' ').toLowerCase();

// Όλες οι SECURITY DEFINER functions του public, με το όνομα και τις παραμέτρους τους όπως ορίζονται.
const definers = [...all.matchAll(/create or replace function (public\.\w+)\s*\(([^)]*)\)([\s\S]*?)\$\$/gi)]
  .filter(m => /security definer/i.test(m[3])).map(m => ({name: m[1], args: m[2], head: m[3]}));

test('handle_new_user: κανείς από το API (public, anon, authenticated), και καμία μεταγενέστερη άδεια', () => {
  assert.match(norm(MIG), /revoke all on function public\.handle_new_user\(\) from public, anon, authenticated;/);
  for(const f of files.filter(f => f >= '20261201000000')) assert.doesNotMatch(norm(sql[f]), /grant execute on function public\.handle_new_user/, f);
  assert.doesNotMatch(src, /rpc\(\s*['"]handle_new_user/);
});

test('has_password και bump_missing_item: τις καλεί η εφαρμογή → μόνο authenticated, ποτέ public/anon, άδειο search_path', () => {
  for(const [fn, sig] of [['has_password', 'public.has_password()'], ['bump_missing_item', 'public.bump_missing_item(text, text)']]){
    assert.match(src, new RegExp(`rpc\\(\\s*['"]${fn}['"]`), `η εφαρμογή δεν καλεί πια το ${fn}: revoke και από authenticated`);
    const m = norm(MIG);
    assert.ok(m.includes(`alter function ${sig} set search_path = '';`), `${fn}: search_path`);
    assert.ok(m.includes(`revoke all on function ${sig} from public, anon;`), `${fn}: revoke public, anon`);
    assert.ok(m.includes(`grant execute on function ${sig} to authenticated;`), `${fn}: grant authenticated`);
    assert.ok(!m.includes(`grant execute on function ${sig} to anon`) && !m.includes(`to public`), `${fn}: τίποτα για anon/public`);
  }
});

test('has_password: μόνο ο τρέχων χρήστης (auth.uid()), χωρίς παράμετρο, μόνο boolean', () => {
  const def = definers.find(d => d.name === 'public.has_password');
  assert.equal(def.args.trim(), '');
  const body = all.slice(all.indexOf('create or replace function public.has_password'));
  assert.match(body.slice(0, 600), /returns boolean/);
  assert.match(body.slice(0, 600), /where u\.id = auth\.uid\(\)/);
});

test('bump_missing_item: όριο μήκους και χαρακτήρων στο όνομα και στην κατηγορία, χωρίς δεδομένα χρήστη', () => {
  const body = all.slice(all.indexOf('create or replace function public.bump_missing_item')).split('$$;')[0];
  assert.match(body, /p_name !~ '\^\[a-zα-ω \]\{2,40\}\$'/, 'όριο ονόματος 2–40');
  assert.match(body, /p_category ~ '\^\[a-z-\]\{2,30\}\$'/, 'όριο κατηγορίας 2–30');
  assert.doesNotMatch(body, /auth\.uid\(\)|user_id/, 'ο μετρητής είναι ανώνυμος');
  assert.match(body, /insert into public\.missing_items/);
});

test('κάθε SECURITY DEFINER του public: άδειο search_path και revoke από anon (ή public) κάπου στις migrations', () => {
  assert.ok(definers.length >= 8, `βρέθηκαν μόνο ${definers.length}`);
  const n = norm(all);
  for(const d of definers){
    assert.match(d.head, /set search_path = ''/i, `${d.name} χωρίς search_path = ''`);
    const re = new RegExp(`revoke all on function ${d.name.replace('.', '\\.')}\\([^)]*\\) from (public, )?anon`);
    assert.match(n, re, `${d.name}: κανένα revoke από anon`);
    assert.doesNotMatch(n, new RegExp(`grant execute on function ${d.name.replace('.', '\\.')}\\([^)]*\\) to (anon|public)`), `${d.name}: grant σε anon/public`);
  }
});

test('πίνακες μόνο για service_role: σχόλιο «RLS χωρίς policies σκόπιμα: μόνο service_role», RLS ενεργό, καμία policy', () => {
  for(const t of ['missing_items', 'price_reference_history', 'price_runs', 'supplier_price_history']){
    assert.ok(MIG.includes(`comment on table public.${t} is 'RLS χωρίς policies σκόπιμα: μόνο service_role';`), t);
    assert.match(all, new RegExp(`alter table public\\.${t} enable row level security`), `${t}: RLS`);
    assert.doesNotMatch(all, new RegExp(`create policy [^;]* on public\\.${t}\\b`), `${t}: έχει policy`);
  }
});

test('supabase/tests/definer-grants.sql: μόνο ανάγνωση, ελέγχει όσα αλλάζει η migration', () => {
  const t = fs.readFileSync(new URL('../supabase/tests/definer-grants.sql', import.meta.url), 'utf8');
  const code = t.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''");
  assert.doesNotMatch(code, /\b(grant|revoke|alter|create|drop|insert|update|delete|comment)\b/i);
  for(const s of ['handle_new_user', 'has_password', 'bump_missing_item', 'search_path', 'DEFINER GRANTS OK']) assert.ok(t.includes(s), s);
});
