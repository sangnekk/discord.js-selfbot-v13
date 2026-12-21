'use strict';
// Self-check: profile, widgets and collectibles endpoint wiring.
const assert = require('assert');
require('../src/index');
const { createMockClient, lastCall } = require('./helpers/rest-mock');
const CollectiblesManager = require('../src/managers/CollectiblesManager');
const User = require('../src/structures/User');
const ClientUser = require('../src/structures/ClientUser');

(async () => {
  const { client, calls } = createMockClient({
    'GET /users/u1/profile': { user: { id: 'u1' } },
    'PATCH /users/@me/profile': { bio: 'hi' },
    'GET /users/@me/widgets': { widgets: [] },
    'PUT /users/@me/widgets': [{ id: 'w1' }],
    'GET /users/@me/widgets/suggested-games': { suggested_games: ['a1'], suggested_wishlist_games: [] },
    'GET /collectibles-categories': { categories: [] },
    'GET /collectibles-categories/v2': { categories: [] },
    'GET /collectibles-shop': { categories: [] },
    'GET /shop/search': { skus: [] },
    'GET /collectibles-products/sku1': { sku_id: 'sku1' },
    'GET /users/@me/collectibles-purchases': [{ sku_id: 'sku1' }],
    'GET /users/@me/valid-collectibles-gift-recipient': { valid: true },
    'GET /users/@me/valid-collectibles-gift-recipients-batch': { sku1: { valid: true } },
    'GET /users/@me/collectibles-marketing': { marketings: {} },
    'GET /collectibles-shop-tab-layouts/orbs': { layout_id: 'l1' },
  });

  // Existing User#getProfile now also accepts an options object.
  const user = Object.assign(Object.create(User.prototype), { client, id: 'u1' });
  await user.getProfile('g1');
  assert.deepStrictEqual(lastCall(calls).options.query, {
    with_mutual_guilds: true,
    with_mutual_friends: true,
    with_mutual_friends_count: true,
    guild_id: 'g1',
  });
  await user.getProfile({ guild_id: 'g2', with_mutual_friends: false });
  assert.deepStrictEqual(lastCall(calls).options.query, {
    with_mutual_guilds: true,
    with_mutual_friends: false,
    with_mutual_friends_count: true,
    guild_id: 'g2',
  });

  const me = Object.assign(Object.create(ClientUser.prototype), { client });
  await me.editProfile({ bio: 'hi', pronouns: 'they/them' });
  assert.strictEqual(lastCall(calls).method, 'PATCH');
  assert.strictEqual(lastCall(calls).path, 'users/@me/profile');
  assert.deepStrictEqual(lastCall(calls).options.data, { bio: 'hi', pronouns: 'they/them' });

  await me.fetchWidgets();
  assert.strictEqual(lastCall(calls).path, 'users/@me/widgets');
  await me.editWidgets([{ id: 'w1', type: 1 }]);
  assert.strictEqual(lastCall(calls).method, 'PUT');
  assert.deepStrictEqual(lastCall(calls).options.data, { widgets: [{ id: 'w1', type: 1 }] });
  const suggested = await me.fetchSuggestedWidgetGames();
  assert.deepStrictEqual(suggested.suggested_games, ['a1']);
  assert.strictEqual(lastCall(calls).path, 'users/@me/widgets/suggested-games');

  const collectibles = new CollectiblesManager(client);
  await collectibles.fetchCategories({ country_code: 'US' });
  assert.deepStrictEqual(lastCall(calls).options.query, { country_code: 'US' });
  await collectibles.fetchCategoriesV2({ tab: 'home' });
  assert.strictEqual(lastCall(calls).path, 'collectibles-categories/v2');
  await collectibles.fetchShop({ tab: 'home' });
  assert.strictEqual(lastCall(calls).path, 'collectibles-shop');
  await collectibles.search({ search: 'anime', limit: 5 });
  assert.deepStrictEqual(lastCall(calls).options.query, { search: 'anime', limit: 5 });
  await collectibles.fetchProduct({ sku_id: 'sku1' }, { country_code: 'US' });
  assert.strictEqual(lastCall(calls).path, 'collectibles-products/sku1');
  await collectibles.fetchPurchases({ variants_return_style: 1 });
  assert.deepStrictEqual(lastCall(calls).options.query, { variants_return_style: 1 });
  const valid = await collectibles.fetchValidGiftRecipient('u2', { id: 'sku1' });
  assert.strictEqual(valid.valid, true);
  assert.deepStrictEqual(lastCall(calls).options.query, { recipient_id: 'u2', sku_id: 'sku1' });
  await collectibles.fetchValidGiftRecipientsBatch({ id: 'u2' }, ['sku1', { sku_id: 'sku2' }]);
  assert.deepStrictEqual(lastCall(calls).options.query, {
    recipient_id: 'u2',
    sku_ids: ['sku1', 'sku2'],
  });
  await collectibles.fetchMarketing({ platform: 0 });
  assert.strictEqual(lastCall(calls).path, 'users/@me/collectibles-marketing');
  const layout = await collectibles.fetchTabLayout('orbs');
  assert.strictEqual(layout.layout_id, 'l1');
  assert.strictEqual(lastCall(calls).path, 'collectibles-shop-tab-layouts/orbs');

  console.log('ok');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
