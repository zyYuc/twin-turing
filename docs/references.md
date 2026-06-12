# References

## Upstream and Related Work

- [weicj/vLLM-2080Ti-Definitive](https://github.com/weicj/vLLM-2080Ti-Definitive) - important reference for vLLM tuning on RTX 2080 Ti / SM75-class hardware. The project is published under Apache-2.0.
- [vLLM](https://github.com/vllm-project/vllm) - serving engine used by this stack.
- [FlashInfer](https://github.com/flashinfer-ai/flashinfer) - attention and sampling backend used in the tested runtime.
- [allanchan339/vLLM-Qwen3-3.5-3.6-chat-template-fix](https://github.com/allanchan339/vLLM-Qwen3-3.5-3.6-chat-template-fix) - source for `chat-template/qwen3.6-enhanced.jinja`; upstream README states `License MIT`.
- [raydelossantos/Qwen3.5-40B-Claude-4.6-Opus-Deckard-Heretic-GPTQ-Int4](https://huggingface.co/raydelossantos/Qwen3.5-40B-Claude-4.6-Opus-Deckard-Heretic-GPTQ-Int4/blob/main/chat_template.jinja) - template reference cited by the enhanced Jinja header.

## Attribution Note

Twin Turing's 2080 Ti speed-tuning work was heavily informed by `weicj/vLLM-2080Ti-Definitive`. This repository documents a separate local workflow built around no-NVLink dual 2080 Ti cards, patched vLLM 0.22.x, Qwen3.6/Qwopus AWQ, Headroom, Claude CLI, and thinking-budget control.

The enhanced Jinja chat template is a separate compatibility piece for bridging Claude-style tool-use conversations and Qwen3.6 template expectations. The checked-in `templates/qwen3.6-enhanced.jinja` matches the GitHub source above except for a trailing newline normalization.

## Patch Redistribution Notes

Patch files derived from Apache-2.0 projects may be redistributed under Apache-2.0-compatible terms, but each release must keep the upstream license text, preserve required copyright and NOTICE content, and clearly mark local modifications. Record the upstream project, branch or tag, exact base commit, patch generation command, and review date beside each exported patch series.

Recommended patch file header fields:

- Upstream project URL.
- Upstream base commit.
- Local branch and commit range.
- Purpose and affected subsystem.
- License: Apache-2.0, unless a reviewed dependency requires otherwise.
- Modification summary and author/date.

The enhanced Qwen3.6 Jinja template is included with upstream attribution. Re-check the upstream repository before future releases in case its license notice changes.

## Disclaimers

- vLLM patch files in this repository should be treated as experimental integration notes unless explicitly packaged and tested.
- Twin Turing's vLLM patches are local modifications, not upstream vLLM behavior.
- Third-party project names, URLs, and compatibility notes are provided for attribution and interoperability context only; they do not imply endorsement, support, or redistribution permission.
- Model weights are not included.
- Model names in this repository are compatibility notes, not redistribution permissions or endorsements.
- The enhanced Jinja template source is credited above; model weights are still not included.
- Claude CLI is a separate tool and is not bundled here.
- Claude CLI references are workflow examples only, not an official Anthropic integration.
- Headroom is a separate tool and is not bundled here.
- Benchmark numbers are hardware-, driver-, model-, and prompt-shape-dependent.

## License Notes

Twin Turing uses Apache-2.0 to stay aligned with vLLM and the referenced 2080 Ti tuning work. If patch files include or modify upstream source code, keep the upstream copyright, license headers, and modification notices.

Apache-2.0 compliance review is required before publishing any patch archive, generated diff, or vendored file copied from a third-party project.
