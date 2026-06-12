# Benchmark Artifacts

This directory is for sanitized benchmark artifacts that support the Twin Turing technical evidence page. Keep artifacts small, machine-readable, and safe to publish.

## Suggested Layout

Use dated run directories:

```text
benchmarks/
  2026-06-12-qwopus36-awq-smoke/
    summary.json
    requests.jsonl
    README.md
```

Recommended files:

| File | Purpose |
|---|---|
| `summary.json` | Run-level environment, serving configuration, workload shape, and aggregate metrics. |
| `requests.jsonl` | One sanitized per-request record per line. |
| `README.md` | Short human-readable note for what was run, what passed, and what remains uncertain. |

## Do Not Commit Private Logs

Do not commit raw service logs, shell history, private prompts, API keys, usernames, internal hostnames, public tunnel secrets, local absolute model paths, or full request/response payloads.

If a log is needed as evidence, extract only the minimal sanitized fields needed for the schema in `docs/benchmark.md`.

## Artifact Requirements

- Use stable `run_id` values that include the date, model family, workload, and an incrementing suffix.
- Record UTC timestamps in raw files.
- Include the exact vLLM runtime version, source commit, model family, quantization, tensor parallelism, prefix-cache state, concurrency, prompt tokens, output tokens, TTFT, prefill throughput, decode throughput, total latency, finish reason, and error state.
- Mark reruns clearly instead of overwriting prior artifacts.
- Keep pending release evidence separate from measured acceptance evidence until the run has been reviewed.

## Publication Boundary

Artifacts in this directory should be safe for release review. If an artifact cannot be safely shared outside the local environment, keep it out of git and summarize it in a sanitized `summary.json` instead.
