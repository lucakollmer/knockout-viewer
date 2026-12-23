# Knockout Viewer

Public browser implementation of the canonical group enumeration and interactive A-set computation used by the Knockout A-sets project.

The current application provides:

- lazy, client-side enumeration of canonical effective cyclic SL three-block presentations;
- dimension and modulus navigation with a virtualized MUI Data Grid;
- direct group selection with canonicalization and effective reduction;
- interactive A-set enumeration in Web Workers, with deterministic parallel execution for measured hard families;
- exact transition-row/coherence geometry for emitted A-sets;
- IndexedDB caching of completed A-set families;
- benchmark pages and a Cloudflare KV relay used for controlled browser performance validation.

## Live Knockout

Select a row or use **Direct selection**, then open **Knockout** alongside **2D**, **3D** and **Downset**. [Try a group in the viewer](https://knockout.lucakollmer.com/?view=knockout&group=3%3A13%3A1%3A1%3A1%3A1%3A2%3A10). Use **Dark** or **Light** in the page header to change the theme across all four tabs. **Hide** in the Canonical groups header removes the scrolling list while leaving group navigation and direct entry available. **Show navigator** restores it.

The Knockout worker builds the fans from the selected presentation, including its multiplicities. It starts at the initial cycle. **Next** computes one move, **Play** advances automatically and **End** continues until the rule stops. **Back**, **Reset**, the slider and the contact or pair history revisit earlier positions by deterministic recalculation. The worker holds the current calculation, discovered pairs, degree certificates and a sparse history of strength changes in memory. The tab sends no requests for trace data and writes no runs to browser storage. The group link contains the displayed input tuple in the order `d:r:n:m:k:a:b:c`.

**Step 2 · Frozen marks** is the default for new runs. [Start at the TRAPS stop for order 131](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage6L&group=6:131:4:1:1:74:12:85&step=11). The initial unit rule keeps positive remainders. When units run out, keep the original counters, mark values and heights. Ignore marks in either gap up to and including an immediate neighbour. Choose a shortest open match, counting intervening live rows on both sides of the circle. Remove its interior in one cut, keep both ends, and use the issuing height for the age. Stop when no mark remains open. The survivors can number more than three. No silent cuts are needed.

**How much work by hand?** counts the initial column additions separately from the cuts. **Calculate a ray by hand** shows the two counter walks, the column additions and the exact mark calculation for any original ray. **Run TRAPS** stops before the first interval. Click any highlighted or outlined choice to take it. At [order 18](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage6L&group=7:18:5:1:1:1:3:10&step=2), either direction around the circle yields the same age-three meeting. Direction is part of the share link.

The edge check at exhaustion uses all original rays of winning width zero. Divide the edge height by the gcd of the two counters and the period. [Order 24](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage6L&group=4:24:2:1:1:8:1:7&step=4) shows two boundary cuts and three visible endpoints. Additional endpoints never advance playback. Repeated boundary cuts stay in the contact history. Other lattice positions on the edge belong to Step Three. The viewer implements the research rule and makes no completeness claim for general mixed presentations.

**Stage 6I · Split marks** remains available for presentations with multiplicities $(n,1,1)$. It runs Step Two in the browser with exact integer and rational arithmetic. **Run TRAPS** takes just the initial unit cuts. At the stop, compare each request $(J,K)$ with the pivot height and far link. A match on either side enables a cut. **Next** follows the selected schedule. Select a listed pivot to take it immediately. The URL saves the choices as inputs to recomputation. **Clear choices** restores the original schedule.

Open [order 131 at the TRAPS stop](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage6I&group=6:131:4:1:1:74:12:85&step=11). Cut C1 to see E9’s right half fall from 8 to 4. C2 becomes eligible. Select a cell in **Strength history** for the starting split and its current values. [Order 42](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage6I&group=9:42:7:1:1:1:17:18&step=2) shows why two equal strengths can behave differently. At [order 18](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage6I&group=7:18:5:1:1:1:3:10&step=2), removing a separator yields no contact and exposes the next pivot.

Each cut records at most one contact. A unit supplies age 1. A matching mark supplies its own age. The quotient degree checks that value before plotting. Two half marks count as one ordinary meeting. Boundary occurrences are counted separately. When no unit or mark fits, a certified silent cut may still remove a ray. The count can reach zero before silent cleanup ends.

**Stage 5** remains the default for legacy links with a step or schedule and no algorithm parameter. The earlier BPG1, SG1 and SPK1 algorithms remain available for comparison. The dissertation reference appears for supported threefold and all-even inputs. These modes leave Step Three separate.

Stage 5 starts with the original fan words. Unit cuts preserve integral strengths and record individual boundary occurrences. When the unit menu is exhausted, a cycle with at least four labels and two ordinary origins continues with the full directed equations. In this phase each cut tests up to two eligible ends of the original power intervals. Retired fronts can still be compared. A bound of zero closes the interval work. Numerical cuts may continue.

A contact is a minimal set of original ratios determining all original boundary observations at a positive point, or a separately recorded boundary occurrence. Several contacts can share a point. A pair determines a full corner only when the configuration across all characters is unique. The candidate makes no identification of every mixed contact with an elementary contraction.

Try [the order-fourteen compound on First](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage5&group=5:14:3:1:1:2:3:5&step=7) and [the same contact on Last](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage5&group=5:14:3:1:1:2:3:5&schedule=last&step=10). Expand **What the fronts determine**. Compare [the order-104 double contact](https://knockout.lucakollmer.com/?view=knockout&algorithm=Stage5&group=7:104:2:4:1:5:8:62&step=7) at the point (2, 24, 4). Its two determining pairs each leave two full configurations. Stage 5 links can include a schedule and a step number. Opening the link computes that position from scratch.

**Strength history** starts at **Step 1**. Each subsequent move adds a row labelled **Step 2.1**, **Step 2.2** and so on, including exchanges. The last row shows current strengths. Inactive columns stay in place with a dash. Select a step to return to it. Blue shows the participating fronts and pairs recorded at that move. Orange marks a removed ray or long side. The two powers compared at a pivot can differ from the powers of a pair exposed by the cut.

The timeline stays beside the playback controls and moves below them on narrow screens. Expand **Shared powers** to see how to read the equations. In [this order-ten example](https://knockout.lucakollmer.com/?view=knockout&group=5%3A10%3A3%3A1%3A1%3A2%3A1%3A3), choose BPG1 and advance once on First. The cut compares D squared with D cubed. It uncovers a pair where both relations contain D squared. Each equation marks equal cost for two monomials with the same group character. The exponents in these labels stay fixed while strengths change.

**Carried powers** in the Stage 5 strength table shows what survives a cut. Each numbered circle appears on both rays of a comparison. The small powers below the strength show which original intervals still contain the ray after the checks. A dash means the numerical strength has gone. The powers under it can still take part in later checks. Select a ray cell to inspect the shared powers, opposite rays and carrying edge. Selecting a past cell leaves playback in place. Advancing follows the selected ray. Clear **Carried powers** to return to the compact numerical table.

Try [order five at Step 2.4](https://knockout.lucakollmer.com/?view=knockout&group=6:5:4:1:1:1:2:4&step=4) on First. Step 2.3 checks two pairs without recording a contact. Step 2.4 removes $E_1$. Its original relation $C^2=D$ can still be checked against $D_4$ and then $D_3$. The first contact revisits $(1,2,4)$ from Step 2.2. The second adds $(2,4,3)$. Select the $E_1$ cell and advance. Its $C^2$ remains through Step 2.4, and $D$ remains through Step 2.5. Both are gone by Step 2.6. The count of new points uses the plotted coordinates only in the display.

**How Knockout gets age** shows the two invariant exponent relations and the grading row in an integer basis, the invertible column operations and their result. The absolute value of the remaining free component of the grade is the age. The worker emits this quotient degree without constructing a meeting point or normal vector. The UI converts the result to a point only for drawing and inspection. The earlier A-set tabs have their own age displays.

To reproduce a known scheduling discrepancy, [open the order-five example](https://knockout.lucakollmer.com/?view=knockout&group=6%3A5%3A4%3A1%3A1%3A1%3A2%3A4). With BPG1, **First** ends with four distinct points. **Last** finds five. The missing pair D3 / E1 appears at Step 2.1 on Last. Its point is also present in the independent A-set construction. Stage 5 finds all five points on each of the four viewer schedules.

## A-set algorithm

The production algorithm is documented in [`docs/ASETS_ALGORITHM.md`](docs/ASETS_ALGORITHM.md).

The release implementation intentionally contains only mechanisms that survived correctness and same-machine performance testing. Rejected experiments such as eight-worker scheduling, larger cache chunks, incremental CSP domain bookkeeping, standalone weighted root splitting, and the geometry point-state cache are not part of the release runtime.

## Exactness gates

Group enumeration follows the settled global C-first convention. `tests/fixtures/current-universe-d3-12-r2-50.json` contains `(d,r)` row counts plus a global SHA-256 digest derived from the authoritative SQLite `groups` table. The test suite re-enumerates all 73,571 settled rows for `d=3..12`, `r=2..50`, checks every batch count, and requires the complete canonical row stream and ordering to match the authoritative digest.

The interactive A-set path has independent exactness checks. The optimized enumerator is compared with settled oracle data, frozen family digests, reference geometry, and deterministic partition-concatenation tests. In particular, concatenating worker partitions must reproduce the exact single-thread emission order.

## Development

```bash
npm install
npm run build
npm run dev
```

`npm run build` runs the test suite and TypeScript checking before Vite. On Cloudflare Workers Builds it also writes `/deployment.json` using Cloudflare's `WORKERS_CI_COMMIT_SHA`, branch and build UUID so an exact deployed commit can be verified after publication.

## Cloudflare

The Cloudflare Worker serves the SPA assets and the benchmark ingest/readback endpoints. `wrangler.jsonc` binds the shared `BENCHMARKS` KV namespace and enables immutable preview URLs for review builds.

Workers Builds use the repository's configured build/deploy commands. Production traffic is associated with `main`; non-main branches publish immutable review versions. GitHub Actions are not part of this project's validation/deployment workflow.
