'use strict';
// Self-check: component serialization, Components V2 parsing/interaction lookup,
// newer modal component shapes, select menu payloads/selection, and exports.
const assert = require('assert');
const Discord = require('../src/index');
const { Client } = Discord;
const BaseMessageComponent = require('../src/structures/BaseMessageComponent');
const { Message } = require('../src/structures/Message');
const MessageSelectMenu = require('../src/structures/MessageSelectMenu');
const MessageComponentInteraction = require('../src/structures/MessageComponentInteraction');
const ModalSubmitInteraction = require('../src/structures/ModalSubmitInteraction');
const Interaction = require('../src/structures/Interaction');
const Util = require('../src/util/Util');
const { MessageComponentTypes } = require('../src/util/Constants');

// Public classes declared in typings must be exported at runtime.
for (const name of [
  'BaseMessageComponent',
  'MessageSelectMenu',
  'ContainerComponent',
  'FileComponent',
  'MediaGalleryComponent',
  'MediaGalleryItem',
  'SectionComponent',
  'SeparatorComponent',
  'TextDisplayComponent',
  'ThumbnailComponent',
  'UnfurledMediaItem',
  'MessageComponentInteraction',
  'ButtonInteraction',
  'SelectMenuInteraction',
  'ModalSubmitInteraction',
  'ModalSubmitFieldsResolver',
]) {
  assert.strictEqual(typeof Discord[name], 'function', `${name} must be exported`);
}

// Select menu payloads only include type-specific fields.
const stringSelect = new MessageSelectMenu({
  custom_id: 'str-select-1',
  options: [{ label: 'A', value: 'a' }],
  minValues: 1,
  maxValues: 1,
}).toJSON();
assert.strictEqual(stringSelect.type, MessageComponentTypes.STRING_SELECT);
assert.strictEqual(stringSelect.options.length, 1);
assert.ok(!('channel_types' in stringSelect));

const userSelect = new MessageSelectMenu({ type: 'USER_SELECT', custom_id: 'u' }).toJSON();
assert.strictEqual(userSelect.type, MessageComponentTypes.USER_SELECT);
assert.ok(!('options' in userSelect));
assert.ok(!('channel_types' in userSelect));
assert.strictEqual(userSelect.max_values, undefined);

const channelSelect = new MessageSelectMenu({
  type: 'CHANNEL_SELECT',
  custom_id: 'c',
  channel_types: ['GUILD_TEXT', 2],
}).toJSON();
assert.deepStrictEqual(channelSelect.channel_types, [0, 2]);
assert.ok(!('options' in channelSelect));

// Components V2 serialization uses the actual property names.
const container = new Discord.ContainerComponent({
  accent_color: 0x112233,
  spoiler: true,
  components: [
    { type: 10, content: 'hi' },
    { type: 13, file: { url: 'attachment://a.txt' }, spoiler: true },
    { type: 9, components: [{ type: 10, content: 'box' }], accessory: { type: 11, media: { url: 'https://x/y.png' } } },
    { type: 1, components: [{ type: 3, custom_id: 'v2-select-1', options: [{ label: 'A', value: 'a' }] }] },
  ],
});
const containerJson = container.toJSON();
assert.strictEqual(containerJson.accent_color, 0x112233);
assert.deepStrictEqual(containerJson.components[1].file, { url: 'attachment://a.txt' });
assert.strictEqual(containerJson.components[2].accessory.type, 11);
assert.strictEqual(containerJson.components[3].components[0].type, 3);

// Missing accessory must not crash serialization.
assert.strictEqual(new Discord.SectionComponent({ components: [{ type: 10, content: 'x' }] }).toJSON().accessory, null);

// Message construction with Components V2 and a newer (Label) component type.
const client = new Client({});
const message = new Message(client, {
  id: '100000000000000001',
  channel_id: '100000000000000002',
  author: { id: '100000000000000003', username: 'u', discriminator: '0', avatar: null, bot: false },
  content: '',
  timestamp: new Date().toISOString(),
  edited_timestamp: null,
  tts: false,
  mention_everyone: false,
  mentions: [],
  mention_roles: [],
  attachments: [],
  embeds: [],
  pinned: false,
  type: 0,
  flags: 1 << 15,
  components: [
    container.toJSON(),
    { type: 18, label: 'Name', component: { type: 4, custom_id: 'txt' } },
  ],
});
assert.strictEqual(message.components[0].type, 'CONTAINER');
assert.strictEqual(message.components[1].type, 18);
assert.strictEqual(message.components[1].toJSON().label, 'Name');
assert.strictEqual(message.resolveComponent('v2-select-1').customId, 'v2-select-1');

// selectMenu() must resolve nested V2 components by customId (including digits)
// and accept a null/undefined maxValues.
const originalCreate = Util.createPromiseInteraction;
Util.createPromiseInteraction = () => Promise.resolve('ok');
const originalRequest = message.client.rest.request;
message.client.rest.request = async () => ({});
assert.doesNotThrow(() => message.selectMenu('v2-select-1', ['a']));
message.client.rest.request = originalRequest;
Util.createPromiseInteraction = originalCreate;

// Interaction component lookup must not crash on top-level/nested V2 components.
const interaction = Object.create(MessageComponentInteraction.prototype);
interaction.customId = 'v2-select-1';
interaction.message = {
  components: [
    BaseMessageComponent.create({ type: 10, content: 'top-level text' }),
    BaseMessageComponent.create(container.toJSON()),
  ],
};
assert.strictEqual(interaction.component.customId, 'v2-select-1');

// Modal submit data: action rows and Label (type 18) wrappers both flatten.
assert.deepStrictEqual(
  ModalSubmitInteraction.transformComponent({
    type: 18,
    component: { type: 4, custom_id: 'txt', value: 'hello' },
  }),
  [{ value: 'hello', type: 'TEXT_INPUT', customId: 'txt' }],
);
assert.deepStrictEqual(
  ModalSubmitInteraction.transformComponent({
    type: 1,
    components: [{ type: 4, custom_id: 'a', value: '1' }],
  }),
  [{ value: '1', type: 'TEXT_INPUT', customId: 'a' }],
);

// isSelectMenu() must recognize all select menu types.
const menuInteraction = Object.create(Interaction.prototype);
menuInteraction.type = 'MESSAGE_COMPONENT';
menuInteraction.componentType = 'STRING_SELECT';
assert.strictEqual(menuInteraction.isSelectMenu(), true);
menuInteraction.componentType = 'CHANNEL_SELECT';
assert.strictEqual(menuInteraction.isSelectMenu(), true);
menuInteraction.componentType = 'BUTTON';
assert.strictEqual(menuInteraction.isSelectMenu(), false);

console.log('ok');
