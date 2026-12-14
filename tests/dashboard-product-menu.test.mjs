import test from 'node:test';
import assert from 'node:assert/strict';
import {groupDashboardProducts} from '../lib/dashboard-product-menu.mjs';
const now=Date.parse('2026-12-14T20:00:00Z');
const sub=(code,starts_at='2026-12-01T00:00:00Z',expires_at='2027-01-01T00:00:00Z')=>({starts_at,expires_at,store_products:{service_code:code}});
test('inactive, upcoming and expired products remain grouped',()=>{
 assert.deepEqual(groupDashboardProducts([sub('crm','2026-11-01T00:00:00Z','2026-12-14T20:00:00Z'),sub('apu','2026-12-15T00:00:00Z')],now),
 {label:'محصولات',active:[],other:['site_builder','crm','apu']});
});
test('one active product moves out and the inactive ones stay grouped',()=>{
 assert.deepEqual(groupDashboardProducts([sub('crm')],now),{label:'سایر محصولات',active:['crm'],other:['site_builder','apu']});
});
test('multiple active products are each shown once',()=>{
 assert.deepEqual(groupDashboardProducts([sub('apu'),sub('site_builder'),sub('apu')],now),{label:'سایر محصولات',active:['site_builder','apu'],other:['crm']});
});
test('no collapsed group is needed when all products are active',()=>{
 assert.deepEqual(groupDashboardProducts([sub('apu'),sub('site_builder'),sub('crm')],now).other,[]);
});
