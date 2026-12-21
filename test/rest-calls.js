'use strict';
// Self-check: DM/group call and recipient endpoint wiring.
const assert = require('assert');
require('../src/index');
const { Collection } = require('@discordjs/collection');
const { createMockClient, lastCall } = require('./helpers/rest-mock');
const DMChannel = require('../src/structures/DMChannel');
const GroupDMChannel = require('../src/structures/GroupDMChannel');
const ClientUser = require('../src/structures/ClientUser');

(async () => {
  const { client, calls } = createMockClient({
    'GET /channels/dm1/call': { ringable: true },
    'PATCH /channels/dm1/call': null,
    'POST /channels/dm1/call/ring': null,
    'POST /channels/dm1/call/stop-ringing': null,
    'PUT /channels/dm1/recipients/u2': { id: 'gdm2' },
    'PUT /channels/dm1/recipients/@me': { id: 'dm1' },
    'DELETE /channels/dm1/recipients/@me': { id: 'dm1' },
    'GET /channels/gdm1/call': { ringable: false },
    'PATCH /channels/gdm1/call': null,
    'POST /channels/gdm1/call/stop-ringing': null,
    'PUT /channels/gdm1/recipients/u3': null,
    'DELETE /channels/gdm1/recipients/u3': null,
    'PUT /channels/recipients/@me/batch-reject': [{ id: 'dm2' }],
  });

  const dm = Object.assign(Object.create(DMChannel.prototype), {
    client,
    id: 'dm1',
    messageRequest: true,
  });
  client.channels._add = channel => channel;

  const eligibility = await dm.fetchCall();
  assert.strictEqual(eligibility.ringable, true);
  await dm.modifyCall({ region: 'us-west' });
  assert.deepStrictEqual(lastCall(calls).options.data, { region: 'us-west' });
  assert.strictEqual(lastCall(calls).method, 'PATCH');

  await dm.stopRinging(['u2', { id: 'u3' }]);
  assert.deepStrictEqual(lastCall(calls).options.data, { recipients: ['u2', 'u3'] });
  assert.strictEqual(lastCall(calls).path, 'channels/dm1/call/stop-ringing');
  await dm.stopRinging();
  assert.deepStrictEqual(lastCall(calls).options.data, { recipients: null });

  await dm.addRecipient('u2', { nick: 'two' });
  assert.deepStrictEqual(lastCall(calls).options.data, { nick: 'two' });
  assert.strictEqual(lastCall(calls).path, 'channels/dm1/recipients/u2');

  await dm.ring();
  assert.strictEqual(lastCall(calls).path, 'channels/dm1/call/ring');

  // Message request @me endpoints.
  await dm.acceptMessageRequest();
  assert.strictEqual(lastCall(calls).method, 'PUT');
  assert.deepStrictEqual(lastCall(calls).options.data, { consent_status: 2 });
  assert.strictEqual(dm.messageRequest, false);
  dm.messageRequest = true;
  await dm.cancelMessageRequest();
  assert.strictEqual(lastCall(calls).method, 'DELETE');
  assert.strictEqual(lastCall(calls).path, 'channels/dm1/recipients/@me');

  client.users.cache = new Collection([
    ['u2', { id: 'u2' }],
    ['u3', { id: 'u3' }],
    ['me', { id: 'me' }],
  ]);
  client.user = { id: 'me' };
  const gdm = Object.assign(Object.create(GroupDMChannel.prototype), {
    client,
    id: 'gdm1',
    _recipients: [{ id: 'u2' }, { id: 'u3' }],
  });
  assert.strictEqual((await gdm.fetchCall()).ringable, false);
  await gdm.modifyCall({ region: 'rotterdam' });
  assert.deepStrictEqual(lastCall(calls).options.data, { region: 'rotterdam' });
  await gdm.stopRinging(['u2']);
  assert.deepStrictEqual(lastCall(calls).options.data, { recipients: ['u2'] });
  assert.strictEqual(lastCall(calls).path, 'channels/gdm1/call/stop-ringing');
  await gdm.stopRinging(['u-not-in-channel']);
  assert.deepStrictEqual(lastCall(calls).options.data, { recipients: null });

  await gdm.addUser('u3');
  assert.strictEqual(lastCall(calls).method, 'PUT');
  assert.strictEqual(lastCall(calls).path, 'channels/gdm1/recipients/u3');
  await gdm.removeUser('u3');
  assert.strictEqual(lastCall(calls).method, 'DELETE');

  const user = Object.assign(Object.create(ClientUser.prototype), { client });
  const rejected = await user.batchRejectMessageRequests(['dm2', { id: 'dm3' }]);
  assert.strictEqual(rejected[0].id, 'dm2');
  assert.strictEqual(lastCall(calls).path, 'channels/recipients/@me/batch-reject');
  assert.deepStrictEqual(lastCall(calls).options.data, { channel_ids: ['dm2', 'dm3'] });
  await user.batchRejectMessageRequests('dm4');
  assert.deepStrictEqual(lastCall(calls).options.data, { channel_ids: ['dm4'] });

  console.log('ok');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
