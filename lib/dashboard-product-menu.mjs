const dashboardProducts=['site_builder','crm','apu'];
export function groupDashboardProducts(subscriptions,now) {
 const activeCodes=new Set((Array.isArray(subscriptions)?subscriptions:[]).filter(row=>{
  if(!row?.starts_at||!row?.expires_at)return false;
  const starts=Date.parse(row.starts_at), expires=Date.parse(row.expires_at);
  return Number.isFinite(starts)&&Number.isFinite(expires)&&starts<=now&&expires>now;
 }).map(row=>row.store_products?.service_code));
 return { label:activeCodes.size?'سایر محصولات':'محصولات',
  active:dashboardProducts.filter(code=>activeCodes.has(code)),
  other:dashboardProducts.filter(code=>!activeCodes.has(code)) };
}
