import test from 'node:test';
import assert from 'node:assert/strict';
import {telegramMessage, verifyTelegramSecret} from '../lib/crm/telegram.mjs';

const message = {
  from: {id: 42, is_bot: false, first_name: 'مشتری'},
  chat: {id: 42, type: 'private'},
  message_id: 7,
  date: 1796499124,
  text: ' سلام ',
};

test('accepts private bot messages with a stable sender and message ID', () => {
  const result = telegramMessage({message});
  assert.equal(result.sender, '42');
  assert.equal(result.messageId, '7');
  assert.equal(result.name, 'مشتری');
  assert.equal(result.body, 'سلام');
});

test('ignores group, bot, mismatched and non-text messages', () => {
  for (const change of [
    {chat: {id: -42, type: 'group'}},
    {chat: {id: 43, type: 'private'}},
    {from: {...message.from, is_bot: true}},
    {text: undefined},
  ]) assert.equal(telegramMessage({message: {...message, ...change}}), null);
  assert.equal(telegramMessage({edited_message: message}), null);
});

test('requires the configured webhook secret', () => {
  assert.equal(verifyTelegramSecret('abc', 'abc'), true);
  assert.equal(verifyTelegramSecret('abd', 'abc'), false);
  assert.equal(verifyTelegramSecret('ab', 'abc'), false);
  assert.equal(verifyTelegramSecret('', ''), false);
});
