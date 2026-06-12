# Release Plan

This is the working plan for preparing Twin Turing for GitHub.

## Phase 1: Project Shape

- Pick repository name and positioning.
- Create README, docs, configs, scripts, systemd examples, and patch placeholder.
- Use Apache-2.0 and add NOTICE for attribution.
- Remove private IPs, passwords, hostnames, API keys, and local-only paths.

## Phase 2: Technical Evidence

- Export exact vLLM patch series from the local `sm75-qwopus-patches` branch.
- Record upstream base commit/tag.
- Add benchmark raw JSON or CSV files.
- Add 60K/64K long-context benchmark result.
- Add formal concurrency benchmark for `max-num-seqs=2`.
- Add rollback drill notes.
- Identify and credit the enhanced Jinja chat-template source project.
- Confirm the enhanced Jinja source license before publishing adapted template contents.

## Phase 3: Reproducibility

- Convert the systemd unit into a fully parameterized example.
- Add setup notes for Python, CUDA, PyTorch, vLLM build, FlashInfer pinning, and FlashQLA.
- Add verification scripts for `/health`, `/v1/models`, `/v1/chat/completions`, and `/v1/messages` with tool-use history.
- Document expected startup log lines for each fast path.
- Add the optional monitoring dashboard source, setup notes, systemd example,
  data-source map, and local-only security defaults.

## Phase 4: Narrative Polish

- Keep the tone factual and engineering-focused.
- Explain why each winning parameter stayed.
- Clearly list failed or worse tuning attempts.
- Separate measured results from speculation.
- Credit upstream and related projects.

## Phase 5: Publish Review

- Run sensitive-info scan.
- Check links.
- Confirm licenses and third-party notices.
- Confirm enhanced Jinja template license and attribution.
- Confirm model weights and private logs are not included.
- Confirm the monitoring dashboard defaults to `127.0.0.1:8088`.
- Confirm dashboard reload is disabled by default and contains no hardcoded sudo password.
- Confirm screenshots and dashboard examples do not expose private IPs, hostnames, usernames, model paths, prompts, responses, or raw logs.
- Confirm video evidence is intentionally included, under GitHub's file-size limit, and free of credentials, private IPs, API keys, or sensitive prompts.
- Run `npm run lint` and `npm run build` in `monitor/frontend`.
- Tag an initial release only after patches and benchmark artifacts are reviewed.
