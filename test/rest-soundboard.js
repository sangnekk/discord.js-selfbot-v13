'use strict';
// Self-check: soundboard and voice extra endpoint wiring.
const assert = require('assert');
require('../src/index');
const { createMockClient, lastCall } = require('./helpers/rest-mock');
const SoundboardManager = require('../src/managers/SoundboardManager');
const BaseGuildVoiceChannel = require('../src/structures/BaseGuildVoiceChannel');

(async () => {
  const { client, calls } = createMockClient({
    'GET /soundboard-default-sounds': [{ sound_id: 'd1', name: 'quack' }],
    'GET /guilds/g1/soundboard-sounds': { items: [{ sound_id: 's1', name: 'bruh' }] },
    'GET /guilds/g1/soundboard-sounds/s1': { sound_id: 's1', name: 'bruh' },
    'POST /guilds/g1/soundboard-sounds': { sound_id: 's2', name: 'new' },
    'PATCH /guilds/g1/soundboard-sounds/s1': { sound_id: 's1', name: 'renamed' },
    'DELETE /guilds/g1/soundboard-sounds/s1': null,
    'GET /soundboard-sounds/s1/guild/g1': { id: 'g1' },
    'POST /channels/c1/send-soundboard-sound': null,
    'POST /channels/c1/voice-channel-effects': null,
    'POST /channels/c1/custom-call-sounds': null,
    'PUT /channels/c1/voice-status': null,
  });

  client.soundboard = new SoundboardManager(client);
  const manager = client.soundboard;
  const guild = { id: 'g1' };

  assert.strictEqual((await manager.fetchDefaults())[0].sound_id, 'd1');
  const sounds = await manager.fetchGuildSounds(guild);
  assert.strictEqual(sounds.get('s1').name, 'bruh');
  assert.strictEqual(manager.cache.get('s1').name, 'bruh');

  await manager.fetchGuildSound(guild, 's1');
  assert.strictEqual(lastCall(calls).path, 'guilds/g1/soundboard-sounds/s1');

  await manager.createGuildSound(guild, { name: 'new', sound: 'data:audio/mp3;base64,AA==' }, 'reason');
  assert.deepStrictEqual(lastCall(calls).options.data, { name: 'new', sound: 'data:audio/mp3;base64,AA==' });
  assert.strictEqual(lastCall(calls).options.reason, 'reason');

  await manager.editGuildSound(guild, { sound_id: 's1' }, { name: 'renamed' }, 'why');
  assert.deepStrictEqual(lastCall(calls).options, { data: { name: 'renamed' }, reason: 'why' });
  assert.strictEqual(lastCall(calls).path, 'guilds/g1/soundboard-sounds/s1');

  await manager.deleteGuildSound(guild, 's1', 'gone');
  assert.strictEqual(lastCall(calls).method, 'DELETE');
  assert.strictEqual(lastCall(calls).options.reason, 'gone');
  assert.strictEqual(manager.cache.has('s1'), false);

  await manager.fetchSoundGuild('s1', guild);
  assert.strictEqual(lastCall(calls).path, 'soundboard-sounds/s1/guild/g1');

  await manager.send('c1', { soundId: 's1', sourceGuildId: guild });
  assert.deepStrictEqual(lastCall(calls).options.data, { sound_id: 's1', source_guild_id: 'g1' });

  // Guild delegates.
  client.guilds = { resolveId: g => g.id };
  const guildObj = Object.assign(Object.create(require('../src/structures/Guild').Guild.prototype), { client, id: 'g1' });
  await guildObj.fetchSoundboardSounds();
  assert.strictEqual(lastCall(calls).path, 'guilds/g1/soundboard-sounds');
  await guildObj.createSoundboardSound({ name: 'x' });
  assert.strictEqual(lastCall(calls).method, 'POST');

  // Voice channel extras.
  const channel = Object.assign(Object.create(BaseGuildVoiceChannel.prototype), { client, id: 'c1' });
  await channel.sendSoundboardSound({ sound_id: 's1' }, { id: 'g1' });
  assert.deepStrictEqual(lastCall(calls).options.data, { sound_id: 's1', source_guild_id: 'g1' });

  await channel.sendVoiceChannelEffect({ emoji_name: '🔥', animation_type: 0 });
  assert.strictEqual(lastCall(calls).path, 'channels/c1/voice-channel-effects');
  assert.deepStrictEqual(lastCall(calls).options.data, { emoji_name: '🔥', animation_type: 0 });

  await channel.sendCustomCallSound({ animation_type: 1, animation_id: 0 });
  assert.strictEqual(lastCall(calls).path, 'channels/c1/custom-call-sounds');

  const returned = await channel.setVoiceStatus('chilling', 'reason');
  assert.strictEqual(returned, channel);
  assert.strictEqual(channel.status, 'chilling');
  assert.deepStrictEqual(lastCall(calls).options, { data: { status: 'chilling' }, reason: 'reason' });
  await channel.setVoiceStatus(null);
  assert.strictEqual(channel.status, null);
  assert.deepStrictEqual(lastCall(calls).options.data, { status: null });

  console.log('ok');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
