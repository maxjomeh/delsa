// Configuration is not proof of provider delivery. Unknown metrics never become zero.
export function operationalHealth({providerConfigured,webhookConfigured,metrics={}}){
 const keys=['storedProfiles','queuedEvents','humanReviews','activeCustomerFields'];
 const checks=Object.fromEntries(keys.map(k=>[k,Number.isSafeInteger(metrics[k])&&metrics[k]>=0?metrics[k]:null]));
 const unavailable=keys.filter(k=>checks[k]===null);
 const reasons=[];
 if(!providerConfigured)reasons.push('provider_not_configured');
 if(!webhookConfigured)reasons.push('webhook_not_configured');
 if(unavailable.length)reasons.push('metrics_unavailable');
 if(checks.storedProfiles===0)reasons.push('no_stored_profiles');
 const status=!providerConfigured||!webhookConfigured||unavailable.length?'degraded':checks.storedProfiles===0?'setup_required':'ready';
 return {status,reasons,checks:{channelConnection:providerConfigured?'configured':'not_configured_in_this_deployment',webhook:webhookConfigured?'configured':'not_configured_in_this_deployment',...checks},deliveryVerified:false,note:'Configuration and queue snapshot only; not proof of end-to-end provider delivery.'};
}
