# Gemini Image Prompts

Use these prompts to generate project visuals. After selecting an image, save it under `assets/` and reference it from `README.md`.

## Social Preview / GitHub Card

```text
Create a polished 16:9 technical project cover image for an open-source GitHub repository named "Twin Turing".

Concept:
- A practical local AI coding workstation built from two RTX 2080 Ti 22GB cards.
- The workflow connects Claude CLI, Headroom compression, patched vLLM 0.22.x, and Qwen3.6/Qwopus AWQ.
- The tone should be engineering-focused, credible, and calm, not futuristic hype.

Visual composition:
- Wide 1200x630 social preview layout.
- Dark workstation/server-lab background with two visible GPU cards or two abstract PCIe accelerator boards.
- Clean overlay diagram showing: Claude CLI -> Headroom -> vLLM -> Qwen3.6 -> dual 2080 Ti.
- Include small technical labels: "SM75", "AWQ Marlin", "MTP K=3", "Prefix Cache", "Thinking Budget".
- The title text must read exactly: Twin Turing
- Subtitle text: Local Claude CLI stack for dual RTX 2080 Ti

Style:
- Realistic technical illustration mixed with clean interface-diagram overlay.
- Sharp, readable, high contrast.
- No mascots, no robots, no glowing brain, no sci-fi fantasy.
- Avoid random unreadable text, fake brand logos, watermarks, and exaggerated neon.
```

## Architecture Diagram Hero

```text
Create a clean technical architecture illustration for a GitHub README.

Subject:
- Local coding-agent inference stack.
- Components: Claude CLI, Headroom, vLLM 0.22.x patched, Qwen3.6/Qwopus AWQ, two RTX 2080 Ti 22GB GPUs.

Layout:
- Left-to-right pipeline diagram.
- Show Headroom reducing context length and stabilizing prefixes.
- Show vLLM prefix cache and MTP speculative decoding as internal modules.
- Show enhanced Jinja template translating Claude-style tool_use/tool_result messages into Qwen-compatible prompt format.
- Show thinking budget limiting long <think> reasoning.

Style:
- Minimal, precise, white or dark background, publication-quality technical diagram.
- Use readable labels, simple arrows, and restrained colors.
- No marketing copy, no mascots, no fake UI screenshots.
```

## Benchmark Visual

```text
Create a benchmark summary graphic for an open-source README.

Data to visualize:
- Decode throughput: about 60-78 tokens/sec.
- vLLM 0.22.x patched vs 0.21.0: decode roughly flat.
- Prefix cache improves TTFT about 3x to 10x on repeated prompts.
- Hardware: 2 x RTX 2080 Ti 22GB, no NVLink.

Style:
- Clean engineering report visual.
- Use simple bar charts or cards.
- Title: Twin Turing Benchmark Notes
- Make clear that results are environment-specific.
- Avoid hype wording and avoid unsupported claims.
```
