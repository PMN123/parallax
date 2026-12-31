# Parallax

**Can a README say “half the compute time” if one workload misses?** Parallax is a personal agent that rechecks benchmark claims when new results arrive. It remembers the last two validated versions, flags claims that lost support and shows the exact rows behind its recommendation.

[Try the app](https://pmn123.github.io/parallax/Parallax.html) · [48-second demo](https://pmn123.github.io/parallax/) · [Fly Sprites test](https://pmn123.github.io/parallax/#sprite) · [Source data](data/observations.csv)

**Tested on Fly Sprites on December 31.** A Custom API connector let the agent read one public benchmark file through a separate private Sprite. When we blocked that file, Parallax stopped serving its cached report. After access returned, it verified the same 24 pairs and recommended revising the claim. [Inspect the three checks](evidence/sprite.json) or [reproduce the setup](GATEWAY.md#private-feed). The temporary services have been removed.

![Parallax flags the 3px result even though the pooled median passes.](evidence/measured.png)

### Try the counterexample

1. Download or extract this folder and open `Parallax.html` in a modern browser. The measured example compares direct and sliding sums on eight tiles from a [NASA star map](METHOD.md). Across 24 pairs the median time saved is **59.08%**. At 3px it is **30.44%**.
2. Select the 3px bar to see eight timing pairs. Choose **Recheck only 7px and 15px** to evaluate the narrower claim. Eight pairs move outside scope. Save a review or download the Markdown report with all rows.
3. Choose **Connector**, then step through a denied read, recovery and restart. A separate 32% test changes from Supported to Revise. The recorded timings are real. Discovery and GitHub responses in this replay are simulated.
4. Choose **Watch → Edit claim → Restore defaults**, then **Run on this device**. Check the raw blocks in **Run log**. Timings vary. Browser runs stay on the device.
5. For a notebook alert, open the source menu, choose **Synthetic replay**, save the initial claim and replay seven rows. Check the original rule in **Notebook**.

### Run without an account

Use Node.js 22+ and a POSIX shell from this folder. No npm install or credentials. Only the smoke test opens temporary loopback sockets.

```sh
sh deploy/install.sh
node tools/replay.mjs
node tools/audit.mjs
node tools/smoke.mjs
```

For a local app use `sh deploy/start.sh`. For a watched file use `sh deploy/start.sh --watch`. Visit [localhost](http://127.0.0.1:8080) and stop with Ctrl+C. The watcher reads `data/observations.csv` every three seconds. Use only non-sensitive data in the [supported formats](METHOD.md).

### What runs on a Sprite

The [Sprites 2 adapter](GATEWAY.md) discovers one approved connection and requests one fixed CSV. The default uses GitHub. An [optional private feed](GATEWAY.md#private-feed) uses a Fly Custom API connector to read Parallax’s public benchmark without GitHub account access. Run `node --test test/feed.test.mjs` to exercise that path offline.

The agent verifies the returned Git blob and parses the pairs. Before anyone opens a browser, the server rechecks [three rules](data/watchlist.json) against both revisions. A failed read withholds current evidence. With refresh disabled the service reads at startup only. An idle Sprite can suspend, so a fresh read can require an explicit service restart.

| Route in watch or Sprite mode | Result |
| --- | --- |
| `/` | Workload chart, personal goals, Watchlist and notebook |
| `/review` | Markdown with the server’s default assessment and source rows |
| `/claims` | Server rules, changed medians, withdrawals and last check time |
| `/snapshot` | Current and prior CSVs, rule results and timestamp |
| `/healthz` | Readiness and a bounded error code on failure |
| `/lab` | Independent local lab with the recorded and simulated examples |

The service has no account isolation. Its safe demonstration input is the reviewed public log. The browser stores up to 12 notes and personal thresholds locally when available. Export important notes. Server rules are separate from browser settings.

### Reproduce and inspect

- [Verification record](evidence/CHECKS.md) · [Timing blocks](evidence/recorded.json) · [Measured review](evidence/measured.md) · [Replay receipt](evidence/replay.json)
- [Runbook](DEPLOY.md) · [Demo transcript and credits](DEMO.md) · [Measurement limitations](METHOD.md)

Rebuild both offline HTML files with `node build.mjs`. To reproduce the reviewed source archive with Python 3.10+, run `python3 tools/package.py` followed by `python3 tools/verify.py`. The verifier compares the allowlist and bytes, tests a fresh extraction and rebuilds the archive. It expects the stock observed log. Verify with the same Python and compression library for byte identity. A new measurement or video recording changes the evidence files.

The runtime uses deterministic rules and needs no model key. The [local player](index.html) and [offline app](Parallax.html) remain usable without a Fly account. The direct GitHub OAuth adapter has only been exercised offline.
