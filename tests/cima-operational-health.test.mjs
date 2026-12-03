import test from 'node:test';
import assert from 'node:assert/strict';
import {operationalHealth as health} from '../lib/crm/operational-health.mjs';
const config={providerConfigured:true,webhookConfigured:true,metrics:{storedProfiles:1,queuedEvents:0,humanReviews:0,activeCustomerFields:0}};
test('configured is not verified delivery',()=>{const r=health(config);assert.equal(r.status,'ready');assert.equal(r.deliveryVerified,false);});
test('no account requires setup',()=>assert.equal(health({...config,metrics:{...config.metrics,storedProfiles:0}}).status,'setup_required'));
test('missing metrics fail closed and remain unknown',()=>{const r=health({...config,metrics:{...config.metrics,queuedEvents:null}});assert.equal(r.status,'degraded');assert.equal(r.checks.queuedEvents,null);});
test('missing provider or webhook configuration is degraded',()=>{for(const key of ['providerConfigured','webhookConfigured'])assert.equal(health({...config,[key]:false}).status,'degraded');});
