'use strict';

const { Collection } = require('@discordjs/collection');
const BaseManager = require('./BaseManager');

const idOf = entity => (typeof entity === 'object' && entity !== null ? (entity.id ?? entity.sound_id) : entity);

/**
 * Manages API methods for soundboard sounds.
 * @extends {BaseManager}
 */
class SoundboardManager extends BaseManager {
  constructor(client) {
    super(client);
    /**
     * The cache of guild soundboard sounds
     * @type {Collection<Snowflake, Object>}
     */
    this.cache = new Collection();
  }

  /**
   * Fetches default soundboard sounds.
   * @returns {Promise<Object[]>}
   */
  fetchDefaults() {
    return this.client.api['soundboard-default-sounds'].get();
  }

  /**
   * Fetches all soundboard sounds in a guild.
   * @param {GuildResolvable} guild The guild
   * @returns {Promise<Collection<Snowflake, Object>>}
   */
  async fetchGuildSounds(guild) {
    const data = await this.client.api.guilds[idOf(guild)]['soundboard-sounds'].get();
    const sounds = new Collection();
    for (const sound of data.items ?? data) {
      sounds.set(sound.sound_id, sound);
      this.cache.set(sound.sound_id, sound);
    }
    return sounds;
  }

  /**
   * Fetches a guild soundboard sound.
   * @param {GuildResolvable} guild The guild
   * @param {Snowflake|Object} sound The sound
   * @returns {Promise<Object>}
   */
  async fetchGuildSound(guild, sound) {
    const id = idOf(sound);
    const data = await this.client.api.guilds[idOf(guild)]['soundboard-sounds'][id].get();
    this.cache.set(id, data);
    return data;
  }

  /**
   * Creates a guild soundboard sound.
   * @param {GuildResolvable} guild The guild
   * @param {Object} data The sound data
   * @param {string} [reason] Audit log reason
   * @returns {Promise<Object>}
   */
  createGuildSound(guild, data, reason) {
    return this.client.api.guilds[idOf(guild)]['soundboard-sounds'].post({ data, reason });
  }

  /**
   * Modifies a guild soundboard sound.
   * @param {GuildResolvable} guild The guild
   * @param {Snowflake|Object} sound The sound
   * @param {Object} data The new sound data
   * @param {string} [reason] Audit log reason
   * @returns {Promise<Object>}
   */
  async editGuildSound(guild, sound, data, reason) {
    const id = idOf(sound);
    const soundData = await this.client.api.guilds[idOf(guild)]['soundboard-sounds'][id].patch({ data, reason });
    this.cache.set(id, soundData);
    return soundData;
  }

  /**
   * Deletes a guild soundboard sound.
   * @param {GuildResolvable} guild The guild
   * @param {Snowflake|Object} sound The sound
   * @param {string} [reason] Audit log reason
   * @returns {Promise<void>}
   */
  async deleteGuildSound(guild, sound, reason) {
    const id = idOf(sound);
    await this.client.api.guilds[idOf(guild)]['soundboard-sounds'][id].delete({ reason });
    this.cache.delete(id);
  }

  /**
   * Fetches the discoverable guild that owns a soundboard sound.
   * @param {Snowflake|Object} sound The sound
   * @param {GuildResolvable} guild The source guild
   * @returns {Promise<Object>}
   */
  fetchSoundGuild(sound, guild) {
    return this.client.api['soundboard-sounds'][idOf(sound)].guild[idOf(guild)].get();
  }

  /**
   * Sends a soundboard sound to a voice channel.
   * @param {ChannelResolvable} channel The voice channel
   * @param {Object} data Sound data (`sound_id`, optional `source_guild_id`)
   * @returns {Promise<void>}
   */
  send(channel, data) {
    const body = { ...data };
    if (body.soundId !== undefined) {
      body.sound_id = body.soundId;
      delete body.soundId;
    }
    if (body.sourceGuildId !== undefined) {
      body.source_guild_id = idOf(body.sourceGuildId);
      delete body.sourceGuildId;
    }
    return this.client.api.channels[idOf(channel)]['send-soundboard-sound'].post({ data: body });
  }
}

module.exports = SoundboardManager;
