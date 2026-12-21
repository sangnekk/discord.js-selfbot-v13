'use strict';

const EventEmitter = require('events');

let Davey = null;
try {
  Davey = require('@snazzah/davey');
} catch {
  Davey = null;
}

const TRANSITION_EXPIRY = 10;
const TRANSITION_EXPIRY_PENDING_DOWNGRADE = 24;
const DEFAULT_DECRYPTION_FAILURE_TOLERANCE = 36;
const SILENCE_FRAME = Buffer.from([0xf8, 0xff, 0xfe]);

function getMaxProtocolVersion() {
  return Davey?.DAVE_PROTOCOL_VERSION ?? 0;
}

/**
 * Wrapper around @snazzah/davey's DAVESession with Discord voice gateway transition handling.
 * Every failure is contained: DAVE errors log via debug and fall back to plain media instead of
 * crashing the voice connection.
 */
class DAVESession extends EventEmitter {
  constructor(protocolVersion, userId, channelId, options = {}) {
    super();
    this.protocolVersion = protocolVersion;
    this.userId = userId;
    this.channelId = channelId;
    this.failureTolerance = options.decryptionFailureTolerance ?? DEFAULT_DECRYPTION_FAILURE_TOLERANCE;
    this.pendingTransitions = new Map();
    this.downgraded = false;
    this.consecutiveFailures = 0;
    this.reinitializing = false;
    this.lastTransitionId = undefined;
    this.externalSender = null;
    this.session = undefined;
  }

  get voicePrivacyCode() {
    if (this.protocolVersion === 0 || !this.session?.voicePrivacyCode) return null;
    return this.session.voicePrivacyCode;
  }

  reinit() {
    if (!Davey) {
      this.emit('debug', 'DAVE unavailable (@snazzah/davey not installed), using plain media');
      return;
    }
    try {
      if (this.protocolVersion > 0) {
        let created = false;
        if (this.session) {
          this.session.reinit(this.protocolVersion, this.userId, this.channelId);
          this.emit('debug', `Session reinitialized for protocol version ${this.protocolVersion}`);
        } else {
          this.session = new Davey.DAVESession(this.protocolVersion, this.userId, this.channelId);
          created = true;
          this.emit('debug', `Session initialized for protocol version ${this.protocolVersion}`);
        }
        if (created && this.externalSender) this._applyExternalSender();
        this.emit('keyPackage', this.session.getSerializedKeyPackage());
      } else if (this.session) {
        this.session.reset();
        this.session.setPassthroughMode(true, TRANSITION_EXPIRY);
        this.emit('debug', 'Session reset');
      }
    } catch (error) {
      this.emit('debug', `DAVE reinit failed: ${error}`);
    }
  }

  setExternalSender(externalSender) {
    this.externalSender = Buffer.from(externalSender);
    if (!this.session) return;
    this._applyExternalSender();
  }

  _applyExternalSender() {
    try {
      this.session.setExternalSender(this.externalSender);
      this.emit('debug', 'Set MLS external sender');
    } catch (error) {
      if (String(error).includes('AlreadyInGroup')) {
        this.emit('debug', 'MLS external sender already set, skipping');
      } else {
        this.emit('debug', `Failed to set MLS external sender: ${error}`);
      }
    }
  }

  _nativePrepareTransition(transitionId, protocolVersion) {
    try {
      this.session?.prepareTransition(transitionId, protocolVersion);
    } catch (error) {
      this.emit('debug', `DAVE prepare transition ${transitionId} failed: ${error}`);
    }
  }

  prepareTransition(data) {
    this.emit('debug', `Preparing for transition (${data.transition_id}, v${data.protocol_version})`);
    this.pendingTransitions.set(data.transition_id, data.protocol_version);
    this._nativePrepareTransition(data.transition_id, data.protocol_version);

    if (data.transition_id === 0) {
      this.executeTransition(data.transition_id);
      return false;
    }
    if (data.protocol_version === 0) {
      try {
        this.session?.setPassthroughMode(true, TRANSITION_EXPIRY_PENDING_DOWNGRADE);
      } catch (error) {
        this.emit('debug', `Failed to enable passthrough mode: ${error}`);
      }
    }
    return true;
  }

  executeTransition(transitionId) {
    this.emit('debug', `Executing transition (${transitionId})`);
    if (!this.pendingTransitions.has(transitionId)) {
      this.emit('debug', `Received execute transition, but we don't have a pending transition for ${transitionId}`);
      return false;
    }

    const oldVersion = this.protocolVersion;
    this.protocolVersion = this.pendingTransitions.get(transitionId);

    try {
      if (transitionId !== 0) this.session?.executeTransition(transitionId);
    } catch (error) {
      this.emit('debug', `DAVE execute transition ${transitionId} failed: ${error}`);
    }

    if (oldVersion !== this.protocolVersion && this.protocolVersion === 0) {
      this.downgraded = true;
      this.emit('debug', 'Session downgraded');
    } else if (transitionId > 0 && this.downgraded) {
      this.downgraded = false;
      try {
        this.session?.setPassthroughMode(true, TRANSITION_EXPIRY);
      } catch (error) {
        this.emit('debug', `Failed to enable passthrough mode: ${error}`);
      }
      this.emit('debug', 'Session upgraded');
    }

    this.reinitializing = false;
    this.lastTransitionId = transitionId;
    this.emit('debug', `Transition executed (v${oldVersion} -> v${this.protocolVersion}, id: ${transitionId})`);
    this.pendingTransitions.delete(transitionId);
    return true;
  }

  prepareEpoch(data) {
    this.emit('debug', `Preparing for epoch (${data.epoch})`);
    if (data.epoch === 1) {
      this.protocolVersion = data.protocol_version;
      this.reinit();
      return false;
    }
    if (typeof data.transition_id === 'number') {
      return this.prepareTransition({
        transition_id: data.transition_id,
        protocol_version: data.protocol_version ?? this.protocolVersion,
      });
    }
    this.emit('debug', `Protocol version change to ${data.protocol_version} on existing epoch has no transition id`);
    return false;
  }

  recoverFromInvalidTransition(transitionId) {
    if (this.reinitializing) return;
    this.emit('debug', `Invalidating transition ${transitionId}`);
    this.reinitializing = true;
    this.consecutiveFailures = 0;
    this.emit('invalidateTransition', transitionId);
    this.reinit();
  }

  processProposals(payload, connectedClients) {
    if (!this.session) {
      this.emit('debug', 'Ignoring MLS proposals: no DAVE session');
      return null;
    }
    try {
      const optype = payload.readUInt8(0);
      const { commit, welcome } = this.session.processProposals(
        optype,
        payload.subarray(1),
        connectedClients ? Array.from(connectedClients) : undefined,
      );
      this.emit('debug', 'MLS proposals processed');
      if (!commit) return null;
      return welcome ? Buffer.concat([commit, welcome]) : commit;
    } catch (error) {
      this.emit('debug', `MLS proposals errored: ${error}`);
      return null;
    }
  }

  processCommit(payload) {
    if (!this.session) {
      this.emit('debug', 'Ignoring MLS commit: no DAVE session');
      return { transitionId: payload.readUInt16BE(0), success: false };
    }
    const transitionId = payload.readUInt16BE(0);
    try {
      const shouldPrepare = this.session.processCommit(payload.subarray(2));
      if (!shouldPrepare) {
        this.emit('debug', `MLS commit ignored for transition ${transitionId}`);
        return { transitionId, success: false };
      }
      this._nativePrepareTransition(transitionId, this.protocolVersion);
      if (transitionId === 0) {
        this.reinitializing = false;
        this.lastTransitionId = transitionId;
      } else {
        this.pendingTransitions.set(transitionId, this.protocolVersion);
      }
      this.emit('debug', `MLS commit processed (transition id: ${transitionId})`);
      return { transitionId, success: true };
    } catch (error) {
      this.emit('debug', `MLS commit errored from transition ${transitionId}: ${error}`);
      this.recoverFromInvalidTransition(transitionId);
      return { transitionId, success: false };
    }
  }

  processWelcome(payload) {
    if (!this.session) {
      this.emit('debug', 'Ignoring MLS welcome: no DAVE session');
      return { transitionId: payload.readUInt16BE(0), success: false };
    }
    const transitionId = payload.readUInt16BE(0);
    try {
      this.session.processWelcome(payload.subarray(2));
      this._nativePrepareTransition(transitionId, this.protocolVersion);
      if (transitionId === 0) {
        this.reinitializing = false;
        this.lastTransitionId = transitionId;
      } else {
        this.pendingTransitions.set(transitionId, this.protocolVersion);
      }
      this.emit('debug', `MLS welcome processed (transition id: ${transitionId})`);
      return { transitionId, success: true };
    } catch (error) {
      this.emit('debug', `MLS welcome errored from transition ${transitionId}: ${error}`);
      this.recoverFromInvalidTransition(transitionId);
      return { transitionId, success: false };
    }
  }

  encrypt(packet) {
    if (this.protocolVersion === 0 || !this.session?.ready || packet.equals(SILENCE_FRAME)) return packet;
    try {
      return this.session.encryptOpus(packet);
    } catch (error) {
      this.emit('debug', `Failed to encrypt a packet, sending plain: ${error}`);
      return packet;
    }
  }

  decrypt(packet, userId) {
    if (!this.session) return packet;
    const canDecrypt =
      this.session.ready && (this.protocolVersion !== 0 || this.session.canPassthrough(userId));
    if (packet.equals(SILENCE_FRAME) || !canDecrypt) return packet;
    try {
      const buffer = this.session.decrypt(userId, Davey.MediaType.AUDIO, packet);
      this.consecutiveFailures = 0;
      return buffer;
    } catch (error) {
      if (!this.reinitializing && this.pendingTransitions.size === 0) {
        this.consecutiveFailures++;
        this.emit('debug', `Failed to decrypt a packet (${this.consecutiveFailures} consecutive fails)`);
        if (this.consecutiveFailures > this.failureTolerance) {
          this.recoverFromInvalidTransition(this.lastTransitionId ?? 0);
        }
      } else if (this.reinitializing) {
        this.emit('debug', 'Failed to decrypt a packet (reinitializing session)');
      } else {
        this.emit('debug', `Failed to decrypt a packet (${this.pendingTransitions.size} pending transition[s])`);
      }
      return null;
    }
  }

  destroy() {
    try {
      this.session?.reset();
    } catch {
      // ignore
    }
  }
}

module.exports = { DAVESession, getMaxProtocolVersion };
