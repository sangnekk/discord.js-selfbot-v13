'use strict';

const { Collection } = require('@discordjs/collection');
const BaseManager = require('./BaseManager');
const Quest = require('../structures/Quest');

/**
 * Manages API methods for quests.
 * @extends {BaseManager}
 */
class QuestManager extends BaseManager {
  constructor(client) {
    super(client);
    /**
     * The cache of quests
     * @type {Collection<Snowflake, Quest>}
     */
    this.cache = new Collection();
  }

  _add(data) {
    if (!data?.id) return null;
    const existing = this.cache.get(data.id);
    if (existing) return existing._patch(data);
    const quest = new Quest(this.client, data);
    this.cache.set(quest.id, quest);
    return quest;
  }

  /**
   * Fetches the current user's quests.
   * @returns {Promise<{quests: Collection<Snowflake, Quest>, excludedQuests: Object[], questEnrollmentBlockedUntil: ?string}>}
   */
  async list() {
    const data = await this.client.api.quests['@me'].get();
    const quests = new Collection((data.quests ?? []).map(q => [q.id, this._add(q)]));
    return {
      quests,
      excludedQuests: data.excluded_quests ?? [],
      questEnrollmentBlockedUntil: data.quest_enrollment_blocked_until ?? null,
    };
  }

  /**
   * Fetches a quest config.
   * @param {Snowflake} id The quest ID
   * @returns {Promise<Quest>}
   */
  async fetch(id) {
    const data = await this.client.api.quests[id].get();
    return this._add(data);
  }

  /**
   * Fetches the current user's claimed quests.
   * @returns {Promise<Object[]>}
   */
  async fetchClaimed() {
    const data = await this.client.api.quests['@me'].claimed.get();
    return data.quests ?? data;
  }

  /**
   * Fetches a preview quest.
   * @param {Snowflake} id The quest ID
   * @returns {Promise<Quest>}
   */
  async fetchPreview(id) {
    const data = await this.client.api.quests[id].preview.get();
    return new Quest(this.client, data);
  }

  /**
   * Fetches quest ad decisions for creative previews.
   * @param {Snowflake[]} adCreativeIds Ad creative IDs
   * @returns {Promise<Object>}
   */
  previewCreatives(adCreativeIds) {
    return this.client.api.quests.preview.get({ query: { ad_creative_ids: adCreativeIds } });
  }

  /**
   * Enrolls in a quest.
   * @param {Snowflake} id The quest ID
   * @param {Object} [options={}] Enroll options
   * @returns {Promise<Object>}
   */
  enroll(id, options = {}) {
    return this.client.api.quests[id].enroll.post({ data: options });
  }

  /**
   * Sends a quest heartbeat.
   * @param {Snowflake} id The quest ID
   * @param {Object} [options={}] Heartbeat options
   * @returns {Promise<Object>}
   */
  heartbeat(id, options = {}) {
    return this.client.api.quests[id].heartbeat.post({ data: options });
  }

  /**
   * Sends quest video progress.
   * @param {Snowflake} id The quest ID
   * @param {number|Object} timestamp Seconds into the video, or `{ timestamp }`
   * @returns {Promise<Object>}
   */
  videoProgress(id, timestamp) {
    const data = typeof timestamp === 'number' ? { timestamp } : timestamp;
    return this.client.api.quests[id]['video-progress'].post({ data });
  }

  /**
   * Claims a quest reward.
   * @param {Snowflake} id The quest ID
   * @param {Object} [options={}] Claim options
   * @returns {Promise<Object>}
   */
  claimReward(id, options = {}) {
    return this.client.api.quests[id]['claim-reward'].post({ data: options });
  }

  /**
   * Fetches a quest reward code.
   * @param {Snowflake} id The quest ID
   * @returns {Promise<Object>}
   */
  fetchRewardCode(id) {
    return this.client.api.quests[id]['reward-code'].get();
  }

  /**
   * Starts a console quest.
   * @param {Snowflake} id The quest ID
   * @param {Object} [options={}] Options
   * @param {boolean} [options.preview] Whether the quest is in preview mode
   * @returns {Promise<Object>}
   */
  startConsole(id, { preview } = {}) {
    return this.client.api.quests[id].console.start.post({ query: { preview } });
  }

  /**
   * Stops a console quest.
   * @param {Snowflake} id The quest ID
   * @returns {Promise<Object>}
   */
  stopConsole(id) {
    return this.client.api.quests[id].console.stop.post();
  }

  /**
   * Forcefully completes a preview quest.
   * @param {Snowflake} id The quest ID
   * @returns {Promise<Object>}
   */
  completePreview(id) {
    return this.client.api.quests[id].preview.complete.post();
  }

  /**
   * Resets a preview quest's status.
   * @param {Snowflake} id The quest ID
   * @returns {Promise<Object>}
   */
  resetPreview(id) {
    return this.client.api.quests[id].preview.status.delete();
  }
}

module.exports = QuestManager;
