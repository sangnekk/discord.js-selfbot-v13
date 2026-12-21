'use strict';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

function createMockClient(routes = {}) {
  const calls = [];

  function makeApi(parts = []) {
    const target = () => {};
    return new Proxy(target, {
      get(_, name) {
        if (name === 'then') return undefined;
        if (METHODS.includes(name)) {
          return options => {
            const method = name.toUpperCase();
            const path = parts.join('/');
            calls.push({ method, path, options: options ?? {} });
            const key = `${method} /${path}`;
            if (!(key in routes)) return Promise.reject(new Error(`Unexpected request: ${key}`));
            const result = routes[key];
            return Promise.resolve(typeof result === 'function' ? result(options) : result);
          };
        }
        return makeApi([...parts, String(name)]);
      },
      apply(_, __, args) {
        return makeApi([...parts, ...args.filter(arg => arg != null).map(String)]);
      },
    });
  }

  const resolveId = entity => (typeof entity === 'object' && entity !== null ? entity.id : String(entity));
  const client = {
    api: makeApi(),
    users: { resolveId },
    channels: { resolveId },
    guilds: { resolveId },
    options: {},
  };

  return { client, calls };
}

function lastCall(calls) {
  return calls[calls.length - 1];
}

module.exports = { createMockClient, lastCall };
