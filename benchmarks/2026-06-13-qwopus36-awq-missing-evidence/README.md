# Missing Evidence Run: Concurrency and Synthetic Long Context

This run fills two release-plan gaps with sanitized smoke evidence.

## Results

| Scenario | Result | Notes |
|---|---|---|
| concurrency_2_smoke | passed | Two concurrent chat-completion requests returned HTTP 200 in about 1.89s wall time. |
| long_context_synthetic_50k_tokens | passed | Synthetic prompt of 50,645 prompt tokens returned HTTP 200 in about 50.6s. |

## Boundary

This is not a full 60K/64K acceptance benchmark. It is a publishable smoke artifact showing that the release configuration handles a 50K synthetic prompt and a two-request concurrency smoke without OOM or service failure.

The responses used short `max_tokens` and ended with `finish_reason=length` while still in reasoning. Treat this as stability evidence, not quality evidence.
