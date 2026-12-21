'use strict';

const Base = require('./Base');

/**
 * Represents a Discord quest.
 * @extends {Base}
 */
class Quest extends Base {
  constructor(client, data) {
    super(client);
    this._patch(data);
  }

  _patch(data) {
    /**
     * The ID of the quest
     * @type {Snowflake}
     */
    this.id = data.id;

    if ('config' in data) {
      /**
       * The configuration and metadata for the quest
       * @type {?Object}
       */
      this.config = data.config;
    } else {
      this.config ??= null;
    }

    if ('user_status' in data) {
      /**
       * The user's quest progress, if accepted
       * @type {?Object}
       */
      this.userStatus = data.user_status;
    } else {
      this.userStatus ??= null;
    }

    if ('preview' in data) {
      /**
       * Whether the quest is unreleased and in preview
       * @type {boolean}
       */
      this.preview = Boolean(data.preview);
    } else {
      this.preview ??= false;
    }

    if ('traffic_metadata_sealed' in data) {
      /**
       * Sealed traffic metadata for the delivered quest
       * @type {?string}
       */
      this.trafficMetadataSealed = data.traffic_metadata_sealed;
    }
    return this;
  }

  /**
   * The name of the quest, if available
   * @type {?string}
   * @readonly
   */
  get name() {
    return this.config?.messages?.quest_name ?? null;
  }

  /**
   * Accepts this quest.
   * @param {Object} [options={}] Enroll options
   * @returns {Promise<Object>}
   */
  enroll(options = {}) {
    return this.client.quests.enroll(this.id, options);
  }

  /**
   * Sends a heartbeat for this quest.
   * @param {Object} [options={}] Heartbeat options
   * @returns {Promise<Object>}
   */
  heartbeat(options = {}) {
    return this.client.quests.heartbeat(this.id, options);
  }

  /**
   * Sends video progress for this quest.
   * @param {number} timestamp Seconds into the video
   * @returns {Promise<Object>}
   */
  videoProgress(timestamp) {
    return this.client.quests.videoProgress(this.id, timestamp);
  }

  /**
   * Claims the reward for this quest.
   * @param {Object} [options={}] Claim options
   * @returns {Promise<Object>}
   */
  claimReward(options = {}) {
    return this.client.quests.claimReward(this.id, options);
  }

  /**
   * Fetches the reward code for this quest.
   * @returns {Promise<Object>}
   */
  fetchRewardCode() {
    return this.client.quests.fetchRewardCode(this.id);
  }
}

module.exports = Quest;
