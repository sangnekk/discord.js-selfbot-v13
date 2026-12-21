'use strict';
// Self-check: events from a replaced WebSocket must not tear down the current connection,
// and each new connection starts with a fresh close flag for the zombie check.
const assert = require('assert');
const WebSocket = require('../src/WebSocket');
const Client = require('../src/client/Client');
const WebSocketShard = require('../src/client/websocket/WebSocketShard');

const sockets = [];
WebSocket.create = () => {
  const ws = { readyState: WebSocket.CONNECTING, close() {}, terminate() {} };
  sockets.push(ws);
  return ws;
};

const manager = {
  gateway: 'wss://gateway.invalid',
  debug() {},
  client: { options: { ws: { version: 9 }, closeTimeout: 5_000 }, emit() {} },
};
const shard = new WebSocketShard(manager, 0);
let closes = 0;
shard.on('close', () => closes++);

shard.connect().catch(() => null);
const first = sockets[0];
shard.destroy({ emit: false, log: false });
shard.connect().catch(() => null);
const second = sockets[1];
assert.strictEqual(shard.connection, second);

// The first socket's close arrives late: ignored, the new connection survives.
first.onclose({ code: 1006 });
assert.strictEqual(shard.connection, second);
assert.strictEqual(closes, 0);

// Messages from the old socket are ignored as well.
let packets = 0;
shard.onMessage = () => packets++;
first.onmessage({ data: '{}' });
assert.strictEqual(packets, 0);

// The current socket's close is still handled and triggers a reconnect.
second.onclose({ code: 1006 });
assert.strictEqual(shard.connection, null);
assert.strictEqual(closes, 1);
assert.strictEqual(shard.closeEmitted, true);

// A new connection resets the flag, so a later zombie close is not skipped.
shard.connect().catch(() => null);
assert.strictEqual(shard.closeEmitted, false);
shard.setHelloTimeout(-1);
shard.setWsCloseTimeout(-1);

// Interactions wait for a session instead of sending session_id: null.
const fakeClient = () => {
  const client = Object.create(Client.prototype);
  Object.defineProperty(client, 'sessionId', { value: null, writable: true });
  client.ws = { shards: { size: 1 }, destroyed: false };
  return client;
};
(async () => {
  const reconnecting = fakeClient();
  assert.strictEqual(reconnecting._sessionPending, true);
  setTimeout(() => (reconnecting.sessionId = 'abc'), 300);
  assert.strictEqual(await reconnecting._waitForSession(5_000), 'abc');
  assert.strictEqual(reconnecting._sessionPending, false);

  assert.strictEqual(await fakeClient()._waitForSession(300), null);

  // Not connected at all: nothing to wait for.
  const offline = fakeClient();
  offline.ws.shards.size = 0;
  assert.strictEqual(offline._sessionPending, false);

  console.log('ok');
})();
