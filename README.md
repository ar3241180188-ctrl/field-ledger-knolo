# Field Ledger · Does that zero count?

A field worker records four flower visits in 30 minutes. The next half-hour row has an empty count. With that row unresolved the complete-record rate is **8 visits/hour**. If the observer confirms a zero, the rate falls to **4 visits/hour**. If the visit was cancelled, no minutes were observed. The distinction changes the denominator.

Field Ledger pairs a small CSV audit with a Knolo V5 image of eight original decision rules. [The example ledger](proof/ledger.json) ties each decision to the rule retrieved and its portable receipt. All observations are synthetic. No field data enter the image or the search terms.

## Try the audit

With Node.js 22 or 24, from the repository root, no dependencies required for these commands.

```sh
node --test test.mjs
node audit.mjs sample.csv
```

Expect 11 rows. Three complete records contribute 6 events in 90 minutes, or 4 per hour. Two rows are kept separately. Six require review. **Try changing SW-04's empty count to 0 in a copy.** The denominator becomes 120 minutes, and the rate becomes 3 per hour. Keep the input file private. The local JSON report includes your identifiers.

| Decision | Treatment in this example protocol |
| --- | --- |
| [DUPLICATE](rules/duplicate.md) | Hold every member of a repeated nonempty key, including identical copies. |
| [INVALID](rules/invalid.md) | Check the identifier, status and numeric syntax. |
| [CONFLICT](rules/conflict.md) | Resolve incompatible status, duration and tally. |
| [SKIPPED](rules/skipped.md) | Keep a missed visit in the schedule. |
| [PARTIAL](rules/partial.md) | Retain interrupted watches separately. |
| [MISSING](rules/missing.md) | Recover a missing count before using the watch. |
| [ZERO](rules/zero.md) | Include all observed minutes and zero events. |
| [COUNT](rules/count.md) | Include minutes and events together. |

Use UTF-8 with the header `id,status,minutes,events`. A row is one scheduled watch. IDs are case-sensitive and trimmed. Label each row `complete`, `partial` or `skipped`. The first applicable decision in the table wins. Import limits are 10,000 rows, 512 characters per field and four million characters per file.

Use comparable watches and a single event definition. The pooled descriptive rate is undefined without eligible time. Excluding partial or unresolved watches can bias the estimate. A visit count cannot tell how many distinct animals were present. Check field notes before changing any data.

## Verify the knowledge pack

Install the pinned dependencies once using pnpm 11. Verification then runs locally without a service or model. Tested with Node 24 and pnpm 11.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node verify.mjs --build
```

The command rebuilds the image with knolo-box using only [rules/](rules/), checks the exported bytes, then mounts the shipped image via @knolo/mcp over stdio. It checks each live result against the rule text and the object in the recorded receipt. It runs receipt verify and cite against all eight portable bundles, checks an unrelated query returns no hits, and compares the resulting row map to the example ledger.

Run `node verify.mjs` to skip the rebuild. Each run writes local config and audit files in an ignored .review-* directory. Only `node verify.mjs --record` replaces the tracked proof files with newly exported receipts from the synthetic demo. IDs and times can differ between runs.

### Inspect the zero query

```sh
pnpm exec knolo receipt verify proof/zero.json --pack pack/files.v5
pnpm exec knolo receipt cite proof/zero.json --pack pack/files.v5
```

[Recorded output](proof/zero.output.json) · [Policy](pack/policy.json) · [Pin](pack/pin.json)

```
sha256     3f4bd2b21d2e5eddbbd42bb13047e4d3df8a15944bc266aeb6abf280cab9f93d
stateRoot  sha256-77509675c6ceae00818961d8ce91cf32cffa407a2dce77fb891a39d23f102944
```

A receipt verifies the integrity and replay of a rule query. It cannot certify field observations or establish that this protocol is right for your study. The JavaScript classifier makes the data decisions. The tests and the readable rules make that logic open to inspection.

## Provenance

Original example, rules, software and test data produced and tested by Codex, an AI coding agent, for the [Knolo challenge](https://github.com/HiveForensics-AI/knolo-core/issues/294), Lane 3. Licensed under [Apache-2.0](LICENSE). Dependencies retain their own licenses.
