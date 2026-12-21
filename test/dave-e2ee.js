'use strict';
// Self-check: DAVE (E2EE) session state machine + binary voice gateway framing,
// with @snazzah/davey mocked so the test runs without real MLS handshakes.
const assert = require('assert');
const EventEmitter = require('events');
const path = require('path');
const { execFileSync } = require('child_process');

const daveyPath = require.resolve('@snazzah/davey');

class FakeNativeSession {
  static instances = [];
  constructor(protocolVersion, userId, channelId) {
    this.protocolVersion = protocolVersion;
    this.userId = userId;
    this.channelId = channelId;
    this.ready = false;
    this.passthrough = false;
    this.calls = [];
    this.proposalsResult = { commit: Buffer.from('commit'), welcome: Buffer.from('welcome') };
    this.commitResult = true;
    FakeNativeSession.instances.push(this);
  }
  getSerializedKeyPackage() {
    this.calls.push(['keyPackage']);
    return Buffer.from('kp');
  }
  setExternalSender(data) {
    this.calls.push(['external', Buffer.from(data).toString()]);
  }
  reinit(v, u, c) {
    this.calls.push(['reinit', v, u, c]);
    this.reset();
  }
  reset() {
    this.calls.push(['reset']);
    this.ready = false;
  }
  setPassthroughMode(mode, expiry) {
    this.calls.push(['passthrough', mode, expiry]);
    this.passthrough = mode;
  }
  processProposals(op, proposals, ids) {
    this.calls.push(['proposals', op, proposals.toString(), ids]);
    if (this.throwProposals) throw new Error('proposals failed');
    return this.proposalsResult;
  }
  processCommit(commit) {
    this.calls.push(['commit', commit.toString()]);
    if (this.throwCommit) throw new Error('commit failed');
    return this.commitResult;
  }
  processWelcome(welcome) {
    this.calls.push(['welcome', welcome.toString()]);
    if (this.throwWelcome) throw new Error('welcome failed');
  }
  prepareTransition(id, version) {
    this.calls.push(['prepare', id, version]);
    this.ready = version > 0;
  }
  executeTransition(id) {
    this.calls.push(['execute', id]);
    return true;
  }
  encryptOpus(packet) {
    this.calls.push(['encrypt', packet.toString()]);
    if (this.throwEncrypt) throw new Error('encrypt failed');
    return Buffer.concat([Buffer.from('E'), packet]);
  }
  decrypt(userId, mediaType, packet) {
    this.calls.push(['decrypt', userId, mediaType, packet.toString()]);
    if (this.throwDecrypt) throw new Error('decrypt failed');
    return Buffer.concat([Buffer.from('D'), packet]);
  }
  canPassthrough() {
    return this.passthrough;
  }
}

const fakeDavey = {
  DAVE_PROTOCOL_VERSION: 1,
  MediaType: { AUDIO: 0, VIDEO: 1 },
  DAVESession: FakeNativeSession,
};
require.cache[daveyPath] = {
  id: daveyPath,
  filename: daveyPath,
  loaded: true,
  exports: fakeDavey,
};

const { DAVESession, getMaxProtocolVersion } = require('../src/client/voice/networking/DAVESession');
const VoiceWebSocket = require('../src/client/voice/networking/VoiceWebSocket');
const VoiceConnection = require('../src/client/voice/VoiceConnection');

// ---- DAVESession state machine ----
assert.strictEqual(getMaxProtocolVersion(), 1);

const session = new DAVESession(1, 'self', 'chan');
const events = [];
session.on('keyPackage', kp => events.push(['keyPackage', kp.toString()]));
session.on('invalidateTransition', id => events.push(['invalidate', id]));

session.setExternalSender(Buffer.from('ext'));
assert.strictEqual(session.session, undefined, 'external sender stored before native session exists');
session.reinit();
const native = session.session;
assert.ok(native instanceof FakeNativeSession);
assert.deepStrictEqual(events[0], ['keyPackage', 'kp']);
assert.deepStrictEqual(native.calls[0], ['external', 'ext']);

// Proposals: op type byte is split off, connected clients passed as array, commit+welcome concatenated.
const proposalsPayload = Buffer.concat([Buffer.from([0]), Buffer.from('props')]);
const commitWelcome = session.processProposals(proposalsPayload, new Set(['self', 'other']));
assert.strictEqual(commitWelcome.toString(), 'commitwelcome');
assert.deepStrictEqual(native.calls.at(-1), ['proposals', 0, 'props', ['self', 'other']]);

// Proposal errors are contained (no throw, no commit sent).
native.throwProposals = true;
assert.strictEqual(session.processProposals(proposalsPayload, new Set()), null);
native.throwProposals = false;

// Welcome with transition 0 immediately establishes the epoch (native prepareTransition 0).
const welcomePayload = Buffer.concat([Buffer.from([0, 0]), Buffer.from('welc')]);
assert.deepStrictEqual(session.processWelcome(welcomePayload), { transitionId: 0, success: true });
assert.strictEqual(session.lastTransitionId, 0);
assert.strictEqual(native.ready, true);
assert.deepStrictEqual(native.calls.find(c => c[0] === 'prepare'), ['prepare', 0, 1]);

// Encrypt/decrypt paths (including silence frame passthrough).
const encrypted = session.encrypt(Buffer.from('opus'));
assert.strictEqual(encrypted.toString(), 'Eopus');
const silence = Buffer.from([0xf8, 0xff, 0xfe]);
assert.strictEqual(session.encrypt(silence), silence);
assert.strictEqual(session.decrypt(Buffer.from('cipher'), 'sender').toString(), 'Dcipher');

// Commit with transition id 5 prepares a pending transition; execute switches ratchet.
const commitPayload = Buffer.concat([Buffer.from([0, 5]), Buffer.from('cmt')]);
assert.deepStrictEqual(session.processCommit(commitPayload), { transitionId: 5, success: true });
assert.ok(native.calls.some(c => c[0] === 'prepare' && c[1] === 5 && c[2] === 1));
assert.strictEqual(session.executeTransition(5), true);
assert.ok(native.calls.some(c => c[0] === 'execute' && c[1] === 5));
assert.strictEqual(session.lastTransitionId, 5);

// Ignored commit: davey returns false -> do not prepare/signal success.
native.commitResult = false;
const ignoredCommit = Buffer.concat([Buffer.from([0, 8]), Buffer.from('ignored')]);
assert.deepStrictEqual(session.processCommit(ignoredCommit), { transitionId: 8, success: false });
assert.strictEqual(session.pendingTransitions.has(8), false);
native.commitResult = true;

// Invalid commit triggers opcode 31 (invalidateTransition) and a fresh key package.
const invalidCommit = Buffer.concat([Buffer.from([0, 9]), Buffer.from('bad')]);
native.throwCommit = true;
assert.deepStrictEqual(session.processCommit(invalidCommit), { transitionId: 9, success: false });
assert.ok(events.some(e => e[0] === 'invalidate' && e[1] === 9));
assert.ok(events.filter(e => e[0] === 'keyPackage').length >= 2);
native.throwCommit = false;

// Downgrade prepare (opcode 21) enables passthrough and reports ready; execute moves to v0.
assert.strictEqual(session.prepareTransition({ transition_id: 6, protocol_version: 0 }), true);
assert.ok(native.calls.some(c => c[0] === 'passthrough' && c[1] === true && c[2] === 24));
assert.strictEqual(session.executeTransition(6), true);
assert.strictEqual(session.protocolVersion, 0);
assert.strictEqual(session.downgraded, true);
assert.strictEqual(session.encrypt(Buffer.from('plain')).toString(), 'plain');

// Encrypt failure falls back to plain media instead of throwing.
session.protocolVersion = 1;
native.ready = true;
native.throwEncrypt = true;
const plain = Buffer.from('fallback');
assert.strictEqual(session.encrypt(plain), plain);
native.throwEncrypt = false;

// Repeated decrypt failures recover via reinit without throwing.
const toleranceSession = new DAVESession(1, 'self', 'chan', { decryptionFailureTolerance: 1 });
const toleranceEvents = [];
toleranceSession.on('invalidateTransition', id => toleranceEvents.push(id));
toleranceSession.reinit();
const toleranceNative = toleranceSession.session;
toleranceSession.lastTransitionId = 0;
toleranceNative.ready = true;
toleranceNative.throwDecrypt = true;
assert.strictEqual(toleranceSession.decrypt(Buffer.from('bad'), 'sender'), null);
assert.deepStrictEqual(toleranceEvents, []);
assert.strictEqual(toleranceSession.decrypt(Buffer.from('bad'), 'sender'), null);
assert.deepStrictEqual(toleranceEvents, [0]);
assert.ok(toleranceNative.calls.some(c => c[0] === 'reinit'));

// Prepare epoch 1 reinitializes the group and emits a new key package.
const epochSession = new DAVESession(1, 'self', 'chan');
const epochEvents = [];
epochSession.on('keyPackage', () => epochEvents.push('kp'));
epochSession.reinit();
assert.strictEqual(epochSession.protocolVersion, 1);
epochSession.prepareEpoch({ epoch: 1, protocol_version: 1 });
assert.strictEqual(epochEvents.length, 2);

// ---- VoiceWebSocket binary framing + DAVE opcode dispatch ----
function makeConnection(dave = null) {
  const conn = new EventEmitter();
  Object.assign(conn, {
    client: { user: { id: 'self' } },
    channel: { id: 'chan', guild: { id: 'guild' } },
    authentication: { endpoint: 'endpoint', token: 'token', sessionId: 'session' },
    ssrcMap: new Map(),
    connectedClients: new Set(['self', 'other']),
    dave,
    setVideoStatus() {},
    receiver: null,
  });
  return conn;
}

function makeFakeDave() {
  return {
    calls: [],
    setExternalSender(p) {
      this.calls.push(['ext', p.toString()]);
    },
    processProposals(p, clients) {
      this.calls.push(['proposals', p.toString(), Array.from(clients)]);
      return Buffer.from('CW');
    },
    processCommit(p) {
      const transitionId = p.readUInt16BE(0);
      this.calls.push(['commit', transitionId]);
      return { transitionId, success: true };
    },
    processWelcome(p) {
      const transitionId = p.readUInt16BE(0);
      this.calls.push(['welcome', transitionId]);
      return { transitionId, success: true };
    },
    prepareTransition(d) {
      this.calls.push(['prepare', d]);
      return d.transition_id !== 0;
    },
    executeTransition(id) {
      this.calls.push(['execute', id]);
      return true;
    },
    prepareEpoch(d) {
      this.calls.push(['epoch', d]);
      return false;
    },
  };
}

function makeWs(connection) {
  const ws = new VoiceWebSocket(connection);
  ws.sent = [];
  ws.send = function send(data) {
    this.sent.push(data);
    return Promise.resolve(data);
  };
  return ws;
}

function binaryFrame(seq, op, payload) {
  const header = Buffer.alloc(3);
  header.writeUInt16BE(seq, 0);
  header.writeUInt8(op, 2);
  return Buffer.concat([header, payload]);
}

const dave = makeFakeDave();
const conn = makeConnection(dave);
const ws = makeWs(conn);

ws.onMessage({ data: binaryFrame(7, 25, Buffer.from('extdata')) });
assert.strictEqual(ws._sequenceNumber, 7);
assert.deepStrictEqual(dave.calls.at(-1), ['ext', 'extdata']);

ws.onMessage({ data: binaryFrame(8, 27, Buffer.concat([Buffer.from([0]), Buffer.from('p')])) });
assert.deepStrictEqual(dave.calls.at(-1), ['proposals', '\x00p', ['self', 'other']]);
assert.strictEqual(ws.sent.at(-1).toString(), Buffer.concat([Buffer.from([28]), Buffer.from('CW')]).toString());

// Commit transition 5 -> sends ready (opcode 23), welcome transition 11 -> ready.
ws.onMessage({ data: binaryFrame(9, 29, Buffer.concat([Buffer.from([0, 5]), Buffer.from('c')])) });
assert.strictEqual(JSON.parse(ws.sent.at(-1)).op, 23);
assert.deepStrictEqual(JSON.parse(ws.sent.at(-1)).d, { transition_id: 5 });

ws.onMessage({ data: binaryFrame(10, 30, Buffer.concat([Buffer.from([0, 11]), Buffer.from('w')])) });
assert.deepStrictEqual(JSON.parse(ws.sent.at(-1)).d, { transition_id: 11 });

// Commit/welcome transition 0 emits transitioned without sending ready.
const transitioned = [];
ws.on('transitioned', id => transitioned.push(id));
ws.onMessage({ data: binaryFrame(11, 30, Buffer.concat([Buffer.from([0, 0]), Buffer.from('w')])) });
assert.deepStrictEqual(transitioned, [0]);

// JSON DAVE opcodes.
ws.onPacket({ op: 21, d: { transition_id: 12, protocol_version: 0 } });
assert.deepStrictEqual(JSON.parse(ws.sent.at(-1)).d, { transition_id: 12 });
ws.onPacket({ op: 22, d: { transition_id: 5 } });
assert.deepStrictEqual(dave.calls.at(-1), ['execute', 5]);
assert.deepStrictEqual(transitioned, [0, 5]);
ws.onPacket({ op: 24, d: { epoch: 1, protocol_version: 1 } });
assert.deepStrictEqual(dave.calls.at(-1), ['epoch', { epoch: 1, protocol_version: 1 }]);

// Malformed/short binary frame does not crash.
ws.onMessage({ data: Buffer.from([1, 2]) });

// Fallback: no dave session -> binary frames ignored safely; external sender buffered until session setup.
const noDaveConn = makeConnection(null);
const noDaveWs = makeWs(noDaveConn);
noDaveWs.onMessage({ data: binaryFrame(1, 27, Buffer.from('x')) });
assert.strictEqual(noDaveWs.sent.length, 0);
noDaveWs.onMessage({ data: binaryFrame(2, 25, Buffer.from('early-ext')) });
assert.strictEqual(noDaveWs._pendingExternalSender.toString(), 'early-ext');
noDaveWs.onPacket({ op: 21, d: { transition_id: 1, protocol_version: 0 } });
assert.strictEqual(noDaveWs.sent.length, 0);

// Session setup sends key package (opcode 26) and applies buffered external sender.
noDaveWs.setupDaveSession(1);
assert.ok(noDaveConn.dave instanceof DAVESession);
assert.ok(noDaveConn.connectedClients.has('self'));
assert.strictEqual(noDaveWs.sent.at(-1).toString(), Buffer.concat([Buffer.from([26]), Buffer.from('kp')]).toString());
assert.ok(noDaveConn.dave.session.calls.some(c => c[0] === 'external' && c[1] === 'early-ext'));
assert.strictEqual(noDaveWs._pendingExternalSender, null);

// Close 4017 marks socket dead without reconnecting.
noDaveWs.onClose({ code: 4017, reason: 'E2EE required' });
assert.strictEqual(noDaveWs.dead, true);

// Transport-only start (dave_protocol_version 0) can upgrade later via opcode 24 epoch 1.
const upgradeConn = makeConnection(null);
const upgradeWs = makeWs(upgradeConn);
upgradeWs.setupDaveSession(0);
assert.ok(upgradeConn.dave instanceof DAVESession);
assert.strictEqual(upgradeConn.dave.session, undefined);
assert.strictEqual(upgradeWs.sent.length, 0);
upgradeWs.onMessage({ data: binaryFrame(1, 25, Buffer.from('late-ext')) });
assert.strictEqual(upgradeConn.dave.externalSender.toString(), 'late-ext');
assert.strictEqual(upgradeConn.dave.session, undefined);
upgradeWs.onPacket({ op: 24, d: { epoch: 1, protocol_version: 1 } });
assert.ok(upgradeConn.dave.session instanceof FakeNativeSession);
assert.ok(upgradeConn.dave.session.calls.some(c => c[0] === 'external' && c[1] === 'late-ext'));
assert.strictEqual(upgradeWs.sent.at(-1).toString(), Buffer.concat([Buffer.from([26]), Buffer.from('kp')]).toString());

// VoiceConnection readiness falls back when DAVE is unavailable and tracks session.ready.
const readiness = { authentication: {}, dave: null };
assert.strictEqual(VoiceConnection.prototype.isDaveReady.call(readiness), true);
readiness.authentication.dave_protocol_version = 1;
assert.strictEqual(VoiceConnection.prototype.isDaveReady.call(readiness), true);
readiness.dave = { session: { ready: false } };
assert.strictEqual(VoiceConnection.prototype.isDaveReady.call(readiness), false);
readiness.dave.session.ready = true;
assert.strictEqual(VoiceConnection.prototype.isDaveReady.call(readiness), true);

// Missing @snazzah/davey: everything falls back to plain media without throwing.
const fallbackOut = execFileSync(
  process.execPath,
  [
    '-e',
    `
const Module = require('module');
const assert = require('assert');
const origLoad = Module._load;
Module._load = function (request) {
  if (request === '@snazzah/davey') {
    const err = new Error('Cannot find module @snazzah/davey');
    err.code = 'MODULE_NOT_FOUND';
    throw err;
  }
  return origLoad.apply(this, arguments);
};
const { DAVESession, getMaxProtocolVersion } = require('./src/client/voice/networking/DAVESession');
const VoiceWebSocket = require('./src/client/voice/networking/VoiceWebSocket');
const EventEmitter = require('events');
assert.strictEqual(getMaxProtocolVersion(), 0);
const session = new DAVESession(1, 'u', 'c');
const packet = Buffer.from('x');
assert.strictEqual(session.encrypt(packet), packet);
assert.strictEqual(session.decrypt(packet, 'v'), packet);
assert.strictEqual(session.processProposals(Buffer.from([0]), new Set()), null);
assert.strictEqual(session.processCommit(Buffer.from([0, 0])).success, false);
assert.strictEqual(session.processWelcome(Buffer.from([0, 0])).success, false);
session.reinit();
const conn = new EventEmitter();
Object.assign(conn, {
  client: { user: { id: 'u' } },
  channel: { id: 'c' },
  authentication: {},
  ssrcMap: new Map(),
  connectedClients: new Set(),
  dave: null,
  setVideoStatus() {},
});
const ws = new VoiceWebSocket(conn);
ws.sent = [];
ws.send = function (data) { this.sent.push(data); return Promise.resolve(data); };
ws.setupDaveSession(1);
assert.strictEqual(conn.dave, null);
assert.strictEqual(ws.sent.length, 0);
console.log('fallback ok');
`,
  ],
  { cwd: path.join(__dirname, '..'), encoding: 'utf8' },
);
assert.match(fallbackOut, /fallback ok/);

console.log('ok');
