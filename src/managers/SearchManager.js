'use strict';

const BaseManager = require('./BaseManager');

const idOf = entity => (typeof entity === 'object' && entity !== null ? entity.id : entity);

/**
 * Manages API methods for message search.
 * @extends {BaseManager}
 */
class SearchManager extends BaseManager {
  /**
   * Searches messages in a guild.
   * @param {GuildResolvable} guild The guild
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  guild(guild, options = {}) {
    return this.client.api.guilds[idOf(guild)].messages.search.get({ query: options });
  }

  /**
   * Searches messages in a channel.
   * @param {ChannelResolvable} channel The channel
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  channel(channel, options = {}) {
    return this.client.api.channels[idOf(channel)].messages.search.get({ query: options });
  }

  /**
   * Searches guild messages by tab.
   * @param {GuildResolvable} guild The guild
   * @param {Object} data Search tab payload
   * @returns {Promise<Object>}
   */
  guildTabs(guild, data) {
    return this.client.api.guilds[idOf(guild)].messages.search.tabs.post({ data });
  }

  /**
   * Searches channel messages by tab.
   * @param {ChannelResolvable} channel The channel
   * @param {Object} data Search tab payload
   * @returns {Promise<Object>}
   */
  channelTabs(channel, data) {
    return this.client.api.channels[idOf(channel)].messages.search.tabs.post({ data });
  }

  /**
   * Searches the current user's private channel messages by tab.
   * @param {Object} data Search tab payload
   * @returns {Promise<Object>}
   */
  userTabs(data) {
    return this.client.api.users['@me'].messages.search.tabs.post({ data });
  }

  /**
   * Preloads the last message of private channels.
   * @param {ChannelResolvable[]} channelIds The channels
   * @returns {Promise<Object[]>}
   */
  preload(channelIds) {
    return this.client.api.channels['preload-messages'].post({
      data: { channel_ids: channelIds.map(idOf) },
    });
  }
}

module.exports = SearchManager;
