---
"groot": minor
"@groot/ai": minor
---

An app can use the tiny-ai-gateway on its tailnet with no configuration. `gatewayAccountOrTailnet(env, { appName, get })` from the new Node-only `@groot/ai/node` uses the gateway env names, else the keyless one it finds; `findTailnetGateway` is the search alone. `gatewayAccount` takes an `appName` that is sent as `X-App-Name` on every call of the account.
