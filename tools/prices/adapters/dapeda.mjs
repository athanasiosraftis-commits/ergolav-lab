import {decode, decide, eurToCents, unverified} from './common.mjs';

const origin = 'https://dapeda.net';

function ownPath(value, pattern){
  try {
    const url = new URL(value);
    if(url.origin === origin && !url.search && !url.hash && !url.username && !url.password
      && pattern.test(decodeURIComponent(url.pathname))) return url.href;
  } catch { /* Άκυρο URL στον χάρτη. */ }
  return null;
}

function sitemapLinks(xml, pattern){
  return [...new Set([...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)]
    .map(([, url]) => ownPath(decode(url), pattern)).filter(Boolean))];
}

const squareMetres = /^(?:m[²2]|τ\.?\s*μ\.?)$/i;
const packs = /^(?:κιβώτιο|συσκευασία|πακέτο|box|pack)$/i;

function amount(html){
  const text = decode(html.replace(/<span class="screen-reader-text">[\s\S]*?<\/span>/gi, ''));
  const match = /^(?:€\s*([\d.,]+)|([\d.,]+)\s*€)(?:\s*\/\s*(.+))?$/.exec(text);
  if(!match) return null;
  const cents = eurToCents(match[1] || match[2]);
  const suffix = match[3];
  const unit = !suffix ? null : squareMetres.test(suffix) ? 'm²' : packs.test(suffix) ? 'pack' : undefined;
  if(unit === undefined) return null;
  return cents ? {cents, unit} : null;
}

function* itemsOnPage(html){
  for(const card of html.split(/<(?:li|div)\b[^>]*class="[^"]*\btype-product\b/).slice(1)){
    const title = card.match(/class="[^"]*\bwoocommerce-loop-product__title\b[^"]*"[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if(!title) continue;
    const url = ownPath(decode(title[1]), /^\/shop\/(?:[^/]+\/)+$/);
    if(!url) continue;
    const item = {id: url, url, name: decode(title[2]), currency: 'EUR'};
    const price = card.match(/class="price-wrapper"[^>]*>\s*<span class="price">([\s\S]*?)<\/div>/i)?.[1];
    if(!price){ yield {...item, ...unverified('no-price')}; continue; }
    const old = price.match(/<del\b[^>]*>([\s\S]*?)<\/del>/i);
    const sale = price.match(/<ins\b[^>]*>([\s\S]*?)<\/ins>/i);
    const regular = amount(old?.[1] ?? price);
    const current = sale ? amount(sale[1]) : regular;
    if(!regular || !current || Boolean(old) !== Boolean(sale)){
      yield {...item, ...unverified('no-single-eur-price')};
    } else if(regular.unit !== current.unit){
      yield {...item, ...unverified('identity-or-unit')};
    } else {
      yield {...item, unit: regular.unit, ...decide(regular.cents, current.cents)};
    }
  }
}

export async function* dapedaItems({fetcher, partial = () => {}}){
  const xml = {accept: 'application/xml,text/xml'};
  const index = await fetcher.get(origin + '/sitemap_index.xml', xml);
  const maps = sitemapLinks(index.body, /^\/product_cat-sitemap\d*\.xml$/);
  const roots = new Set();
  for(const map of maps){
    const sitemap = await fetcher.get(map, xml);
    for(const category of sitemapLinks(sitemap.body, /^\/κατηγορία-προϊόντος\/[^/]+\/$/)) roots.add(category);
  }
  if(!roots.size){ partial('Dapeda.net: δεν βρέθηκαν κατηγορίες προϊόντων στον χάρτη'); return; }
  for(const category of roots){
    for(let page = 1; page <= 80; page++){
      const url = page === 1 ? category : new URL(`page/${page}/`, category).href;
      const response = await fetcher.get(url);
      if(response.status !== 200) break;
      yield* itemsOnPage(response.body);
      const next = new URL(`page/${page + 1}/`, category).href;
      if(!response.body.includes(next) && !response.body.includes(new URL(next).pathname)) break;
      if(page === 80) partial('Dapeda.net: όριο σελιδοποίησης κατηγορίας');
    }
  }
}
