# Sliding filter · Revise

Filter timing log · Recorded run · Node 22 · NASA SVS 4851

Goal: at least 50% median paired time saved on each of 3px, 7px, 15px with at least 3 valid pairs per filter size.
Rule: median of 100 × (v1 − v2) / v1 per filter size. Both setups must be R1 and quality must pass.
One pair per size and tile. Conflicts invalidate all copies. Decisions use unrounded medians.

On these tiles, the sliding filter saved a median of at least 50% over direct sums at 7px and 15px. At 3px, the median was 30.44% less time (8 pairs).

| Width | Valid | Median saved | Source lines |
| --- | ---: | ---: | --- |
| 3px | 8 | 30.44% | 2, 5, 8, 11, 14, 17, 20, 23 |
| 7px | 8 | 59.08% | 3, 6, 9, 12, 15, 18, 21, 24 |
| 15px | 8 | 79.81% | 4, 7, 10, 13, 16, 19, 22, 25 |
| Pooled | 24 | 59.08% | 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25 |

Pooled median is descriptive only. 0 excluded in scope. 0 outside scope.
Next test: Retest 3px on new tiles with alternating run order. It has the largest shortfall.

## Audit trail

| Line | Width | Tile | v1 µs | v2 µs | Setups | Quality | Order | Decision |
| --- | --- | --- | ---: | ---: | --- | --- | --- | --- |
| 2 | 3px | tile-1 | 3674 | 2481 | R1/R1 | pass | AB | Included |
| 3 | 7px | tile-1 | 5576 | 2591 | R1/R1 | pass | AB | Included |
| 4 | 15px | tile-1 | 10649 | 2352 | R1/R1 | pass | AB | Included |
| 5 | 3px | tile-2 | 3373 | 2210 | R1/R1 | pass | BA | Included |
| 6 | 7px | tile-2 | 5516 | 2208 | R1/R1 | pass | BA | Included |
| 7 | 15px | tile-2 | 10905 | 2337 | R1/R1 | pass | BA | Included |
| 8 | 3px | tile-3 | 3168 | 2197 | R1/R1 | pass | AB | Included |
| 9 | 7px | tile-3 | 5558 | 2222 | R1/R1 | pass | AB | Included |
| 10 | 15px | tile-3 | 11273 | 2212 | R1/R1 | pass | AB | Included |
| 11 | 3px | tile-4 | 3179 | 2282 | R1/R1 | pass | BA | Included |
| 12 | 7px | tile-4 | 5610 | 2310 | R1/R1 | pass | BA | Included |
| 13 | 15px | tile-4 | 11541 | 2225 | R1/R1 | pass | BA | Included |
| 14 | 3px | tile-5 | 3172 | 2230 | R1/R1 | pass | AB | Included |
| 15 | 7px | tile-5 | 5607 | 2304 | R1/R1 | pass | AB | Included |
| 16 | 15px | tile-5 | 11189 | 2231 | R1/R1 | pass | AB | Included |
| 17 | 3px | tile-6 | 3249 | 2267 | R1/R1 | pass | BA | Included |
| 18 | 7px | tile-6 | 5664 | 2360 | R1/R1 | pass | BA | Included |
| 19 | 15px | tile-6 | 11079 | 2507 | R1/R1 | pass | BA | Included |
| 20 | 3px | tile-7 | 3158 | 2260 | R1/R1 | pass | AB | Included |
| 21 | 7px | tile-7 | 5813 | 2301 | R1/R1 | pass | AB | Included |
| 22 | 15px | tile-7 | 11698 | 2291 | R1/R1 | pass | AB | Included |
| 23 | 3px | tile-8 | 3352 | 2237 | R1/R1 | pass | BA | Included |
| 24 | 7px | tile-8 | 5518 | 2249 | R1/R1 | pass | BA | Included |
| 25 | 15px | tile-8 | 11047 | 2259 | R1/R1 | pass | BA | Included |

A = direct, B = sliding. Descriptive results for these inputs only. See the timing receipt for raw blocks.
