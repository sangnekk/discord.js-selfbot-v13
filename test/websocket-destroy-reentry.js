'use strict';
// Self-check: destroy() must tolerate a synchronous close() that re-enters
// destroy()/onClose and nulls this.connection.
const assert = require('assert');
const WebSocketShard = require('../src/client/websocket/WebSocketShard');
const WebSocket = require('../src/WebSocket');
const { Status } = require('../src/util/Constants');

const shard = Object.create(WebSocketShard.prototype);
Object.assign(shard, {
  connection: null,
  sequence: 1,
  closeSequence: 1,
  sessionId: 'abc',
  resumeURL: null,
  ratelimit: { remaining: 1, total: 1, queue: [], timer: null },
  manager: { client: { options: { closeTimeout: 50 } } },
  debug() {},
  emit() {},
  setHeartbeatTimer() {},
  setHelloTimeout() {},
  setWsCloseTimeout() {},
  _emitDestroyed() {
    this.emittedDestroyed = true;
  },
});
shard.connection = {
  readyState: WebSocket.CLOSED,
  close() {
    shard.connection = null; // simulate synchronous onClose re-entry
    throw new Error('already closed');
  },
  terminate() {},
};

assert.doesNotThrow(() => shard.destroy({ emit: true, log: false }));
assert.strictEqual(shard.emittedDestroyed, true);
assert.strictEqual(shard.status, Status.DISCONNECTED);

console.log('ok');
