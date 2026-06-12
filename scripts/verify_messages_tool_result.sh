#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:8000}"
MODEL="${MODEL:-qwen-local}"

curl -fsS "$BASE_URL/v1/messages" \
  -H 'Content-Type: application/json' \
  -H 'x-api-key: local-vllm' \
  -H 'anthropic-version: 2023-06-01' \
  -d @- <<JSON
{
  "model": "$MODEL",
  "max_tokens": 100,
  "messages": [
    {"role": "user", "content": "What is 2+2?"},
    {"role": "assistant", "content": [
      {"type": "text", "text": "Let me calculate that."},
      {"type": "tool_use", "id": "toolu_123", "name": "calculator", "input": {"expression": "2+2"}}
    ]},
    {"role": "user", "content": [
      {"type": "tool_result", "tool_use_id": "toolu_123", "content": "4"}
    ]},
    {"role": "assistant", "content": "The answer is 4."},
    {"role": "user", "content": "And what is 3+3? Answer briefly."}
  ]
}
JSON
