# Patches

This directory is reserved for exported patch files.

The first public version should include a reviewed patch series or clear instructions for reproducing the local `sm75-qwopus-patches` branch. Do not include private paths, model files, credentials, or machine-specific cache artifacts.

## Required Metadata

Each exported patch series should include:

- Upstream project URL and license.
- Exact upstream base commit, branch, or tag.
- Local branch and commit range used to generate the patch.
- Patch generation command and date.
- Short purpose statement and affected subsystem.
- Modification summary for Apache-2.0 notice compliance.

Suggested patch header:

```text
Upstream: https://github.com/vllm-project/vllm
Upstream-License: Apache-2.0
Upstream-Base-Tag: v0.22.1
Upstream-Base-Commit: 0decac0d9
Local-Branch: sm75-qwopus-patches
Local-Range: v0.22.1..a82b4d697
Generated-By: git format-patch --stdout v0.22.1..HEAD
Generated-Date: 2026-06-13
Purpose: SM75/Qwopus compatibility and local workflow patches for patched vLLM 0.22.x.
Modifications: env flags, FlashQLA legacy GDN backend, Qwopus MTP BF16 draft loading, SM75 spec sync control, TurboQuant SM75 fallback experiments, and default thinking-token budget.
```

## Compliance Notes

Apache-2.0-derived patches must keep applicable upstream copyright, license, NOTICE, and modification notices. A patch release should include or point to the Apache-2.0 license text and must not imply that Twin Turing patches are upstream vLLM behavior.

Do not publish the enhanced Qwen3.6 Jinja template, derived snippets, or detailed adaptation diff here until its source project, author, license, and redistribution terms are confirmed.
