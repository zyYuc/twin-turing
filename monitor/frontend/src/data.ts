/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ModelConfig, ServerLog } from './types';

// Model list is now fetched dynamically from the backend via statusToSnapshot.
// No longer hardcoded - the activeModel comes from the live vLLM instance.

export const INITIAL_LOGS: ServerLog[] = [
  {
    id: 'log-1',
    timestamp: '10:42:01',
    type: 'info',
    message: 'vllm.engine: Model loaded successfully.',
    source: 'engine',
  },
  {
    id: 'log-2',
    timestamp: '10:42:05',
    type: 'info',
    message: 'INFO: Starting API server on port 8000',
    source: 'api',
  },
  {
    id: 'log-3',
    timestamp: '10:43:12',
    type: 'info',
    message: 'INFO: 127.0.0.1:54321 - "POST /v1/completions HTTP/1.1" 200',
    source: 'api',
  },
  {
    id: 'log-4',
    timestamp: '10:43:12',
    type: 'info',
    message: 'vllm.metrics: GPU 0 temp spike detected (70C+).',
    source: 'metrics',
  },
  {
    id: 'log-5',
    timestamp: '10:43:15',
    type: 'info',
    message: 'INFO: 127.0.0.1:54322 - "POST /v1/completions HTTP/1.1" 200',
    source: 'api',
  },
  {
    id: 'log-6',
    timestamp: '10:43:18',
    type: 'info',
    message: 'INFO: 127.0.0.1:54324 - "GET /metrics HTTP/1.1" 200',
    source: 'api',
  },
  {
    id: 'log-7',
    timestamp: '10:43:22',
    type: 'info',
    message: 'INFO: 127.0.0.1:54326 - "POST /v1/completions HTTP/1.1" 200',
    source: 'api',
  },
  {
    id: 'log-8',
    timestamp: '10:43:25',
    type: 'warn',
    message: 'WARN: High KV cache utilization on GPU 0 (85%).',
    source: 'metrics',
  },
];

export const INITIAL_TELEM_POINTS: Array<{ time: string; value: number }> = [
  { time: '10:30', value: 35 },
  { time: '10:32', value: 42 },
  { time: '10:34', value: 68 },
  { time: '10:36', value: 72 },
  { time: '10:38', value: 85 },
  { time: '10:40', value: 92 },
  { time: '10:42', value: 98 },
];
