'use strict';
// Self-check: parsing a message containing an unknown/newer component type must not throw.
const assert = require('assert');
const BaseMessageComponent = require('../src/structures/BaseMessageComponent');

const raw = { type: 16, id: 1, foo: 'bar' };
const comp = BaseMessageComponent.create(raw);
assert.strictEqual(comp.type, 16);
assert.deepStrictEqual(comp.toJSON(), raw);

assert.strictEqual(BaseMessageComponent.create(null), null);

const container = BaseMessageComponent.create({
  type: 17,
  components: [{ type: 9, components: [{ type: 10, content: 'hi' }], accessory: raw }],
});
assert.strictEqual(container.components[0].accessory.type, 16);
console.log('ok');
