> [!NOTE]
> ## Fork
>
> This repository is a maintained fork by **sangnekk** of
> [aiko-chan-ai/discord.js-selfbot-v13](https://github.com/aiko-chan-ai/discord.js-selfbot-v13) (original author: **aiko-chan-ai**).
> The upstream repository is archived and no longer maintained; this fork continues with bug fixes and updates.

<div align="center">
  <br />
  <p>
    <a href="https://discord.js.org"><img src="https://discord.js.org/static/logo.svg" width="546" alt="discord.js" /></a>
  </p>
</div>

> [!CAUTION]
> **The use of this module under a different name on NPM (or another source besides this Github) is not associated with this library.**
> **When using these libraries, you accept the risk of exposing your Discord Token.**

## About

<strong>Welcome to `discord.js-selfbot-v13@v3.7`, based on `discord.js@13.17` and backport `discord.js@14.21.0`</strong>

- discord.js-selfbot-v13 is a [Node.js](https://nodejs.org) module that allows user accounts to interact with the Discord API v9.


<div align="center">
  <p>
    <a href="https://www.npmjs.com/package/discord.js-selfbot-v13"><img src="https://img.shields.io/npm/v/discord.js-selfbot-v13.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/discord.js-selfbot-v13"><img src="https://img.shields.io/npm/dt/discord.js-selfbot-v13.svg" alt="npm downloads" /></a>
    <a href="https://github.com/aiko-chan-ai/discord.js-selfbot-v13/actions"><img src="https://github.com/aiko-chan-ai/discord.js-selfbot-v13/actions/workflows/lint.yml/badge.svg" alt="Tests status" /></a>
  </p>
</div>

> [!WARNING]
> **I don't take any responsibility for blocked Discord accounts that used this module.**

> [!CAUTION]
> **Using this on a user account is prohibited by the [Discord TOS](https://discord.com/terms) and can lead to the account block.**

### <strong>[Document Website](https://discordjs-self-v13.netlify.app/)</strong>

### <strong>[Example Code](https://github.com/aiko-chan-ai/discord.js-selfbot-v13/tree/main/examples)</strong>

## Features (User)
- [x] Message: send/edit/delete/reply/forward, embeds, attachments, polls (read/vote), threads, reactions, pins, crosspost, mark read/unread, report, message/reaction collectors
- [x] Components V2: Container, Section, TextDisplay, Thumbnail, MediaGallery, Separator, File, UnfurledMediaItem (unknown/newer component types from Discord are kept as raw data instead of crashing)
- [x] Interactions: Slash Commands, Buttons, Context Menus, Select Menus (String/User/Role/Mentionable/Channel), Modals (including Label modal components), `clickButton`/`selectMenu`/`sendSlash` helpers
- [x] ClientUser: Status, Activity, AFK, Custom Status, Rich Presence / SpotifyRPC / Samsung activity, Avatar, Banner, Accent color, Bio, Global name, Pronouns, HypeSquad, friend invites
- [x] Login & auth: token login, RemoteAuth, QR login, password login, Auto redeem Nitro (`autoRedeemNitro`), gift redeem, OAuth2 tools (`authorizeURL`, `installUserApps`, `deauthorize`, `authorizedApplications`)
- [x] Guild: fetch members, join via invite / leave, top emojis, templates, preview, widget, audit logs, scheduled events, auto moderation, guild settings
- [x] Channels & threads: text/voice/forum/media/stage/DM/group DM, threads, webhooks, permission overwrites, channel & thread managers
- [x] Client settings: theme, compact mode, custom status, restricted guilds (`client.user.settings`)
- [x] Billing: payment sources, guild boosts, current subscription (`client.billing`)
- [x] Relationships & friends: friends requests/blocking, user notes, session management, presence tracking
- [x] Captcha & TOTP Handler (pluggable `captchaSolver`, `TOTPKey`, captcha retry/limit)
- [x] Voice & Video: join voice channels, audio/video player with ffmpeg, screen share / stream receive, voice receive Recorder (video streaming is a basic, incomplete implementation)
- [x] REST & gateway control: rate limit queue/retries, cache sweepers, custom cache factory, sharding manager, raw events, debug/rateLimit/apiRequest events
- [x] TypeScript typings (`typings/index.d.ts`)
- [ ] Documentation site (README and typings only; upstream generated docs link is not rebuilt for this fork)
- [ ] Everything

## Installation

> [!NOTE]
> **Node.js 20.18.0 or newer is required**

Install directly from this fork on GitHub (no npm publish needed):

```sh-session
npm install github:sangnekk/discord.js-selfbot-v13
```

Or keep the original package name in your `package.json`:

```json
{
  "dependencies": {
    "discord.js-selfbot-v13": "github:sangnekk/discord.js-selfbot-v13"
  }
}
```

Then run `npm install` and use `require('discord.js-selfbot-v13')` as usual. To pin a specific version, append a commit hash: `github:sangnekk/discord.js-selfbot-v13#<commit-sha>`.

## Example

```js
const { Client } = require('discord.js-selfbot-v13');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
})

client.login('token');
```

## Get Token ?

- Based: [findByProps](https://discord.com/channels/603970300668805120/1085682686607249478/1085682686607249478)

<strong>Run code (Discord Console - [Ctrl + Shift + I])</strong>

```js
window.webpackChunkdiscord_app.push([
	[Symbol()],
	{},
	req => {
		if (!req.c) return;
		for (let m of Object.values(req.c)) {
			try {
				if (!m.exports || m.exports === window) continue;
				if (m.exports?.getToken) return copy(m.exports.getToken());
				for (let ex in m.exports) {
					if (m.exports?.[ex]?.getToken && m.exports[ex][Symbol.toStringTag] !== 'IntlMessagesProxy') return copy(m.exports[ex].getToken());
				}
			} catch {}
		}
	},
]);

window.webpackChunkdiscord_app.pop();
console.log('%cWorked!', 'font-size: 50px');
console.log(`%cYou now have your token in the clipboard!`, 'font-size: 16px');
```

## Contributing

- Before creating an issue, please ensure that it hasn't already been reported/suggested, and double-check the
[documentation](https://discordjs-self-v13.netlify.app/).  
- See [the contribution guide](https://github.com/discordjs/discord.js/blob/main/.github/CONTRIBUTING.md) if you'd like to submit a PR.

## Need help?
Github Discussion: [Here](https://github.com/aiko-chan-ai/discord.js-selfbot-v13/discussions)

## Credits
- [Discord.js](https://github.com/discordjs/discord.js)

## <strong>Other project(s)

- 📘 [***aiko-chan-ai/DiscordBotClient***](https://github.com/aiko-chan-ai/DiscordBotClient) <br/>
  A patched version of discord, with bot login support

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=aiko-chan-ai/discord.js-selfbot-v13&type=Date)](https://star-history.com/#aiko-chan-ai/discord.js-selfbot-v13&Date)
