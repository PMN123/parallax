# NightStack v2 · Revise

Synthetic evidence only · Demo batch 2 of 2

Goal: at least 30% median paired time saved on each of Lyra, Vega, Cygnus with at least 3 valid pairs per camera.
Rule: median of 100 × (v1 − v2) / v1 per camera. Both setups must be R1 and quality must pass.
One pair per camera and scene. Conflicts invalidate all copies. Decisions use unrounded medians.
Previous verdict under this policy: Supported.
Cygnus moved from 35% to −5%.

In synthetic tests against v1, NightStack v2 saved a median of 50% on Lyra (3 pairs) and 40% on Vega (3 pairs). It took a median of 5% longer on Cygnus (7 pairs).

| Camera | Valid | Median saved | Source lines |
| --- | ---: | ---: | --- |
| Lyra | 3 | 50% | 2, 3, 4 |
| Vega | 3 | 40% | 5, 6, 7 |
| Cygnus | 7 | −5% | 8, 9, 10, 11, 12, 13, 14 |
| Pooled | 13 | 36% | 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14 |

Pooled median is descriptive only. 3 excluded in scope. 0 outside scope.
Next test: Every Cygnus miss ran v2 first. Run fresh scenes in reverse order to check for an order effect.

## Audit trail

| Line | Camera | Scene | v1 ms | v2 ms | Setups | Quality | Order | Decision |
| --- | --- | --- | ---: | ---: | --- | --- | --- | --- |
| 2 | Lyra | lake | 10000 | 5200 | R1/R1 | pass | AB | Included |
| 3 | Lyra | ridge | 12000 | 6000 | R1/R1 | pass | BA | Included |
| 4 | Lyra | dome | 15000 | 7200 | R1/R1 | pass | AB | Included |
| 5 | Vega | lake | 10000 | 6200 | R1/R1 | pass | BA | Included |
| 6 | Vega | ridge | 15000 | 9000 | R1/R1 | pass | AB | Included |
| 7 | Vega | dome | 12000 | 6960 | R1/R1 | pass | BA | Included |
| 8 | Cygnus | lake | 15000 | 9900 | R1/R1 | pass | AB | Included |
| 9 | Cygnus | ridge | 12000 | 7800 | R1/R1 | pass | BA | Included |
| 10 | Cygnus | dome | 10000 | 6400 | R1/R1 | pass | AB | Included |
| 11 | Cygnus | mesa | 10000 | 11100 | R1/R1 | pass | BA | Included |
| 12 | Cygnus | fjord | 12000 | 13080 | R1/R1 | pass | BA | Included |
| 13 | Cygnus | cliffs | 15000 | 16050 | R1/R1 | pass | BA | Included |
| 14 | Cygnus | peak | 14000 | 14700 | R1/R1 | pass | BA | Included |
| 15 | Lyra | lake | 10000 | 5200 | R1/R1 | pass | AB | Duplicate of line 2 |
| 16 | Vega | fjord | 10000 | 2500 | R1/R2 | pass | AB | Setup mismatch |
| 17 | Cygnus | forest | 15000 | 3000 | R1/R1 | fail | AB | Quality failed |

A = v1, B = v2. These are fixture observations, not measured software performance.
