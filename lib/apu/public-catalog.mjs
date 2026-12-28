import htmlParser from 'next/dist/compiled/node-html-parser/index.js';
import {isbn,normalize} from './bookstore-preview.mjs';
import {inventory} from './catalog-adapters.mjs';

const hosts = new Map([['qoqnoosp.com','qoqnoos'],['gbook.ir','gostaresh']]);
function publicPage(raw) {
  const url = new URL(raw);
  if (!hosts.has(url.hostname) || url.protocol !== 'https:' || url.port ||
      url.username || url.password || url.search || url.hash)
    throw new Error('Expected a public catalog URL');
  if (url.hostname === 'qoqnoosp.com' && !/^\/product\/detail\/\d+(?:\/|$)/.test(url.pathname))
    throw new Error('Expected a product detail page');
  return url;
}

function integer(value) {
  const digits = String(value ?? '').trim().replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)%16));
  if (!/^(?:\d+|\d{1,3}(?:[,٬]\d{3})+)$/.test(digits)) return null;
  const n = Number(digits.replace(/[,٬]/g,''));
  return Number.isSafeInteger(n) ? n : null;
}

function priceEvidence(amount,unit) {
  const value = integer(amount);
  if (!value || !['ریال','تومان','IRR'].includes(unit)) return null;
  const toman = unit === 'تومان' ? value : value/10;
  return {value,unit,toman:Number.isSafeInteger(toman) ? toman : null};
}

function qoqnoosDetail(document,url) {
  const fields = new Map();
  for (const item of document.querySelectorAll('.product-detail .description li')) {
    const label = normalize(item.querySelector('.first')?.text);
    const value = item.querySelector('.last')?.text.trim();
    if (label && value) fields.set(label,fields.has(label) ? null : value);
  }
  const get = label=>fields.get(normalize(label)) || null;
  const selected = document.querySelectorAll('.product-detail #SimilarGoods option[selected]');
  let status = get('وضعیت موجودی');
  if (selected.length) {
    if (selected.length !== 1 || selected[0].getAttribute('value')?.split('/')[3] !== url.pathname.split('/')[3])
      return null;
    status = selected[0].text.trim().replace(/^-\s*/,'');
  }
  const price = get('قیمت')?.match(/^([۰-۹٠-٩0-9٬,]+)\s*(ریال|تومان)$/);
  return {title:get('عنوان'),isbn:get('شابک'),publisher:get('ناشر'),author:get('مولف'),
    translator:get('مترجم'),edition:get('نوبت چاپ'),year:get('سال چاپ'),binding:get('نوع جلد'),
    pages:integer(get('تعداد کل صفحات')),language:get('زبان'),format:get('قطع'),
    publishedPrice:priceEvidence(price?.[1],price?.[2]),
    availability:['موجودی دارد','موجود'].includes(status) ? 'available' :
      ['موجود نیست','ناموجود'].includes(status) ? 'out' : 'unknown',
    units:get('تعداد موجودی')};
}

// Public schema.org fallback only. An interstitial never counts as a book.
function gostareshDetail(document) {
  const books = [];
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    let parsed;
    try { parsed = JSON.parse(script.rawText); } catch { continue; }
    for (const item of [parsed?.['@graph'] ?? parsed].flat()) {
      if (['Book','Product'].includes(item?.['@type'])) books.push(item);
    }
  }
  if (books.length !== 1) return null;
  const book = books[0];
  const offers = [book.offers].flat();
  const offer = offers.length === 1 ? offers[0] : null;
  const status = offer?.availability;
  const name = item=>typeof item === 'string' ? item : item?.name ?? null;
  return {title:name(book),isbn:book.isbn ?? book.gtin13,publisher:name(book.publisher),
    author:name(book.author),translator:name(book.translator),edition:book.bookEdition ?? null,
    binding:book.bookFormat ?? null,pages:integer(book.numberOfPages),language:book.inLanguage ?? null,
    publishedPrice:priceEvidence(offer?.price,offer?.priceCurrency),
    availability:status === 'https://schema.org/InStock' ? 'available' :
      status === 'https://schema.org/OutOfStock' ? 'out' : 'unknown',
    units:offer?.inventoryLevel?.value};
}

export function parsePublicBook(html,rawUrl,observedAt) {
  const url = publicPage(rawUrl);
  if (!Number.isSafeInteger(observedAt) || observedAt<=0) throw new Error('Invalid observation time');
  const source = hosts.get(url.hostname);
  const document = htmlParser.parse(html);
  const detail = source === 'qoqnoos' ? qoqnoosDetail(document,url) : gostareshDetail(document);
  const evidence = {source,url:url.href,observedAt};
  if (!detail?.title || !isbn(detail.isbn))
    return {...evidence,status:'unverified',availability:'unknown',stock:null,price:null,verifiedPrice:false,verifiedStock:false};
  const {units,availability,publishedPrice,...book} = detail;
  const quantity = integer(units);
  const stock = units != null && quantity === null ? inventory('unknown') : inventory(availability,quantity);
  return {...evidence,...book,isbn:isbn(book.isbn),status:'observed',sourceId:url.pathname,
    publishedPrice,price:publishedPrice?.toman ?? null,verifiedPrice:publishedPrice?.toman != null,
    publishedAvailability:availability,explicitUnits:quantity,...stock};
}

export async function readPublicBook(rawUrl) {
  const url = publicPage(rawUrl);
  const response = await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)});
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html'))
    throw new Error('Catalog page unavailable');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 2000000) throw new Error('Catalog page too large');
    chunks.push(chunk);
  }
  return parsePublicBook(Buffer.concat(chunks).toString('utf8'),url.href,Date.now());
}
