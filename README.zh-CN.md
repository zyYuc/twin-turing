<div align="center">
  <img src="assets/twin-turing-social-preview.png" alt="Twin Turing social preview" width="920" />

  <h1>Twin Turing</h1>

  <p>
    <strong>一套本地 Claude CLI 编码工作链：双 RTX 2080 Ti 22GB、patched vLLM 0.22.x、Qwen3.6/Qwopus AWQ、Headroom，以及高 prefix-cache 命中的连续工作流。</strong>
  </p>

  <p>
    <strong>简体中文</strong>
    ·
    <a href="README.md">English</a>
  </p>

  <p>
    <code>2 x RTX 2080 Ti 22GB</code>
    &nbsp;·&nbsp;
    <code>无 NVLink</code>
    &nbsp;·&nbsp;
    <code>patched vLLM 0.22.x</code>
    &nbsp;·&nbsp;
    <code>Claude CLI -> Headroom -> local vLLM</code>
  </p>
</div>

Twin Turing 是一套把 Claude CLI 接到本地 Qwen3.6/Qwopus 模型的生产力工作链。它主要解决四个实际痛点：Qwen 开思考模式后容易长思考甚至停不下来；Claude 风格的 `tool_use` / `tool_result` 和 Qwen 模板不兼容导致工具调用卡死；双 RTX 2080 Ti 22GB 无 NVLink 上 vLLM 需要仔细调参；Claude CLI 连续工作后上下文越来越长，本地模型 prefill 越来越慢。

这个项目不想宣称一组放之四海皆准的性能数字。它发布的是一套真实跑起来的源码、补丁、服务文件、启动参数、环境版本和 benchmark 证据，方便别人复现本地 coding-agent 工作链。

![Twin Turing architecture](assets/diagrams/twin-turing-architecture.png)

## 解决了什么

| 问题 | 解决方式 | 相关文件 |
|---|---|---|
| Qwen3.6 开思考模式后容易长时间停在 `<think>`，本地 Claude CLI 体感像卡住。 | vLLM patch 增加 `default_thinking_token_budget=4096`，服务端默认限制隐藏思考长度，让普通编码请求不会把整个输出预算都烧在思考里。 | [systemd service](systemd/qwen-vllm-qwopus-0221.service.example), [vLLM args](runtime/vllm-command.args), [patch notes](docs/patch-notes.md) |
| Claude CLI 的 `tool_use` / `tool_result` 历史和 Qwen chat template 不自然兼容，容易导致工具调用渲染错误或工作流卡死。 | 增强 Qwen3.6 Jinja 模板把 Claude 风格工具历史渲染成 Qwen 兼容 prompt，并强制 vLLM 使用 `--chat-template-content-format string`。 | [template](templates/qwen3.6-enhanced.jinja), [verify script](scripts/verify_messages_tool_result.sh), [configuration](docs/configuration.md) |
| 双 RTX 2080 Ti 22GB、无 NVLink 的机器上，默认 vLLM 参数对这个工作流不够快也不够稳。 | 真实运行配置使用 AWQ Marlin、TP2、FlashInfer `0.6.8.post1`、FlashQLA legacy GDN prefill、MTP K=3、O3/interactivity，以及 `max-num-batched-tokens=8192`。 | [runtime lock](runtime/reference-runtime-2026-06-13.json), [service](systemd/qwen-vllm-qwopus-0221.service.example), [patch](patches/vllm-0.22.1-sm75-qwopus.patch) |
| Claude CLI 连续工作时上下文越来越长，直接裸跑本地 vLLM 的 prefill 会越来越慢。 | Headroom 减少重复 prompt 负载并稳定前缀；vLLM prefix caching 复用重复前缀的 KV blocks，让连续编码回合吃到缓存收益。 | [Headroom evidence](docs/headroom-claude-cli.md), [benchmarks](benchmarks), [cache-loop diagram](assets/diagrams/headroom-prefix-cache-loop.png) |

## 一眼看懂

Twin Turing 面向一个本地编码用户的实际配置：

| 项目 | 值 |
|---|---|
| GPU | 2 x RTX 2080 Ti 22GB |
| 互联 | 无 NVLink / PHB |
| 模型 | Qwopus3.6-27B-v2-AWQ-4bit |
| 运行时 | patched vLLM 0.22.x |
| 工作链 | Claude CLI 经过 Headroom 到本地 vLLM |
| 主要 API | OpenAI-compatible 和 Anthropic-compatible routes |
| Chat template | 增强 Qwen3.6 Jinja template |
| 可观测性 | 可选本地 dashboard：`127.0.0.1:8088` |

这套栈重点服务本地编码工作：长会话、重复项目上下文、工具调用历史，以及能让人持续工作的延迟控制。

## 证据

| 信号 | 观测结果 | 证据 |
|---|---:|---|
| Headroom 现场 token 节省 | 2,475,443 tokens / 27.97% | [Headroom 证据](docs/headroom-claude-cli.md) |
| vLLM prefix-cache hit-token rate | 81.5% | [live metrics snapshot](benchmarks/2026-06-13-headroom-claude-cli-live/summary.json) |
| 真实 `claude -p --resume` 回合 | 58K -> 82K input tokens | [resume workflow](benchmarks/2026-06-13-real-claude-cli-resume-workflow/summary.json) |
| prefix-hit TTFT 提升 | 约 3x-10x | [benchmark notes](docs/benchmark.md) |
| 长上下文容量 smoke | 71,657 prompt tokens | [release evidence](benchmarks/2026-06-13-qwopus36-awq-release-evidence/summary.json) |
| 工作流录屏 | 36.88 秒屏幕录制 | [video asset](assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov) |

<p align="center">
  <a href="assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov">
    <img src="assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov.png" alt="Claude CLI running through Twin Turing" width="760" />
  </a>
</p>

## 为什么需要它

双 2080 Ti 仍然能干活，但 SM75 有几个明显限制：

- SM75 没有 FlashAttention 2。
- 这套配置不假设 NVLink。
- 长上下文 prefill 很贵。
- 新版 vLLM / FlashInfer 的一些路径更偏向新 GPU。
- Qwen3.x 风格 reasoning 可能在 `<think>...</think>` 里消耗过多 token。

Twin Turing 把 patched vLLM、SM75 稳定 kernel 路径、prefix caching、Headroom 压缩、增强 Jinja 模板和服务端 thinking budget 放在一起，目标是让本地 Claude CLI + Qwen 工作流真正能连续干活。

## Claude CLI 兼容性

Claude 风格工具调用历史和 Qwen 风格 chat template 并不天然兼容。Twin Turing 使用增强 Jinja chat template 作为桥接层，让 Claude CLI 风格消息、工具调用、工具结果和 Qwen3.6 reasoning tags 可以稳定渲染给模型。

这是这套栈最关键的部分之一：没有模板适配，本地模型即使速度够快，真实 Claude CLI 会话里也会很脆。

增强模板来源于 `allanchan339/vLLM-Qwen3-3.5-3.6-chat-template-fix`，该仓库 README 标注 MIT license；模板头部还引用了 `raydelossantos` 的 Hugging Face template。详见 [docs/references.md](docs/references.md)。

## 核心配置

| 组件 | 设置 | 说明 |
|---|---|---|
| 量化 | AWQ Marlin | AWQ 模型的主快速路径 |
| 并行 | Tensor parallel 2 | 两张 GPU 同时使用 |
| speculative decode | MTP K=3 greedy | 当前配置下测得最好的 decode 折中点 |
| GDN prefill | FlashQLA legacy | SM70/SM75 兼容路径 |
| Attention backend | FlashInfer | 固定在已验证版本 |
| FlashInfer | 0.6.8.post1 | 新版本可能在 SM75 prefill 失败 |
| Prefix cache | 开启 | 对 Claude CLI 重复上下文非常关键 |
| Chunked prefill | 开启 | 让长 prompt 更可控 |
| Compile mode | vLLM O3 | 配合 batch-token 设置使用 |
| `max-num-batched-tokens` | 8192 | 当前配置最关键的性能点 |
| `max-num-seqs` | 2 | 面向低并发本地工作流 |
| Chat template content | `string` | 避免工具调用历史渲染失败 |
| Thinking budget | 默认 4096 | 默认限制长思考 |

## 架构

Headroom 在请求到达 vLLM 前减少并稳定上下文。它有两层收益：发送给本地模型的 prompt token 更少；重复前缀更稳定，vLLM prefix cache 更容易命中。

![Headroom and vLLM prefix cache loop](assets/diagrams/headroom-prefix-cache-loop.png)

更多架构和请求流见 [docs/architecture.md](docs/architecture.md)。

## 当前结果

这些数字和环境强相关，应当看作参考数据，不是承诺。

| 指标 | 观测结果 | 说明 |
|---|---:|---|
| Decode throughput | 约 60-78 tok/s | 受 prompt 长度、cache 状态、输出长度影响 |
| vLLM 0.22.x vs 0.21.x | 大致持平 | 测试路径下没有明显 decode 回退 |
| Prefix-cache TTFT 提升 | 约 3x-10x | 取决于重复前缀长度 |
| Headroom 现场 token 节省 | 2,475,443 tokens / 27.97% | 311 个真实 Claude CLI 请求，脱敏聚合 |
| vLLM prefix-cache 命中率 | 81.5% token hit rate | Headroom + Claude CLI 工作流中的现场 vLLM metrics |
| 真实 `claude -p --resume` 工作流 | 58K -> 82K input-token turns 成功 | 3 个 resumed CLI 回合，窗口内 Headroom 节省 13,941 tokens |
| Claude CLI 工作录屏 | 36.88 秒 | 证明本地栈可以支撑交互式编码循环 |
| 双请求标准 synthetic 并发 | passed | `max-num-seqs=2`，每个请求约 3,949 prompt tokens |
| 64K-target synthetic 长上下文 | passed | tokenized 到 71,657 prompt tokens，HTTP 200，无 OOM |
| MTP acceptance | 约 70-75% | K=3 greedy |

Benchmark 结构和原始结果见 [docs/benchmark.md](docs/benchmark.md)。
Claude CLI + Headroom 证据见 [docs/headroom-claude-cli.md](docs/headroom-claude-cli.md)。
录屏证据见 [assets/evidence/](assets/evidence)。

## 快速开始

优先看真实源码、补丁、服务和运行文件：

| 文件 | 用途 |
|---|---|
| [runtime/reference-runtime-2026-06-13.json](runtime/reference-runtime-2026-06-13.json) | 真实机器和运行版本的脱敏快照 |
| [runtime/vllm-command.args](runtime/vllm-command.args) | 真实 vLLM 启动参数，只替换了本地路径 |
| [runtime/vllm-env.example](runtime/vllm-env.example) | 真实 vLLM 环境变量，已脱敏 |
| [runtime/python-packages.lock](runtime/python-packages.lock) | 真实 vLLM virtualenv 的关键 Python 包版本 |
| [systemd/qwen-vllm-qwopus-0221.service.example](systemd/qwen-vllm-qwopus-0221.service.example) | 完整参数的 public-safe systemd 示例 |
| [patches/vllm-0.22.1-sm75-qwopus.patch](patches/vllm-0.22.1-sm75-qwopus.patch) | 针对 `v0.22.1` 导出的 vLLM patch |
| [templates/qwen3.6-enhanced.jinja](templates/qwen3.6-enhanced.jinja) | Claude/tool-use 兼容用增强 Qwen3.6 template |
| [monitor/](monitor) | 本地 vLLM 可观测 dashboard 源码 |
| [scripts/collect_runtime_facts.sh](scripts/collect_runtime_facts.sh) | 在另一台 Linux 主机采集同类运行信息 |
| [docs/setup.md](docs/setup.md) | 硬件、Python、CUDA、vLLM、FlashInfer、FlashQLA、systemd、Headroom、Claude CLI 复现路径 |
| [docs/configuration.md](docs/configuration.md) | 参数逐项解释 |
| [docs/architecture.md](docs/architecture.md) | 系统图、请求流、分层责任 |
| [docs/runbook.md](docs/runbook.md) | 启动、日志验证、API smoke test、Headroom/Claude 检查、benchmark、回滚 |
| [docs/benchmark.md](docs/benchmark.md) | A/B benchmark、prefix-cache 证据、并发证据、64K-target 长上下文证据 |
| [docs/headroom-claude-cli.md](docs/headroom-claude-cli.md) | Claude CLI + Headroom + vLLM prefix-cache 证据 |
| [docs/monitoring-dashboard.md](docs/monitoring-dashboard.md) | 8088 dashboard 的数据源、设置和安全说明 |
| [docs/patch-notes.md](docs/patch-notes.md) | Patch 分组和兼容说明 |
| [configs/](configs) | Claude CLI 和 Headroom 的 public-safe 环境变量示例 |
| [scripts/](scripts) | 健康检查和 tool-result 验证脚本 |
| [docs/troubleshooting.md](docs/troubleshooting.md) | 已知问题和诊断说明 |
| [docs/gemini-image-prompts.md](docs/gemini-image-prompts.md) | 项目视觉图提示词 |

不要盲目复制示例。路径、模型名、端口和 API key 都是占位符。

## 需要验证什么

复现后，先从日志和 API 行为确认这些快路径：

| 检查项 | 期望 |
|---|---|
| vLLM runtime | 来自 SM75/Qwopus patch series 的 patched vLLM 0.22.x |
| Quantization | `awq_marlin` |
| Tensor parallel | 可见 GPU 为 2 |
| MTP | `num_speculative_tokens=3` |
| GDN prefill | `flashqla_legacy` |
| FlashInfer | `flashinfer-python==0.6.8.post1` |
| Prefix cache | 开启，并且重复 prompt 可测 |
| Chunked prefill | 开启 |
| Chat content format | 强制 `string` |
| Thinking budget | 默认 `4096`，除非主动修改 |
| Tool history | `/v1/messages` 带 `tool_use` / `tool_result` 返回 HTTP 200 |

## 已知限制

- 这是 patched vLLM 0.22.x 配置，不是纯 upstream vLLM。
- 调优目标是 SM75/Turing 和这类模型。
- Ampere、Ada、Hopper 或其他量化格式不一定适用这些参数。
- TurboQuant long-context 路径在这套 SM75 配置上还不是生产路径。
- 系统面向单个本地用户和低并发，不是公网多租户服务方案。
- 增强 Jinja template 已在 [docs/references.md](docs/references.md) 标注来源；未来 release 前仍建议重新检查上游许可证说明。

## 致谢

Twin Turing 的 2080 Ti / vLLM 调优很大程度参考了 [weicj/vLLM-2080Ti-Definitive](https://github.com/weicj/vLLM-2080Ti-Definitive)，这是一个面向双 RTX 2080 Ti / SM75 vLLM runtime 的 Apache-2.0 项目。

Twin Turing 不是 vLLM、Anthropic、Claude CLI、Headroom、FlashInfer 或 Qwen/Qwopus 的官方 release 或支持渠道。这里的示例和 patch 是本地实验工程记录；实际结果受 GPU 显存改装、驱动、CUDA、PyTorch、vLLM、模型权重、散热、供电、PCIe/NVLink 拓扑影响。

参考和 attribution 见 [docs/references.md](docs/references.md)。
