# Moderation Compass replication package

**From Audience Responses to Teaching Decisions: The Moderation Compass in arsnova.eu**

Klaus Quibeldey-Cirkel · IU International University · EAET 2027

[Download the standalone ZIP](./EAET-2027-Replication.zip?raw=true) · [Read the methods and source notes](./README.txt) · [Inspect all 18 results](./results.csv)

This package reproduces the rule checks in Sections V and VII and the numerical examples in Sections III and IV. All responses and votes are synthetic. The checks establish how the rules select a source. They provide no evidence about teaching effectiveness or learning outcomes.

## Run the checks

Extract the ZIP and open a terminal in the directory containing [check.mjs](./check.mjs). Use Node.js 24. No package installation, network connection or application server is required.

```sh
node check.mjs > reproduced.csv
diff -u results.csv reproduced.csv
```

A successful run produces 18 data rows and a header. The comparison should print nothing. The script stops at the first failed assertion.

| Rows | Comparison |
| --- | --- |
| 1–4 | Confidence and question wording, Table V |
| 5–12 | Priority with and without a linked objective, Table VI |
| 13–14 | Confident errors split between two incorrect options |
| 15–16 | Classes A and B without the objective link |
| 17–18 | Topical relevance of the question attracting divided votes |

The [inputs](./inputs.json) and [source extracts](./source) reproduce the relevant decisions from [arsnova.eu 1.5.0](https://github.com/kqc-real/arsnova.eu/tree/bfc3a371f756578c1693480606809078f1be1a94). The offline test uses placeholders for unrelated wall questions and omits the word cloud, network and interface rendering.

## Archive integrity

SHA-256 of `EAET-2027-Replication.zip`

```text
34d13b188a640183aa61d2442b52a6a09e4d49c7e2da4576ccec8c9ee8fb1f72
```

[MIT licence](./LICENSE)
