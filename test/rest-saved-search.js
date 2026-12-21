'use strict';
// Self-check: saved messages, recent mentions, message ack and search wiring.
const assert = require('assert');
require('../src/index');
const { createMockClient, lastCall } = require('./helpers/rest-mock');
const SavedMessageManager = require('../src/managers/SavedMessageManager');
const SearchManager = require('../src/managers/SearchManager');
const MessageManager = require('../src/managers/MessageManager');
const { Message } = require('../src/structures/Message');
const ClientUser = require('../src/structures/ClientUser');

(async () => {
  const { client, calls } = createMockClient({
    'GET /users/@me/saved-messages': { results: [{ save_data: { channel_id: 'c1', message_id: 'm1' } }] },
    'PUT /users/@me/saved-messages/c1/m1': { save_data: { channel_id: 'c1', message_id: 'm1' } },
    'DELETE /users/@me/saved-messages/c1/m1': null,
    'GET /users/@me/mentions': [{ id: 'm2' }],
    'DELETE /users/@me/mentions/m2': null,
    'POST /channels/c1/messages/m1/ack': { token: 'ack-token' },
    'GET /guilds/g1/messages/search': { total_results: 1, messages: [] },
    'GET /channels/c1/messages/search': { total_results: 0, messages: [] },
    'POST /guilds/g1/messages/search/tabs': { tabs: {} },
    'POST /channels/c1/messages/search/tabs': { tabs: {} },
    'POST /users/@me/messages/search/tabs': { tabs: {} },
    'POST /channels/preload-messages': [{ id: 'm9' }],
  });

  const saved = new SavedMessageManager(client);
  assert.strictEqual((await saved.fetch())[0].save_data.message_id, 'm1');
  await saved.save({ id: 'c1' }, { id: 'm1' }, { due_at: '2026-01-02T00:00:00.000Z' });
  assert.deepStrictEqual(lastCall(calls).options.data, { due_at: '2026-01-02T00:00:00.000Z' });
  await saved.unsave('c1', 'm1');
  assert.strictEqual(lastCall(calls).method, 'DELETE');

  client.savedMessages = saved;
  const message = Object.assign(Object.create(Message.prototype), { client, channelId: 'c1', id: 'm1' });
  await message.save({ due_at: '2026-01-02T00:00:00.000Z' });
  assert.strictEqual(lastCall(calls).path, 'users/@me/saved-messages/c1/m1');
  await message.unsave();
  assert.strictEqual(lastCall(calls).method, 'DELETE');

  await message.ack({ manual: true, mention_count: 3 });
  assert.deepStrictEqual(lastCall(calls).options.data, { manual: true, mention_count: 3 });
  await message.markRead();
  assert.deepStrictEqual(lastCall(calls).options.data, { token: null });
  await message.markUnread();
  assert.deepStrictEqual(lastCall(calls).options.data, { manual: true, mention_count: 1 });

  const user = Object.assign(Object.create(ClientUser.prototype), { client });
  await user.fetchMentions({ limit: 10, guild_id: 'g1' });
  assert.deepStrictEqual(lastCall(calls).options.query, { limit: 10, guild_id: 'g1' });
  await user.deleteRecentMention({ id: 'm2' });
  assert.strictEqual(lastCall(calls).method, 'DELETE');
  assert.strictEqual(lastCall(calls).path, 'users/@me/mentions/m2');

  client.search = new SearchManager(client);
  const search = client.search;
  await search.guild({ id: 'g1' }, { content: 'hi', limit: 10 });
  assert.deepStrictEqual(lastCall(calls).options.query, { content: 'hi', limit: 10 });
  await search.channel('c1', { author_id: 'u1' });
  assert.strictEqual(lastCall(calls).path, 'channels/c1/messages/search');
  await search.guildTabs('g1', { tabs: { messages: { content: 'hi' } } });
  assert.strictEqual(lastCall(calls).path, 'guilds/g1/messages/search/tabs');
  await search.channelTabs('c1', { tabs: { pins: { pinned: true } } });
  assert.strictEqual(lastCall(calls).path, 'channels/c1/messages/search/tabs');
  await search.userTabs({ tabs: { media: { has: ['image'] } } });
  assert.strictEqual(lastCall(calls).path, 'users/@me/messages/search/tabs');
  await search.preload(['c1', { id: 'c2' }]);
  assert.deepStrictEqual(lastCall(calls).options.data, { channel_ids: ['c1', 'c2'] });
  assert.strictEqual(lastCall(calls).path, 'channels/preload-messages');

  // MessageManager#searchTabs picks guild vs private channel route.
  const guildMessages = Object.assign(Object.create(MessageManager.prototype), {
    client,
    channel: { id: 'c1', guildId: 'g1' },
  });
  await guildMessages.searchTabs({ links: { has: ['link'] } }, { include_nsfw: true });
  assert.strictEqual(lastCall(calls).path, 'guilds/g1/messages/search/tabs');
  assert.deepStrictEqual(lastCall(calls).options.data, {
    tabs: { links: { has: ['link'] } },
    include_nsfw: true,
  });

  const dmMessages = Object.assign(Object.create(MessageManager.prototype), {
    client,
    channel: { id: 'c1', guildId: null },
  });
  await dmMessages.searchTabs({ files: { has: ['file'] } });
  assert.strictEqual(lastCall(calls).path, 'channels/c1/messages/search/tabs');

  console.log('ok');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
