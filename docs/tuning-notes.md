# Tuning Notes

These notes describe what mattered on the tested dual RTX 2080 Ti 22GB setup.

## Settings That Stayed

| Setting | Result |
|---|---|
| MTP K=3 greedy | Best measured decode tradeoff |
| `max-num-batched-tokens=8192` | Critical for the fast compiled path |
| AWQ Marlin | Main quantized linear path |
| FlashQLA legacy | Required for the SM75-compatible GDN prefill path |
| FlashInfer 0.6.8.post1 | Stable on SM75 for this workload |
| Prefix caching | Large TTFT gain for repeated Claude CLI context |
| `chat-template-content-format=string` | Fixes tool-use history rendering failures |
| `default_thinking_token_budget=4096` | Caps runaway Qwen3.6 reasoning |

## Settings That Did Not Win

| Attempt | Outcome |
|---|---|
| MTP K=2 | Slower than K=3 |
| MTP K=4 | More verification overhead, slower on SM75 |
| probabilistic draft sampling | No stable improvement over greedy |
| synthetic rejection sampling | Slower |
| HND KV layout | Lower memory, but much slower and hurt prefix caching |
| `max-num-batched-tokens=4096` or `10240` | Decode throughput dropped sharply |
| INT8 KV cache | Slower on this setup |
| TurboQuant KV cache | Not production-ready for long context on SM75 |
| FlashInfer 0.6.11.post2 | SM75 prefill failure in this environment |

## Practical Reading

This setup is bandwidth- and kernel-limited. The fastest configuration was not the newest option in every category. It was the combination that stayed on SM75-compatible kernels while keeping the compiled decode path hot.
