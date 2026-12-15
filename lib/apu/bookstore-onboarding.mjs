export const APU_INDUSTRIES = Object.freeze({ bookstore: 'کتاب‌فروشی آنلاین' });
export const BOOKSTORE_PLATFORMS = Object.freeze({ digify: 'دیجی‌فای', wordpress: 'وردپرس', delsa_builder: 'سایت‌ساز دلسا' });
export const BOOKSTORE_SOURCES = Object.freeze({ qoqnoos: 'پخش ققنوس', gostaresh: 'گسترش' });

// Saved as setup metadata only. Never fetched by the dashboard.
export function isBookstoreSourceUrl(raw) {
 if(typeof raw!=='string'||raw.length>500||!/^https:\/\//i.test(raw)||/[\s\\]/.test(raw))return false;
 try {const url=new URL(raw);return !url.username&&!url.password&&url.hostname.includes('.')&&/^[a-z0-9.-]+$/i.test(url.hostname);}
 catch {return false;}
}

export function isBookstoreSetup(value) {
  return value != null && value.industry === 'bookstore' &&
    Object.hasOwn(BOOKSTORE_PLATFORMS, value.platform) &&
    Array.isArray(value.sources) && (value.sources.length > 0 || isBookstoreSourceUrl(value.source_url)) &&
    (value.source_url == null || value.source_url === '' || isBookstoreSourceUrl(value.source_url)) &&
    new Set(value.sources).size === value.sources.length &&
    value.sources.every(source => Object.hasOwn(BOOKSTORE_SOURCES, source));
}

export function changeBookstoreSetup(current, field, value) {
  if (field !== 'source' && current[field] === value) return current;
  const clearedUrl = Object.hasOwn(current,'source_url') ? {source_url:''} : {};
  switch (field) {
    case 'industry': return { industry: value, platform: '', sources: [], ...clearedUrl };
    case 'platform': return { ...current, platform: value, sources: [], ...clearedUrl };
    case 'source_url': return { ...current, source_url: value };
    case 'source':
      if (!Object.hasOwn(BOOKSTORE_SOURCES, value)) return current;
      return { ...current, sources: current.sources.includes(value)
        ? current.sources.filter(source => source !== value) : [...current.sources, value] };
    default: return current;
  }
}
