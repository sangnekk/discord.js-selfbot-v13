'use strict';
// Self-check: quest endpoint wiring.
const assert = require('assert');
require('../src/index');
const { createMockClient, lastCall } = require('./helpers/rest-mock');
const QuestManager = require('../src/managers/QuestManager');
const Quest = require('../src/structures/Quest');

(async () => {
  const { client, calls } = createMockClient({
    'GET /quests/@me': {
      quests: [{ id: 'q1', config: { messages: { quest_name: 'Quest One' } }, preview: false }],
      excluded_quests: [{ id: 'q2' }],
      quest_enrollment_blocked_until: '2026-01-01T00:00:00.000Z',
    },
    'GET /quests/q1': { id: 'q1', config: { messages: { quest_name: 'Quest One' } } },
    'GET /quests/@me/claimed': { quests: [{ id: 'q1', claimed_at: '2026-01-01T00:00:00.000Z' }] },
    'GET /quests/q1/preview': { id: 'q1', preview: true },
    'GET /quests/preview': { request_id: 'r1', decisions: [] },
    'POST /quests/q1/enroll': { enrolled: true },
    'POST /quests/q1/heartbeat': { value: 30 },
    'POST /quests/q1/video-progress': { value: 15 },
    'POST /quests/q1/claim-reward': { claimed_at: '2026-01-01T00:00:00.000Z' },
    'GET /quests/q1/reward-code': { code: 'CODE' },
    'POST /quests/q1/console/start': { started: true },
    'POST /quests/q1/console/stop': null,
    'POST /quests/q1/preview/complete': { completed_at: '2026-01-01T00:00:00.000Z' },
    'DELETE /quests/q1/preview/status': { completed_at: null },
  });

  client.quests = new QuestManager(client);
  const manager = client.quests;

  const list = await manager.list();
  assert.strictEqual(list.quests.get('q1').name, 'Quest One');
  assert.deepStrictEqual(list.excludedQuests, [{ id: 'q2' }]);
  assert.strictEqual(list.questEnrollmentBlockedUntil, '2026-01-01T00:00:00.000Z');
  assert.strictEqual(lastCall(calls).path, 'quests/@me');

  const quest = await manager.fetch('q1');
  assert.ok(quest instanceof Quest);
  assert.strictEqual(quest.id, 'q1');
  assert.strictEqual(manager.cache.get('q1'), quest);

  const claimed = await manager.fetchClaimed();
  assert.strictEqual(claimed[0].id, 'q1');

  const preview = await manager.fetchPreview('q1');
  assert.ok(preview instanceof Quest);
  assert.strictEqual(preview.preview, true);

  await manager.previewCreatives(['ad1', 'ad2']);
  assert.deepStrictEqual(lastCall(calls).options.query, { ad_creative_ids: ['ad1', 'ad2'] });

  await manager.enroll('q1', { location: 1 });
  assert.deepStrictEqual(lastCall(calls).options.data, { location: 1 });

  await manager.heartbeat('q1', { terminal: true });
  assert.deepStrictEqual(lastCall(calls).options.data, { terminal: true });

  await manager.videoProgress('q1', 42);
  assert.deepStrictEqual(lastCall(calls).options.data, { timestamp: 42 });

  await manager.claimReward('q1', { location: 1, platform: 0 });
  assert.deepStrictEqual(lastCall(calls).options.data, { location: 1, platform: 0 });

  const code = await manager.fetchRewardCode('q1');
  assert.strictEqual(code.code, 'CODE');

  await manager.startConsole('q1', { preview: true });
  assert.deepStrictEqual(lastCall(calls).options.query, { preview: true });
  assert.strictEqual(lastCall(calls).path, 'quests/q1/console/start');

  await manager.stopConsole('q1');
  assert.strictEqual(lastCall(calls).method, 'POST');
  assert.strictEqual(lastCall(calls).path, 'quests/q1/console/stop');

  await manager.completePreview('q1');
  assert.strictEqual(lastCall(calls).path, 'quests/q1/preview/complete');

  await manager.resetPreview('q1');
  assert.strictEqual(lastCall(calls).method, 'DELETE');
  assert.strictEqual(lastCall(calls).path, 'quests/q1/preview/status');

  // Structure delegates to the manager.
  await quest.enroll({ location: 2 });
  assert.strictEqual(lastCall(calls).path, 'quests/q1/enroll');
  await quest.heartbeat({ application_id: 'a1' });
  assert.strictEqual(lastCall(calls).path, 'quests/q1/heartbeat');
  await quest.videoProgress({ timestamp: 10 });
  assert.deepStrictEqual(lastCall(calls).options.data, { timestamp: 10 });
  await quest.claimReward({ location: 1, platform: 0 });
  assert.strictEqual(lastCall(calls).path, 'quests/q1/claim-reward');
  await quest.fetchRewardCode();
  assert.strictEqual(lastCall(calls).path, 'quests/q1/reward-code');

  console.log('ok');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
