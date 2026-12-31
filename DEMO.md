# Parallax · 48-second local demonstration

[Chapter player](index.html) · [MP4](evidence/walkthrough.mp4) · [WebVTT](evidence/walkthrough.vtt) · [SRT](evidence/walkthrough.srt) · [Interactive lab](Parallax.html)

The film is silent with visible English captions. The transcript buttons in the player jump to the corresponding scene. This is a walkthrough of the local app, edited from 24 browser captures with highlighted controls. The connector section plays an offline test. The [December 31 Fly checks](index.html#sprite) appear separately below the video. Codex assisted with implementation, testing, and the deployment trial.

| Start | What appears and what it means |
| --- | --- |
| 0:00 | An observatory under a starry sky frames a question. Does the sliding filter cut compute time in half at every width? |
| 0:04 | The source panel identifies a NASA star map. Direct and sliding algorithms process eight tiles at three widths. |
| 0:08 | A purple pooled bar passes the 50% line. Across 24 pairs the median time saved is 59.08%. |
| 0:12 | A coral bar for 3px stops at 30.44%. The agent recommends revising the all-width claim. |
| 0:16 | Opening 3px shows the eight matched tile timings, order and source lines. |
| 0:20 | Clearing 3px tests a narrower statement. The medians for 7px and 15px exceed 50% on these tiles. |
| 0:24 | The notebook stores the revised goal and a report containing its source rows. |
| 0:28 | The offline replay starts with nine measured pairs. A separate 32% rule passes. This threshold was chosen after seeing the run to illustrate a reversal. |
| 0:32 | A simulated 403 causes the service to return 503. The watchlist and evidence disappear. |
| 0:36 | The next read adds 15 pairs. The 3px median drops from 32.47% to 30.44%, so support for the 32% claim is withdrawn. |
| 0:40 | Another service start reads the same log. Both blob IDs and the withdrawal remain visible. |
| 0:44 | Run on this device measures both filters. Run log offers raw timing blocks. This browser run is separate from the recorded reference. |

The 32% replay uses a prefix and then the full log from one measurement. It illustrates new evidence arriving, without claiming two independent experiments. The film shows the replay result. Reproduce the actual test with `node tools/replay.mjs`.

**Credits.** The benchmark input is [Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/), NASA/Goddard Space Flight Center Scientific Visualization Studio, visualization by Ernie Wright (USRA). The observatory is drawn in [Canvas](web/sky.mjs). The camera scenario is fictional. No endorsement is implied. See [method and provenance](METHOD.md).
