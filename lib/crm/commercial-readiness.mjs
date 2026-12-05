export function crmSubscription(rows, now = Date.now()) {
 const crm = rows.filter(row => row.store_products?.service_code === 'crm')
  .map(row => ({start:Date.parse(row.starts_at), end:Date.parse(row.expires_at)}))
  .filter(row => Number.isFinite(row.start) && Number.isFinite(row.end) && row.end > row.start);
 const active = crm.filter(row => row.start <= now && now < row.end);
 if (active.length) return {state:'active', at:Math.max(...active.map(row=>row.end))};
 const upcoming = crm.filter(row => row.start > now);
 if (upcoming.length) return {state:'upcoming', at:Math.min(...upcoming.map(row=>row.start))};
 return crm.length ? {state:'expired',at:Math.max(...crm.map(row=>row.end))} : {state:'inactive',at:null};
}

export function connectionState({data,error,loading},platform='instagram') {
 if (error) return 'unavailable';
 if (!data) return loading ? 'checking' : 'unknown';
 if (data.entitled !== true) return 'restricted';
 if (data.enabled !== true) return 'disabled';
 const accounts = (data.accounts || []).filter(account=>account.platform===platform);
 if (accounts.some(account=>account.connected===true&&account.needsReconnect!==true)) return 'connected';
 return accounts.length ? 'reconnect' : 'first';
}

export function connectionRecovery(status) {
 if (status===401) return 'نشست شما پایان یافته است. دوباره وارد پنل شوید.';
 if (status===403) return 'ابتدا وضعیت اشتراک سیما را بررسی کنید و سپس دوباره تلاش کنید.';
 return 'وضعیت اتصال دریافت نشد. دوباره بررسی کنید و اگر مشکل ادامه داشت با پشتیبانی دلسا تماس بگیرید.';
}

export function subscriptionPeriod(row, now=Date.now()) {
 const start=Date.parse(row.starts_at),end=Date.parse(row.expires_at);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return 'unavailable';
 if(now<start)return 'upcoming';
 return now<end?'active':'expired';
}

export async function readCrmEntitlement(db) {
 try {
  const {data,error}=await db.rpc('has_active_crm');
  return error?'unavailable':data===true?'active':'denied';
 } catch {
  return 'unavailable';
 }
}
