'use strict';
// Self-check: captcha solver result normalization + interaction promise rejection.
const assert = require('assert');
const EventEmitter = require('events');
const RequestHandler = require('../src/rest/RequestHandler');
const Util = require('../src/util/Util');
const { Events } = require('../src/util/Constants');

function fakeClient(options) {
  const client = new EventEmitter();
  client.options = { restTimeOffset: 0, retryLimit: 1, captchaRetryLimit: 1, ...options };
  client.listenerCount = EventEmitter.prototype.listenerCount.bind(client);
  client.incrementMaxListeners = () => {};
  client.decrementMaxListeners = () => {};
  return client;
}

(async () => {
  // Solver returning { data: token } must work, not crash on captcha.slice().
  const responses = [];
  const client = fakeClient({
    captchaSolver: async () => ({ data: 'solved-token' }),
  });
  const manager = { client, globalRemaining: 10, globalReset: 0, globalLimit: 10 };
  const handler = new RequestHandler(manager);
  const headers = { get: name => (name === 'content-type' ? 'application/json' : null) };
  const request = {
    method: 'post',
    path: '/interactions',
    route: '/interactions',
    options: {},
    retries: 0,
    fullUserAgent: 'ua',
    make: async (captchaKey, captchaToken) => {
      responses.push({ captchaKey, captchaToken });
      if (responses.length === 1) {
        return {
          ok: false,
          status: 400,
          headers,
          json: async () => ({
            code: 50035,
            message: 'Invalid Form Body',
            captcha_key: ['captcha-required'],
            captcha_service: 'hcaptcha',
            captcha_sitekey: 'sitekey',
            captcha_rqtoken: 'rq-token',
          }),
        };
      }
      return { ok: true, status: 200, headers, json: async () => ({ ok: true }) };
    },
  };
  const result = await handler.execute(request);
  assert.deepStrictEqual(result, { ok: true });
  assert.strictEqual(responses.length, 2);
  assert.strictEqual(responses[1].captchaKey, 'solved-token');
  assert.strictEqual(responses[1].captchaToken, 'rq-token');

  // Invalid solver output must fail cleanly (not crash slice).
  const badClient = fakeClient({ captchaSolver: async () => ({}) });
  const badHandler = new RequestHandler({ client: badClient, globalRemaining: 10, globalReset: 0, globalLimit: 10 });
  const badRequest = {
    method: 'post',
    path: '/interactions',
    route: '/interactions',
    options: {},
    retries: 0,
    fullUserAgent: 'ua',
    make: async () => ({
      ok: false,
      status: 400,
      headers,
      json: async () => ({
        code: 50035,
        message: 'Invalid Form Body',
        captcha_key: ['captcha-required'],
        captcha_service: 'hcaptcha',
        captcha_sitekey: 'sitekey',
        captcha_rqtoken: 'rq-token',
      }),
    }),
  };
  await assert.rejects(() => badHandler.execute(badRequest));

  // createPromiseInteraction: rejected request rejects the returned promise.
  const c = fakeClient({});
  await assert.rejects(
    () => Util.createPromiseInteraction(c, 'nonce-fail', 100, false, null, Promise.reject(new Error('boom'))),
    /boom/,
  );
  assert.strictEqual(c.listenerCount(Events.MESSAGE_CREATE), 0);

  // createPromiseInteraction: resolves on matching message event and cleans up.
  const p = Util.createPromiseInteraction(c, 'nonce-ok', 1000);
  c.emit(Events.MESSAGE_CREATE, { nonce: 'nonce-ok', content: 'done' });
  assert.strictEqual((await p).content, 'done');
  assert.strictEqual(c.listenerCount(Events.MESSAGE_CREATE), 0);

  console.log('ok');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
