export const stages = ['new', 'qualified', 'offered', 'won', 'lost'];
export const lifecycleStates = ['new', 'active', 'dormant', 'closed'];
export const stageLabels = {new:'جدید', qualified:'واجد شرایط', offered:'پیشنهاد ارسال‌شده', won:'موفق', lost:'از دست‌رفته'};
export const lifecycleLabels = {new:'جدید', active:'فعال', dormant:'راکد', closed:'بایگانی'};

export function followupEligibility(customer, lead, scheduledCustomers) {
 if (!customer || customer.do_not_contact !== false || customer.status === 'closed') return 'blocked';
 if (lead.customer_id !== customer.id || !stages.slice(0,3).includes(lead.stage)) return 'closed';
 return scheduledCustomers.has(customer.id) ? 'existing' : 'ready';
}

export function workspaceSnapshot({customers=[],leads=[],tasks=[],recommendations=[]}, now=Date.now()) {
 const byId = new Map(customers.map(customer => [customer.id, customer]));
 const scheduledCustomers = new Set(tasks.filter(task => task.status === 'scheduled').map(task => task.customer_id));
 const due = tasks.filter(task => task.status === 'scheduled' && Date.parse(task.due_at) <= now &&
  byId.get(task.customer_id)?.do_not_contact === false && byId.get(task.customer_id)?.status !== 'closed')
  .sort((a,b) => Date.parse(a.due_at)-Date.parse(b.due_at));
 const lifecycle = Object.fromEntries(lifecycleStates.map(state => [state, 0]));
 for (const customer of customers) if (Object.hasOwn(lifecycle, customer.status)) lifecycle[customer.status]++;
 const pipeline = Object.fromEntries(stages.map(stage => [stage, []]));
 for (const lead of leads) {
  const customer = byId.get(lead.customer_id);
  if (!customer || !Object.hasOwn(pipeline, lead.stage)) continue;
  pipeline[lead.stage].push({...lead, customer, followup:followupEligibility(customer,lead,scheduledCustomers)});
 }
 const priorities = recommendations.filter(item => {
  const customer = byId.get(item.customerId);
  return customer?.do_not_contact === false && customer.status !== 'closed';
 });
 return {byId,due,lifecycle,pipeline,priorities};
}

export function localDateTime(timestamp) {
 const d = new Date(timestamp);
 return new Date(timestamp - d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
