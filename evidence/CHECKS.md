# Verification · December 31, 2026

## Private Fly Sprites test

The agent ran on one Sprite and its data feed ran on another. The feed read [the public CSV](../data/observations.csv) anonymously from GitHub. A request to the feed without credentials returned HTTP 401. A temporary credential limited to that service and port returned the expected 912 bytes of file content. Fly held the credential in a Custom API connector scoped to the agent and one endpoint. No GitHub OAuth was used.

We restarted the service after each change to the connector policy. The [three sanitized summaries](sprite.json) came from [the proof command](../tools/proof.mjs) inside the agent Sprite.

| December 31, UTC | Connector policy | Agent response |
| --- | --- | --- |
| 07:29:12 | Public file allowed | HTTP 200. Revise the claim. 24 pairs, three rules. |
| 07:29:49 | File blocked | HTTP 503. The snapshot, claims and review all withheld the previous results. |
| 07:30:04 | Access restored | HTTP 200. The same file and verdict returned after a fresh read. |

Both successful reads matched Git blob `96c62642e06202a2dc88b58011300e9540489a23`. The private agent ran the 46 tests in the trial build. Fly recorded usage for both Sprites. We revoked the temporary credentials, removed the connector and deleted both Sprites. These summaries record what we observed. They contain no service addresses, account IDs or keys. The [two additional checks](../test/receipt.test.mjs) verify consistency with the published CSV and the tour page. They cannot independently establish where the run took place.

## Reproducible local checks

| Evidence | Observed | Reproduce from the release root |
| --- | --- | --- |
| [Node tests](tests.txt) | 48 passed, including the two-service feed, independent filter oracle, precision boundaries, failures, checkpoint isolation, proof validation and both HTML builds | `sh deploy/install.sh` |
| [Recorded run](measured.md) | 24 measured pairs. Median savings at 3px, 7px and 15px were 30.44%, 59.08% and 79.81%. The pooled median was 59.08%. | `node tools/audit.mjs` |
| [Independent audit](audit.txt) | 4,718,592 exact output comparisons per stored run, including repeats. Both [Node](recorded.json) and [browser](browser-run.json) runs failed the all-width 50% goal. | `node tools/benchmark.mjs` with FFmpeg for new timings |
| [Rule checks](metrics.json) | 200 seeded camera logs, 600 medians, no differences over the stated tolerance | `node tools/measure.mjs` |
| [Injected replay](replay.json) | Four simulated reads. Nine pairs, denied read with 503, 24 pairs with one withdrawal, unchanged restart with history intact | `node tools/replay.mjs` |
| [Browser](browser.txt) | HTTP and file URLs, mobile fit, eight widths, downloads, notebook drift, bad data, recovery, server watchlist, zero external page requests | `PARALLAX_TOUR=0 node tools/browser.cjs` |
| [Tour player](player.txt) | Local H.264 decode, 48 seconds, 12 transcript cues, six keyboard seeks, eight widths, replay link | `node tools/player.cjs` |

[Watch](measured.png) · [Mobile](measured-mobile.png) · [Withdrawal](connector.png) · [Player](player.png) · [Synthetic camera example](review.md)

The core, replay and audit use only Node built-ins. The optional browser checks used Playwright 1.62.1 with its installed Chromium. Browser and timing tools refresh their evidence in place, so use an expendable copy. Running `node tools/browser.cjs` without the environment override also renders the film with FFmpeg. Rebuild both HTML files after source or caption changes.

The independent audit imports no application code. It checks structure, ordering, recorded equality counts and recomputed medians. It cannot authenticate a clock. The seeded checks compare two calculations on valid generated data. The timed benchmark and the simulated nine-to-24-pair replay are separate from the private Fly test, which used the same complete CSV on both successful reads.
