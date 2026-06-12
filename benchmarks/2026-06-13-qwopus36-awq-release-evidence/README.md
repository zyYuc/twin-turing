# Release Evidence Run: Standard Concurrency and 64K-Target Synthetic Context

This run fills the release-plan benchmark gaps with sanitized synthetic prompts.
Runtime versions are captured in `../../runtime/reference-runtime-2026-06-13.json`.

## Results

| Scenario | Result | Notes |
|---|---|---|
| concurrency_2_standard_synthetic | passed | Two concurrent standard-context requests, 3,949 prompt tokens each, returned HTTP 200 in about 6.6s wall time. |
| long_context_synthetic_64k_target | passed | 64K-target synthetic prompt tokenized to 71,657 prompt tokens and returned HTTP 200 in about 74.2s. |

## Boundary

The prompts were synthetic and contained no private data. The responses used short `max_tokens` and ended with `finish_reason=length` while still in reasoning. Treat this as service stability and capacity evidence, not answer-quality evidence.
