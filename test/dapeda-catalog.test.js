import {test} from 'node:test';
import assert from 'node:assert/strict';
import {refreshCatalog} from '../tools/prices/catalog-refresh.mjs';
import {createFetcher} from '../tools/prices/fetch.mjs';
import {createMemoryStore} from '../tools/prices/stores/memory.mjs';

const base = 'https://dapeda.net';
const category = new URL('/κατηγορία-προϊόντος/laminate/', base).href;
const product = id => `${base}/shop/laminate/${id}/`;
const euro = (value, unit = 'm2') => `<span class="woocommerce-Price-amount"><bdi>&euro; ${value}</bdi></span> /${unit}`;
const card = (id, price) => `<div class="type-product"><p class="name product-title woocommerce-loop-product__title"><a href="${product(id)}">Laminate ${id}</a></p><div class="price-wrapper"><span class="price">${price}</span></div></div>`;

test('Dapeda: sitemap κατηγοριών και HTML, χωρίς Store API, με έλεγχο μονάδας και διατήρηση τιμής πριν από 429', async () => {
  const at = '2026-12-01T10:00:00Z';
  const calls = [];
  const pages = new Map([
    [base + '/robots.txt', 'User-agent: *\nDisallow: /wp-json/'],
    [base + '/sitemap_index.xml', `<sitemapindex><sitemap><loc>${base}/wp-json/wc/store/v1/products</loc></sitemap><sitemap><loc>${base}/product_cat-sitemap.xml</loc></sitemap></sitemapindex>`],
    [base + '/product_cat-sitemap.xml', `<urlset><url><loc>${category}</loc></url><url><loc>${base}/wp-json/</loc></url><url><loc>https://other.example/κατηγορία-προϊόντος/laminate/</loc></url></urlset>`],
    [category, card('sale', `<del>${euro('14.90')}</del><ins>${euro('12.65')}</ins>`)
      + card('pack', euro('26.00', 'κιβώτιο'))
      + card('mixed', `<del>${euro('23.00', 'pack')}</del><ins>${euro('18.00')}</ins>`)
      + card('range', `${euro('10.00')} – ${euro('18.00')}`)
      + `<a href="${category}page/2/">Επόμενη</a>`],
  ]);
  const fetcher = createFetcher({minDelayMs: 0, now: () => Date.parse(at), fetchImpl: async url => {
    calls.push(url);
    if(url === category + 'page/2/') return new Response('', {status: 429});
    assert.ok(pages.has(url), url);
    return new Response(pages.get(url));
  }});
  const ids = ['sale', 'pack', 'mixed', 'range', 'missing'];
  const store = createMemoryStore();
  let rejections;
  const stats = await refreshCatalog({
    catalog: {sources: {dapeda: {origin: base, method: 'WooCommerce Store API (δημόσιο feed)', categories: []}},
      products: ids.map(id => [id, [['dapeda', product(id).slice(8)]]])},
    searchCatalog: {products: ids.map(id => [id, `Laminate ${id}`, '', 'τ.μ.', []])},
    at, only: ['dapeda'], results: [], store, fetcher, onCoverage: data => {rejections = data.rejections;},
  });
  assert.deepEqual(calls, [...pages.keys(), category + 'page/2/']);
  assert.deepEqual([stats.verified, stats.rejected, stats.notFound], [1, 3, 1]);
  assert.match(stats.suppliers.dapeda.reason, /HTTP 429/);
  assert.equal(stats.suppliers.dapeda.status, 'partial');
  assert.equal(store.db.product_catalog_prices[0].cents, 1490);
  assert.equal(rejections.get('pack')[0].reason, 'identity-or-unit');
  assert.equal(rejections.get('mixed')[0].reason, 'identity-or-unit');
  assert.equal(rejections.get('range')[0].reason, 'no-single-eur-price');
});
