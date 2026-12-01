// Email του Auth (supabase/templates, Resend 2/12): ελληνικά, κωδικός 6 ψηφίων χωρίς link, χωρίς ό,τι ρίχνει ένα email στα
// spam, και το «Email» του docs/launch.md γίνεται ✓ μόνο με συμπληρωμένο έλεγχο στο docs/email.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { OTP_TTL_S } from '../src/account.js';

const dir = new URL('../supabase/templates/', import.meta.url);
const read = f => fs.readFileSync(new URL(f, dir), 'utf8');
const subjects = JSON.parse(read('subjects.json'));
const CODE = ['confirmation.html', 'recovery.html', 'email_change.html'];
const NOTICE = ['password_changed_notification.html', 'email_changed_notification.html'];
const ALL = [...CODE, ...NOTICE];
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\{\{[^}]*\}\}/g, ' ');
const SPAM = /δωρε[άα]ν|επε[ίι]γον|κ[έε]ρδ|προσφορ|κλικ εδ[ώω]|πατ[ήη]στε εδ[ώω]|μοναδικ[ήη] ευκαιρ|εγγυημ[έε]ν|\bfree\b|urgent|winner|click here|act now|100%/i;

test('υπάρχουν τα 5 templates και ένα θέμα για το καθένα, και τίποτα παραπάνω', () => {
  assert.deepEqual(fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort(), [...ALL].sort());
  assert.deepEqual(Object.keys(subjects).sort(), [...ALL].sort());
});

test('κωδικός 6 ψηφίων: {{ .Token }} μία φορά στα email με κωδικό, ποτέ στις ειδοποιήσεις', () => {
  for(const f of CODE) assert.equal(read(f).match(/\{\{ \.Token \}\}/g)?.length, 1, f);
  for(const f of NOTICE) assert.doesNotMatch(read(f), /\.Token/, f);
});

test('κανένα link, καμία εικόνα, κανένα script (κωδικός αντί για link· όχι phishing)', () => {
  for(const f of ALL){
    const h = read(f);
    assert.doesNotMatch(h, /<a\b|href=|https?:\/\/|\.ConfirmationURL|\.SiteURL|\.RedirectTo|TokenHash/i, `${f}: link`);
    assert.doesNotMatch(h, /<img\b|<script\b|<form\b|<iframe\b|url\(/i, `${f}: εικόνα/script`);
  }
});

test('μόνο μεταβλητές της Supabase που υπάρχουν σε κάθε email', () => {
  const allowed = {'confirmation.html': ['Token'], 'recovery.html': ['Token'], 'email_change.html': ['Token', 'NewEmail'],
    'password_changed_notification.html': ['Email'], 'email_changed_notification.html': ['Email', 'OldEmail']};
  for(const f of ALL){
    const used = [...read(f).matchAll(/\{\{\s*\.(\w+)\s*\}\}/g)].map(m => m[1]);
    for(const v of used) assert.ok(allowed[f].includes(v), `${f}: {{ .${v} }}`);
    assert.doesNotMatch(read(f).replace(/\{\{ \.\w+ \}\}/g, ''), /\{\{|\}\}/, `${f}: σπασμένη μεταβλητή`);
  }
});

test('ελληνικά, χωρίς λέξεις που πιάνουν τα φίλτρα spam, χωρίς «!» και χωρίς λέξεις σε κεφαλαία', () => {
  for(const f of ALL){
    const t = text(read(f)), s = subjects[f];
    assert.match(read(f), /<html lang="el">/, f);
    assert.ok((t.match(/[α-ωά-ώ]/gi) || []).length > 80, `${f}: λίγα ελληνικά`);
    for(const [what, str] of [['κείμενο', t], ['θέμα', s]]){
      assert.doesNotMatch(str, SPAM, `${f} (${what}): λέξη spam`);
      assert.doesNotMatch(str, /!/, `${f} (${what}): «!»`);
      assert.doesNotMatch(str, /(?<!\p{L})\p{Lu}{4,}(?!\p{L})/u, `${f} (${what}): λέξη σε κεφαλαία`);
    }
    assert.ok(s.length >= 20 && s.length <= 60 && /ergolav/.test(s), `${f}: θέμα «${s}»`);
    assert.ok(Buffer.byteLength(read(f)) < 4000, `${f}: πολύ μεγάλο`);
  }
});

test('λήξη 10 λεπτά = OTP_TTL_S, και «αν δεν το ζήτησες εσύ» σε κάθε email', () => {
  assert.equal(OTP_TTL_S, 600);
  for(const f of CODE) assert.match(text(read(f)), /ισχύει για 10 λεπτά/, f);
  for(const f of ALL) assert.match(text(read(f)), /Αν δεν (το ζήτησες|έκανες|το έκανες) εσύ/, f);
});

test('οι ειδοποιήσεις ασφαλείας δίνουν το ίδιο email επικοινωνίας με το Απόρρητο', () => {
  const contact = fs.readFileSync(new URL('../legal/privacy.html', import.meta.url), 'utf8').match(/mailto:([^"]+)"/)[1];
  for(const f of NOTICE) assert.ok(read(f).includes(contact), `${f}: χωρίς ${contact}`);
});

test('docs/launch.md: το «Email σύνδεσης» γίνεται ✓ μόνο με συμπληρωμένο έλεγχο Gmail και Outlook στο docs/email.md', () => {
  const launch = fs.readFileSync(new URL('../docs/launch.md', import.meta.url), 'utf8');
  const row = launch.split('\n').find(l => /^\| 8 \| Email σύνδεσης \|/.test(l));
  assert.ok(row, 'λείπει η γραμμή 8 του launch.md');
  if(row.split('|')[3].trim() !== '✓') return;
  const doc = fs.readFileSync(new URL('../docs/email.md', import.meta.url), 'utf8');
  for(const p of ['Gmail', 'Outlook']){
    const line = doc.split('\n').find(l => l.startsWith(`| ${p} |`));
    assert.ok(line && !/\|\s*\|/.test(line) && !/✗|_—_/.test(line), `docs/email.md: ο έλεγχος ${p} δεν έχει συμπληρωθεί`);
  }
});
