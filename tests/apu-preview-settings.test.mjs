import test from 'node:test';
import assert from 'node:assert/strict';
import { readBookstorePreview, saveBookstorePreview } from '../lib/apu/bookstore-onboarding.mjs';

test('preview settings persist per signed-in account, never saving extra fields', () => {
 const store = new Map();
 const storage = { getItem:key=>store.get(key), setItem:(key,v)=>store.set(key,v) };
 const setup = { industry:'bookstore', platform:'digify', sources:['qoqnoos','gostaresh'], source_url:'' };
 saveBookstorePreview(storage, 'pilot', { ...setup, password:'synthetic-sensitive-data', session:'synthetic' });
 assert.deepEqual(readBookstorePreview(storage,'pilot'), setup);
 assert.equal(readBookstorePreview(storage,'other'), null);
 assert.ok([...store.values()].every(value=>!value.includes('synthetic')));
 assert.throws(()=>saveBookstorePreview(storage,'pilot',{...setup,sources:[]}));
 assert.deepEqual(readBookstorePreview(storage,'pilot'), setup);
});
