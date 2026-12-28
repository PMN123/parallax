# GitHub connector contract

The live path is implemented for [Sprites 2](https://docs.fly.io/sprites/sprites-2/connectors). The bundled test injects both discovery and HTTP replies. No live credential, account, deployment or permission is implied. See [the deployment runbook](DEPLOY.md).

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

### What a real read does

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
