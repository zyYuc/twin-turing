# Patch Notes

Twin Turing uses a patched vLLM 0.22.x tree. It is not a pure upstream vLLM release.

## Runtime Identity

| Field | Value |
|---|---|
| Runtime version string | 0.22.2.dev1+g976d8eafe |
| Source branch | sm75-qwopus-patches |
| Source HEAD | a82b4d697 |
| Upstream base | v0.22.1 |
| Exported patch | `patches/vllm-0.22.1-sm75-qwopus.patch` |
| Upstream base commit | 0decac0d9 |
| Local range | v0.22.1..a82b4d697 |
| Export command | `git format-patch --stdout v0.22.1..HEAD` |

For every public patch series, record the upstream base commit, local commit range, patch generation command, and date. This makes the diff reviewable against the correct vLLM tree and avoids implying that local behavior is upstream vLLM behavior.

## Patch Groups

### P0: SM75 / Qwopus Runtime

- Add `VLLM_QWOPUS_MTP_BF16_DRAFT`.
- Add `VLLM_SM75_SPEC_SYNC_MODE`.
- Load Qwopus MTP draft weights without target AWQ quantization when requested.
- Add FlashQLA legacy GDN prefill backend.
- Add SM75 speculative-sync control.

### MTP Draft Fix

- Add `override_quant_config` support to `Qwen3_5DecoderLayer`.
- Use a sentinel default so explicit `None` can mean "disable quantization for this draft layer".

### P1: TurboQuant SM75 Experiments

- Add SM75 guard for FlashAttention 2 paths.
- Add SDPA fallback and workspace pre-allocation.
- Current status: useful as a code experiment, not enabled in production for long-context serving.

### P2: Thinking Budget

- Add `default_thinking_token_budget` to reasoning config.
- Inject the server-side default when a request does not provide its own budget.
- Current service default: `4096`.

## Important Service Argument

`--chat-template-content-format string` is required for the current Qwen3.6 chat template and Anthropic-style tool-use histories. Without it, vLLM 0.22.x can auto-detect the template as OpenAI content format and fail on tool-result history.

## Enhanced Jinja Template

The enhanced Qwen3.6 Jinja template is part of the production workflow because it helps bridge Claude-style messages and Qwen-style prompt rendering. The checked-in template is sourced from `allanchan339/vLLM-Qwen3-3.5-3.6-chat-template-fix`, file `chat-template/qwen3.6-enhanced.jinja`; that repository README states `License MIT`. The template header also references the related Hugging Face template by `raydelossantos`.

## Release Compliance Checklist

- Confirm all patch files preserve applicable Apache-2.0 license headers, copyright notices, NOTICE content, and local modification notes.
- Include the Apache-2.0 license text when redistributing Apache-2.0-derived patches or files.
- Keep third-party names and model references as compatibility notes only, not endorsement or redistribution permission statements.
- Review exported patches for private paths, credentials, model files, and machine-specific artifacts.
