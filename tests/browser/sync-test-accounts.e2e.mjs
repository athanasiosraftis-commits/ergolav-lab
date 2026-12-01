// QUOTES_SYNC_ENABLED = 'test' σε πραγματικό browser, με την ΠΡΑΓΜΑΤΙΚΗ βιβλιοθήκη Supabase και ψεύτικο server:
//   - λογαριασμός δοκιμής (app_metadata.sync_test = true): η τοπική προσφορά ανεβαίνει, «✓ Συγχρονίστηκε»
//   - κανονικός λογαριασμός: ΚΑΝΕΝΑ αίτημα στο quotes, καμία ένδειξη, αποσύνδεση χωρίς ερώτηση για τις προσφορές
//   - user_metadata.sync_test = true (το γράφει ο ίδιος ο χρήστης): όπως ο κανονικός
// Εκτέλεση: node server/app.mjs --auth off &  και  PLAYWRIGHT_MODULE=… node tests/browser/sync-test-accounts.e2e.mjs
import fs from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const BASE = process.env.APP_URL || 'http://127.0.0.1:8087/';
const CONFIG_SRC = fs.readFileSync(new URL('../../src/config.js', import.meta.url), 'utf8');
const SB = CONFIG_SRC.match(/SUPABASE_URL = '([^']+)'/)[1];
const REF = new URL(SB).hostname.split('.')[0];
const b = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {});
const results = [], leaked = [], pages = [];
const ok = (name, cond, detail = '') => { results.push({name, pass: !!cond}); console.log(`${cond ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function account(id, {app = {}, meta = {}} = {}){
  const user = {id, aud: 'authenticated', role: 'authenticated', email: `${id.slice(0, 4)}@example.com`, email_confirmed_at: '2026-11-17T10:00:00Z',
    app_metadata: {provider: 'email', providers: ['email'], ...app}, identities: [{provider: 'email'}], user_metadata: meta, created_at: '2026-11-16T10:00:00Z'};
  const jwt = `${b64({alg: 'HS256', typ: 'JWT'})}.${b64({sub: id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600})}.c2ln`;
  const session = {access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt-' + id, user};
  return {id, user, session};
}
const H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*'};
const json = (route, status, body) => route.fulfill({status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body), headers: H});
const OLD = {no: 1, at: Date.parse('2026-11-01T09:00:00Z'), title: 'μπάνιο', client: 'Παλιός Πελάτης, Χαλάνδρι', vatRate: 24,
  rows: [{name: 'Λεκάνη κρεμαστή', qty: 1, unit: 'τεμ.', mat: 18000}], sum: {mat: 18000, lab: 6000, net: 24000, vat: 5760, total: 29760},
  profile: {name: 'Υδραυλικές Δοκιμές', trade: '', phone: ''}, scheduled_date: '2026-11-25', scheduled_time: null, duration_days: 1, status: 'sent'};

async function device(label, acc){
  const srv = {quotes: new Map(), reqs: []};
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  const p = await ctx.newPage();
  p.errs = []; p.label = label; p.srv = srv; pages.push(p);
  p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.route('https://challenges.cloudflare.com/**', r => r.abort());
  await p.route(SB + '/**', route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname, m = req.method();
    if(m === 'OPTIONS') return json(route, 204);
    srv.reqs.push({m, path});
    if(path === '/auth/v1/token') return json(route, 200, acc.session);
    if(path === '/auth/v1/user') return json(route, 200, acc.user);
    if(path === '/auth/v1/logout') return json(route, 204);
    if(path === '/rest/v1/quotes'){
      if(m === 'GET') return json(route, 200, [...srv.quotes.values()]);
      for(const r of JSON.parse(req.postData() || '[]')) srv.quotes.set(r.id, {...r, synced_at: '2026-12-02T10:00:00.000001+00:00'});
      return json(route, 201, undefined);
    }
    if(path === '/rest/v1/profiles') return /vnd\.pgrst\.object/.test(req.headers()['accept'] || '') ? json(route, 200, {business_name: 'Υδραυλικές Δοκιμές'}) : json(route, 200, []);
    if(path.startsWith('/rest/v1/rpc/')) return json(route, 200, path.endsWith('has_password') ? true : null);
    if(path.startsWith('/rest/v1/')) return json(route, 200, m === 'GET' ? [] : undefined);
    if(path.startsWith('/storage/v1/')) return json(route, 200, []);
    return json(route, 404, {});
  });
  await p.route('**/src/config.js', async r => {
    const res = await r.fetch();
    const src = (await res.text()).replace(/export const AUTH_ENABLED = (true|false)/, 'export const AUTH_ENABLED = true')
      .replace(/export const SUPABASE_ANON_KEY = '[^']*'/, "export const SUPABASE_ANON_KEY = 'test-anon-key'")
      .replace(/export const TURNSTILE_SITE_KEY = '[^']*'/, "export const TURNSTILE_SITE_KEY = ''")
      .replace(/export const QUOTES_SYNC_ENABLED = (true|false|'test')/, "export const QUOTES_SYNC_ENABLED = 'test'");
    return r.fulfill({response: res, body: src});
  });
  await p.route(/^https:\/\/[^/]*\.supabase\.co\//, r => { if(!r.request().url().startsWith(SB)) { leaked.push(r.request().url()); return r.abort(); } return r.fallback(); });
  await p.addInitScript(() => { window.SpeechRecognition = window.webkitSpeechRecognition = undefined; });
  await p.addInitScript(o => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; for(const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } },
    {[`sb-${REF}-auth-token`]: JSON.stringify(acc.session), 'ergolav.profile': JSON.stringify({name: 'Υδραυλικές Δοκιμές'}),
      'ergolav.quotes': JSON.stringify([OLD]), 'ergolav.quoteNo': '1'});
  await p.goto(BASE); await p.waitForSelector('#s-start.on');
  return p;
}
const quoteReqs = p => p.srv.reqs.filter(r => r.path === '/rest/v1/quotes');
const until = (cond, ms = 10000) => new Promise((res, rej) => { const t0 = Date.now(); const f = () => cond() ? res() : Date.now() - t0 > ms ? rej(new Error('timeout')) : setTimeout(f, 100); f(); });

try {
  // ── Λογαριασμός δοκιμής ──
  const T = await device('δοκιμής', account('aaaaaaaa-1111-4111-8111-111111111111', {app: {sync_test: true}}));
  await until(() => T.srv.quotes.size === 1).catch(() => {});
  ok('λογαριασμός δοκιμής: η τοπική προσφορά ανεβαίνει', T.srv.quotes.size === 1);
  await T.click('#quotesOpen'); await T.waitForSelector('#s-history.on');
  await T.waitForFunction(() => /Συγχρονίστηκε/.test(document.getElementById('syncState').textContent), null, {timeout: 10000}).catch(() => {});
  ok('λογαριασμός δοκιμής: «✓ Συγχρονίστηκε»', (await T.textContent('#syncState')) === '✓ Συγχρονίστηκε');

  // ── Κανονικός λογαριασμός και λογαριασμός που έγραψε μόνος του user_metadata.sync_test ──
  for(const [label, acc] of [['κανονικός', account('bbbbbbbb-2222-4222-8222-222222222222')],
    ['user_metadata.sync_test', account('cccccccc-3333-4333-8333-333333333333', {meta: {sync_test: true}})]]){
    const P = await device(label, acc);
    await P.waitForTimeout(2500);
    await P.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await P.waitForTimeout(500);
    ok(`${label}: κανένα αίτημα στο quotes`, quoteReqs(P).length === 0, JSON.stringify(quoteReqs(P)));
    await P.click('#quotesOpen'); await P.waitForSelector('#s-history.on');
    ok(`${label}: η προσφορά της συσκευής φαίνεται, χωρίς ένδειξη συγχρονισμού`,
      /Παλιός Πελάτης/.test(await P.textContent('#s-history')) && await P.locator('#syncState').isHidden());
    await P.click('#acctBtn'); await P.waitForSelector('#s-account.on');
    await P.click('#acctSignOut'); await P.waitForSelector('#s-login.on', {timeout: 5000}).catch(() => {});
    ok(`${label}: αποσύνδεση όπως πριν (χωρίς ερώτηση για τις προσφορές), οι προσφορές μένουν`,
      await P.locator('#s-login.on').count() === 1 && await P.locator('#acctOutBox').isHidden() &&
      !!(await P.evaluate(() => localStorage.getItem('ergolav.quotes'))));
  }

  ok('κανένα αίτημα προς πραγματικό Supabase', leaked.length === 0, leaked.join(' | '));
  const errs = pages.flatMap(p => p.errs.map(e => `${p.label}: ${e}`));
  ok('χωρίς σφάλματα JavaScript', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
}
const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? ' — απέτυχαν: ' + failed.map(r => r.name).join(' | ') : ''}`);
process.exit(failed.length ? 1 : 0);
