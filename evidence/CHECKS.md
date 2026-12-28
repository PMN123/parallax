# Local verification · December 27, 2026

| Evidence | Observed | Reproduce from the release root |
| --- | --- | --- |
| [Node tests](tests.txt) | 41 passed, including independent filter oracle, precision boundaries, failures, checkpoint isolation, proof validation and both HTML builds | `sh deploy/install.sh` |
| [Recorded run](measured.md) | 24 measured pairs. Median savings at 3px, 7px and 15px were 30.44%, 59.08% and 79.81%. The pooled median was 59.08%. | `node tools/audit.mjs` |
| [Independent audit](audit.txt) | 4,718,592 exact output comparisons per stored run, including repeats. Both [Node](recorded.json) and [browser](browser-run.json) runs failed the all-width 50% goal. | `node tools/benchmark.mjs` with FFmpeg for new timings |
| [Rule checks](metrics.json) | 200 seeded camera logs, 600 medians, no differences over the stated tolerance | `node tools/measure.mjs` |
| [Injected replay](replay.json) | Four simulated reads. Nine pairs, denied read with 503, 24 pairs with one withdrawal, unchanged restart with history intact | `node tools/replay.mjs` |
| [Browser](browser.txt) | HTTP and file URLs, mobile fit, eight widths, downloads, notebook drift, bad data, recovery, server watchlist, zero external page requests | `PARALLAX_TOUR=0 node tools/browser.cjs` |
| [Tour player](player.txt) | Local H.264 decode, 48 seconds, 12 transcript cues, six keyboard seeks, eight widths, replay link | `node tools/player.cjs` |

[Watch](measured.png) · [Mobile](measured-mobile.png) · [Withdrawal](connector.png) · [Player](player.png) · [Synthetic camera example](review.md)

The core, replay and audit use only Node built-ins. The optional browser checks used Playwright 1.62.1 with its installed Chromium. Browser and timing tools refresh their evidence in place, so use an expendable copy. Running `node tools/browser.cjs` without the environment override also renders the film with FFmpeg. Rebuild both HTML files after source or caption changes.

The independent audit imports no application code. It checks structure, ordering, recorded equality counts and recomputed medians. It cannot authenticate a clock. The seeded checks compare two calculations on valid generated data. They do not establish real-world accuracy. These results say nothing about live Sprite latency or permissions. No Fly org, real OAuth grant, connector usage or public URL was verified by this suite.
