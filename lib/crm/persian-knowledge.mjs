// Canonicalize Persian orthography, including Arabic keyboard variants.
export function normalizePersian(value) {
 return String(value ?? '').normalize('NFKC').toLocaleLowerCase('fa-IR')
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ةۀ]/g, 'ه')
  .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06f0 : 0x0660)))
  .replace(/[\p{M}\u0640\u200d\u200e\u200f\u061c]/gu, '')
  .replace(/\u200c/g, ' ').replace(/\s+/gu, ' ').trim();
}

const equivalentPhrases = [
 [/(?<![\p{L}\p{N}])(?:ساعات?|ساعت\s*های)\s+(?:کار(?:ی)?|پاسخ\s*گویی)(?![\p{L}\p{N}])/gu, ' ساعت کاری '],
 [/(?<![\p{L}\p{N}])زمان\s+فعالیت(?![\p{L}\p{N}])/gu, ' ساعت کاری '],
 [/(?<![\p{L}\p{N}])نشانی(?![\p{L}\p{N}])/gu, ' آدرس '],
 [/(?<![\p{L}\p{N}])(?:کجاست|کجاس|کجا\s+هست(?:ید|ین|ش)?)(?![\p{L}\p{N}])/gu, ' کجا '],
 [/(?<![\p{L}\p{N}])چه\s+(?:زمانی|موقع|ساعتی)(?![\p{L}\p{N}])/gu, ' کی '],
];
const filler = new Set('سلام لطفا بفرمایید ممنون شما چیه چیست چه کی کجا هست هستش هستید هستین است دارین دارید'.split(' '));

export function questionKey(value) {
 let text = normalizePersian(value).replace(
  /[+-]?\d+(?:[.:/,٫٬-]\d+)*|[^\p{L}\p{N}\s]/gu,
  part => /\d/u.test(part) ? part : ' ',
 );
 for (const [pattern, replacement] of equivalentPhrases) text = text.replace(pattern, replacement);
 return text.trim().split(/\s+/u).filter(word => word && !filler.has(word)).join(' ');
}

// Keep punctuation inside numbers and other meaningful answer text.
export const answerKey = value => normalizePersian(value).replace(/[.!؟?؛]+$/u, '').trim();
