# How to audit Parallax

## Real input, two implementations

The bundled [1024 × 512 JPEG](data/nasa-4851.jpg) comes from [Deep Star Maps 2020, NASA SVS 4851](https://science.nasa.gov/svs/deep-star-maps-2020/), [celestial projection preview](https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/starmap_2020_4k_print.jpg). Credit to NASA/Goddard Space Flight Center Scientific Visualization Studio, visualization by Ernie Wright (USRA). See the source for underlying catalog credits and [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/). The image is benchmark input. No NASA endorsement is implied.

The JPEG SHA-256 is `8d2e7e8d515e238deaf90e2b7fb11b2838b6e8db64f933a57540d894468148aa`. Decode the red channel and partition it into eight nonoverlapping 256 × 256 tiles in row-major order. For each tile compute unnormalized square-window sums of widths 3, 7 and 15 pixels, clipping at tile edges. Both implementations are separable and use unsigned 32-bit intermediate and output arrays. A recomputes each window. B updates a running sum when the window moves. See [bench.mjs](src/bench.mjs).

Each method warms once per tile and width. Three trials time eight complete passes per block, including allocation, excluding decode and output checks. Odd tiles run A then B, even tiles B then A. Each trial checks all 65,536 values of the last output from each block for exact equality. That gives 24 pairs × 3 trials × 65,536 = **4,718,592 comparisons**. These include repeats. We do not claim millions of independent observations. Unit tests compare both methods with a separate two-dimensional reference at boundaries and on small patterns.

## Recompute the decision

[Recorded Node blocks](evidence/recorded.json) and [browser blocks](evidence/browser-run.json) are separate runs. Run `node tools/audit.mjs`. The verifier imports no application logic. It checks input digest, trial structure, coordinates, ordering and recorded equality counts. It reconstructs each CSV line and each median from the raw blocks. It cannot authenticate a fabricated time or substitute for rerunning the code.

1. Take the median of three integer microsecond block times for A and B independently. For a tile, savings equal 100 × (A − B) / A.
2. For each width, sort tile savings and average the center two for an even sample. Compare the unrounded median with the threshold. A 50% goal and three-pair minimum illustrate the familiar “half the time” claim. The goal was chosen after seeing the run. This is a descriptive audit.
3. A selected filter quality failure forces Hold. Otherwise a measured miss forces Revise. Incomplete coverage alone gives Hold. Every group must pass for Supported. The pooled median is informational. Ratios are compared by integer cross-products within the bounded input range.
4. The notebook reruns a saved policy when its stream changes. Imports are standalone. The recorded example and browser measurements use separate histories. The service computes its own default assessment and three file-backed watch rules independently of browser edits.

The recorded reductions are 30.44%, 59.08% and 79.81% in ascending width order. Pooled savings of 59.08% hide the 3px shortfall. A fair statement is “In this eight-tile run, the sliding filter saved a median of at least half the time at 7px and 15px.” Keep the 3px result alongside that sentence.

## Why the replay changes its mind

The [first nine pairs](data/first-nine.csv) are the first three tiles of the [same run](data/recorded.csv). The 3px median on that prefix is 32.47%. The remaining 15 pairs bring it down to 30.44%. The 32% goal is a deliberately chosen teaching example. The 50% rule for the README and the 50% rule for wider filters keep their original verdicts. The [replay](evidence/replay.json) simulates discovery, GitHub responses and service restarts with a real temporary checkpoint. It does not measure a remote system.

The stock [server watchlist](data/watchlist.json) specifies a name, target percentage, minimum pairs and selected widths for each claim. Only the filter schema uses these rules. The camera schema uses its own 30% review. For a personal installation, review changes to the watchlist in a separate copy and restart the service. The supplied demonstration, tests and proof checks expect the stock rules.

## Run again

- Use **Run on this device** to run in the browser. **Run log** offers raw JSON. Keep the tab visible. Closing the progress panel cancels between pairs.
- For a fresh command-line run use Node 22+ with FFmpeg installed, then `node tools/benchmark.mjs`. The two local-run files in `evidence/` are replaceable. The pinned receipt and connector input stay untouched.
- Timings are sensitive to CPU contention, garbage collection, timer resolution, JIT and decoder. The browser and FFmpeg can produce different channel bytes. Compare methods within a run only. One image, eight tiles, fixed widths and three trials cannot establish a universal speedup or confidence interval. Use new scenes and multiple machines for that question.

## Input contract

| File | Key | Timing units | Purpose |
| --- | --- | --- | --- |
| [recorded.csv](data/recorded.csv) | filter, tile | µs per eight passes | Frozen measured reference |
| [observations.csv](data/observations.csv) | same on release | same | Local watcher and GitHub input |
| [first-nine.csv](data/first-nine.csv) | filter, tile | µs per eight passes | First three tiles for the optional staged trial |
| [demo.csv](data/demo.csv) | camera, scene | ms per run | Fictional replay and failure cases |

Use the exact header. Files are UTF-8, up to 64 KiB and 500 rows, without quoting or blank rows. Groups are 3px, 7px, 15px or the fictional Lyra, Vega, Cygnus. Scene and tile identifiers start with a lowercase letter and use up to 24 lowercase letters, digits and hyphens. Positive whole timings must be at most 600,000. R1 means matched input and runtime settings within a pair. Other R-number setups (R2 through R99), setup changes and failed quality checks are excluded. Record quality as pass or fail and order as AB or BA. Exact repeats count once. Conflicting copies of a key are all excluded. Invalid syntax pauses the entire feed. File flags are declarations. Only the bundled runner performs pixel comparisons.

The server reads one fixed log, so use a dedicated repository and keep its meaning constant. Local browser settings attach to an origin. Do not mix datasets or people in one browser profile. Notebook storage can be unavailable or temporary, particularly under file URLs.
