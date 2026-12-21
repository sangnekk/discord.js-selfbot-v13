'use strict';
// Self-check against a local fake gateway:
// 1. An error thrown while handling one packet must not stall the WebSocket. ws stops delivering
//    messages after a listener throws, so heartbeat ACKs stop, the shard looks like a zombie and
//    the session is thrown away.
// 2. A zombie connection keeps its session so it can RESUME instead of re-identifying.
const assert = require('assert');
const process = require('node:process');
const { WebSocketServer } = require('ws');
const WebSocketShard = require('../src/client/websocket/WebSocketShard');

const surfaced = [];
process.on('uncaughtException', error => surfaced.push(error.message));

const wss = new WebSocketServer({ port: 0 }, async () => {
  const gateway = `ws://127.0.0.1:${wss.address().port}`;
  let acks = 0;
  let afterThrow = 0;
  let resumeData = null;

  wss.on('connection', socket => {
    const send = payload => socket.send(JSON.stringify(payload));
    send({ op: 10, d: { heartbeat_interval: 100 } });
    socket.on('message', raw => {
      const { op, d } = JSON.parse(raw);
      if (op === 1) {
        acks++;
        send({ op: 11 });
      } else if (op === 2) {
        send({ op: 0, t: 'READY', s: 1, d: { session_id: 'sess-1', resume_gateway_url: gateway, guilds: [] } });
        send({ op: 0, t: 'BOOM', s: 2, d: {} });
        setTimeout(() => send({ op: 0, t: 'AFTER', s: 3, d: {} }), 300);
      } else if (op === 6) {
        resumeData = d;
      }
    });
  });

  const manager = {
    gateway,
    debug() {},
    handlePacket(packet) {
      if (packet.t === 'BOOM') throw new Error('handler crashed');
      if (packet.t === 'AFTER') afterThrow++;
    },
    emit() {},
    client: {
      token: 'token',
      options: { ws: { version: 9, properties: {} }, closeTimeout: 5_000 },
      emit() {},
    },
  };
  const shard = new WebSocketShard(manager, 0);
  try {
    await run(shard, () => ({ acks, afterThrow, resumeData }));
  } catch (error) {
    console.error('FAIL:', error.message);
    process.exit(1);
  }
  shard.destroy({ emit: false, log: false });
  shard.setWsCloseTimeout(-1);
  wss.close();
  console.log('ok');
  process.exit(0);
});

async function run(shard, state) {
  let closes = 0;
  shard.on('close', () => closes++);
  shard.connect().catch(() => null);

  await new Promise(resolve => setTimeout(resolve, 900));
  const acksBefore = state().acks;
  await new Promise(resolve => setTimeout(resolve, 400));

  assert.deepStrictEqual(surfaced, ['handler crashed'], 'the handler error still surfaces');
  assert.strictEqual(state().afterThrow, 1, 'packets after the failing one are still delivered');
  assert.ok(state().acks > acksBefore, 'heartbeats keep being acknowledged');
  assert.strictEqual(closes, 0, 'the connection was not torn down');
  assert.strictEqual(shard.sessionId, 'sess-1', 'the session is kept');

  // Zombie: no ACK since the last heartbeat. Close, but keep the session and resume with it.
  shard.lastHeartbeatAcked = false;
  shard.status = 0;
  shard.sendHeartbeat();
  assert.strictEqual(shard.sessionId, 'sess-1', 'a zombie connection keeps its session');
  shard.connect().catch(() => null);
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.strictEqual(state().resumeData?.session_id, 'sess-1', 'it resumes instead of re-identifying');
}
