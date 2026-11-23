---
"@groot/ai": patch
---

`embed()` sends its requests where the rest of the client's traffic goes. It
always called `api.openai.com` and sent the config's `apiKey` there, whatever
`provider` and `baseUrl` said, so with the documented Cloudflare AI Gateway
setup calling `embed()` handed the gateway token to OpenAI. It now uses the
configured `baseUrl` and `headers`.
