'use strict';
// Self-check: a non-resumable INVALID_SESSION must force a fresh reconnect,
// otherwise the shard keeps a dead session (session_id: null on interactions).
const assert = require('assert');
const WebSocketShard = require('../src/client/websocket/WebSocketShard');

function makeShard() {
  const calls = { destroy: [], resume: 0 };
  const shard = {
    sequence: 42,
    sessionId: 'abc',
    status: 'READY',
    debug() {},
    emit() {},
    setHelloTimeout() {},
    _send() {},
    identifyResume() { calls.resume++; },
    destroy(opts) { calls.destroy.push(opts); },
    calls,
  };
  return shard;
}

// Resumable: resume in place, no destroy.
const resumable = makeShard();
WebSocketShard.prototype.onPacket.call(resumable, { op: 9, d: true });
assert.strictEqual(resumable.calls.resume, 1);
assert.strictEqual(resumable.calls.destroy.length, 0);

// Not resumable: clear session and destroy with reset to reconnect.
const invalid = makeShard();
WebSocketShard.prototype.onPacket.call(invalid, { op: 9, d: false });
assert.strictEqual(invalid.sessionId, null);
assert.strictEqual(invalid.sequence, -1);
assert.strictEqual(invalid.calls.destroy.length, 1);
assert.strictEqual(invalid.calls.destroy[0].reset, true);

console.log('ok');
