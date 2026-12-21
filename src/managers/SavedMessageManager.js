'use strict';

const BaseManager = require('./BaseManager');

const idOf = entity => (typeof entity === 'object' && entity !== null ? entity.id : entity);

/**
 * Manages saved messages (bookmarks and reminders).
 * @extends {BaseManager}
 */
class SavedMessageManager extends BaseManager {
  /**
   * Fetches the current user's saved messages.
   * @returns {Promise<Object[]>}
   */
  async fetch() {
    const data = await this.client.api.users['@me']['saved-messages'].get();
    return data.results ?? data;
  }

  /**
   * Saves a message for the current user.
   * @param {ChannelResolvable} channel The channel the message is in
   * @param {Snowflake|Object} message The message or its ID
   * @param {Object} [data={}] Save options (`due_at`)
   * @returns {Promise<Object>}
   */
  save(channel, message, data = {}) {
    return this.client.api.users['@me']['saved-messages'][idOf(channel)][idOf(message)].put({ data });
  }

  /**
   * Unsaves a message for the current user.
   * @param {ChannelResolvable} channel The channel the message is in
   * @param {Snowflake|Object} message The message or its ID
   * @returns {Promise<void>}
   */
  unsave(channel, message) {
    return this.client.api.users['@me']['saved-messages'][idOf(channel)][idOf(message)].delete();
  }
}

module.exports = SavedMessageManager;
