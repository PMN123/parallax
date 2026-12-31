# Reading a benchmark through Fly Sprites

The December 31 [private Sprite test](evidence/CHECKS.md) used a [Sprites 2](https://docs.fly.io/sprites/sprites-2/connectors) Custom API connector. It required no GitHub OAuth access. The offline rehearsal injects discovery and HTTP replies. See [the deployment runbook](DEPLOY.md).

### Rehearse offline

```sh
node tools/replay.mjs
node tools/replay.mjs --json
```

The test constructs a fresh service four times over one isolated temporary directory, invokes the real request handler in process, verifies the responses, then removes that directory. The command runner and Fetch transport are supplied by the test. No subprocess, network socket, login, Sprite or existing checkpoint is used. The first command also compares the result with the [embedded receipt](evidence/replay.json).

| Step | Simulated input | Expected server response |
| --- | --- | --- |
| Initial | First nine measured pairs | 200. The 3px median is 32.47%, above the illustrative 32% goal. |
| Denial | HTTP 403 | 503. No current CSV, report or rules. Checkpoint unchanged. |
| Recovery | Full 24 pairs | 200. The 3px median falls to 30.44%. The 32% rule loses support. |
| Restart | Same full file | 200. The previous nine-pair version is still available for comparison. |

### Private feed

**Tested on two private Sprites.** The feed reads one public file anonymously. The agent uses an authenticated [Custom API connector](https://docs.fly.io/sprites/api/2026-12-01/connectors/create-a-custom-api-connector) to reach the feed. Neither process needs a GitHub credential. The agent has no direct fallback. Run `node --test test/feed.test.mjs` to exercise both HTTP handlers and the snapshot verifier with simulated upstream replies.

1. Check approvals, remaining credit and [spend limits](https://docs.fly.io/sprites/sprites-2/spend-limits) for **both** Sprites. Limits reset monthly in UTC, may lag by five minutes and exclude cold storage and storage egress. Leave room in the combined budget for those charges. Follow the preliminary checks in [DEPLOY.md](DEPLOY.md). Skip its GitHub OAuth step for this path.
2. On the separate feed Sprite, install just `feed.mjs` and `gateway.mjs`. Run `node feed.mjs --private-sprite` as the named HTTP service `feed` on port 8091. Keep its [service URL](https://docs.fly.io/sprites/concepts/services) private, with no public or internal access grants. Fly authenticates requests before the handler. Verify that anonymous requests fail. The handler itself has no login and must never be exposed directly.
3. An authorized administrator outside both Sprites can use a [short-lived child token](https://docs.fly.io/sprites/sprites-2/scoped-tokens) limited to the feed Sprite, service and port. For a feed Sprite named `parallax-source`, the policy would be `{"ttl":900,"sprites":{"parallax-source":["proxy"]},"services":{"feed":[8091]},"privileges":["service.proxy"]}`. Verify the actual restrictions. Never give a parent token to a connector, agent or feed.
4. Use a new, unused connector name `parallax-feed`. A name collision updates an existing connector. Set its base to the authenticated HTTPS feed service origin and use the child as its Bearer credential. Restrict access to the one agent Sprite by unique label and set [allowed endpoints](https://docs.fly.io/sprites/concepts/connectors) to the single path `/repos/PMN123/parallax/contents/data/observations.csv`. Verify the policy and reachable Sprites. The feed permits only a GET on that exact path, discards inbound headers, requests [the public GitHub file](https://docs.github.com/en/rest/repos/contents#get-repository-content) with a 3.5 s timeout and returns only validated file fields.
5. Check `sprite-env connectors find parallax-feed` privately on the agent Sprite. Verify the approved connection and copy the exact provider segment between `/v1/gateway/` and the connection ID. Fly returned `custom_api` during the December 31 test and accepted the authenticated HTTPS service URL. Stop if lookup fails or the slug falls outside the adapter’s explicit allowlist. Keep the feed private.
6. Set `PARALLAX_REPO=PMN123/parallax` and `PARALLAX_CONNECTION_ID` to the reviewed ID in the agent’s service configuration. Add `PARALLAX_FEED_PROVIDER` with the reviewed segment to the start command in step 5 of [DEPLOY.md](DEPLOY.md). Leave refresh off. Verify a fresh `node tools/proof.mjs full` result and matching Fly usage. Check that a denied connector withholds evidence on restart. Revoke the child, remove the dedicated connection and retire the temporary resources after the authorized trial. Expiry prevents fresh reads and does not erase an existing snapshot.

### Default GitHub connector

1. Check trusted server configuration. Run `sprite-env connectors find github` with a 3 s timeout and 64 KiB output limit. Require a connected result and the exact approved [gateway base](https://docs.fly.io/sprites/concepts/connectors) at `http://sprite.internal/v1/gateway/github/<connectionId>`. A different best match stops the read.
2. Make one GET on `/repos/<owner>/<repo>/contents/data/observations.csv` using [GitHub Contents](https://docs.github.com/en/rest/repos/contents#get-repository-content) on the default branch. Send no Authorization header. No redirects, download URLs, alternate accounts or provider fallback. A 5 s timeout covers the request and body.
3. Bound the JSON to 128 KiB. Check the type, path, size, canonical Base64 after line wrapping, strict UTF-8 and [Git blob ID](https://git-scm.com/book/en/v2/Git-Internals-Git-Objects). The file must be 1–65,536 bytes. The ID establishes byte consistency only. GitHub can resolve symlinks, so independently review the default branch and require a regular file.
4. Parse the entire CSV and evaluate the server policy and [watchlist](data/watchlist.json) before serving it. Atomically replace a private checkpoint containing the current and previous distinct, compatible revisions. On restart, load comparison data only after a fresh successful read for the same repository and connection. Changes of scope are evaluated under the same rule on both revisions.
5. A browser reads cached service results only. With a zero refresh interval, results show the last successful startup read, even if permissions have since changed. Restart to check the current grant. With periodic reads enabled, an error hides results until the next successful read. In-flight reads never overlap. Previously downloaded copies and browser notes remain local.

### Failure codes

- `CONFIG`, `DISCOVERY`, `UNAVAILABLE`, `MISMATCH` indicate configuration or discovery failures. `RESTRICTED` means discovery explicitly reported restricted access.
- `AUTH` indicates HTTP 401. `DENIED` indicates 403, which may also come from GitHub. Verify the policy change and actual usage independently. `MISSING` indicates 404.
- `RATE_LIMIT`, `UPSTREAM`, `TIMEOUT` and `TRANSPORT` indicate request failures. Inspect policy and provider health before another read.
- `TOO_LARGE`, `INVALID`, `INTEGRITY`, `INVALID_DATA` and `CHECKPOINT` stop publication of the failed snapshot. Review the file, expected blob, state permissions and release. Never copy a saved snapshot into a live response.

`node tools/proof.mjs` is a separate, read-only operator check. It queries a fixed loopback service, checks exact fields and UTC freshness, and returns a short sanitized receipt. A passing receipt alone cannot prove Fly hosting, a real gateway call, account identity or effective permissions.
