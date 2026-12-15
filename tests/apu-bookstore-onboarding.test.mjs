import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKSTORE_PLATFORMS, BOOKSTORE_SOURCES, changeBookstoreSetup, isBookstoreSetup,
} from '../lib/apu/bookstore-onboarding.mjs';

test('all three platforms accept either or both initial sources after choosing bookstore', () => {
  assert.deepEqual(Object.keys(BOOKSTORE_PLATFORMS), ['digify', 'wordpress', 'delsa_builder']);
  assert.deepEqual(Object.keys(BOOKSTORE_SOURCES), ['qoqnoos', 'gostaresh']);
  for (const platform of Object.keys(BOOKSTORE_PLATFORMS)) {
    for (const sources of [['qoqnoos'], ['gostaresh'], ['qoqnoos','gostaresh']]) {
      assert.equal(isBookstoreSetup({ industry: 'bookstore', platform, sources }), true);
    }
  }
});

test('incomplete and unsupported combinations are invalid', () => {
  for (const value of [null, {}, { industry:'bookstore', platform:'digify', sources:[] },
    { industry:'other', platform:'digify', sources:['qoqnoos'] },
    { industry:'bookstore', platform:'constructor', sources:['qoqnoos'] },
    { industry:'bookstore', platform:'wordpress', sources:['other'] }]) {
    assert.equal(isBookstoreSetup(value), false);
  }
});

test('changing an upstream choice clears downstream selections', () => {
  const saved = { industry:'bookstore', platform:'digify', sources:['qoqnoos'] };
  assert.deepEqual(changeBookstoreSetup(saved, 'platform', 'wordpress'), { ...saved, platform:'wordpress', sources:[] });
  assert.deepEqual(changeBookstoreSetup(saved, 'industry', ''), { industry:'', platform:'', sources:[] });
  assert.equal(changeBookstoreSetup(saved, 'platform', 'digify'), saved);
  const both = changeBookstoreSetup(saved, 'source', 'gostaresh');
  assert.deepEqual(both.sources, ['qoqnoos', 'gostaresh']);
  assert.deepEqual(changeBookstoreSetup(both, 'source', 'qoqnoos').sources, ['gostaresh']);
  assert.equal(isBookstoreSetup({ ...saved, sources: ['qoqnoos','qoqnoos'] }), false);
});

test('a secure custom source link can be the only source, and is reset with the platform',()=>{
 const v={industry:'bookstore',platform:'digify',sources:[],source_url:'https://example.com/catalog'};
 assert.equal(isBookstoreSetup(v),true);
 assert.equal(changeBookstoreSetup(v,'platform','wordpress').source_url,'');
 for(const source_url of ['http://example.com','javascript:alert(1)','https://user:pass@example.com','https://localhost','https://example.com/ bad'])
  assert.equal(isBookstoreSetup({...v,source_url,sources:['qoqnoos']}),false);
});
