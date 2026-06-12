#!/usr/bin/env python3
from __future__ import annotations
import json, os, re, subprocess, time, urllib.request
from datetime import datetime, timezone
from pathlib import Path

HEADROOM='http://127.0.0.1:8787'
VLLM_METRICS_URL=os.environ.get('VLLM_METRICS_URL','http://127.0.0.1:8000/metrics')
SESSION='66ce3e5f-05ee-4afd-9e8d-78ca524eb701'
OUT=Path('benchmarks/2026-06-13-real-claude-cli-resume-workflow')
PROMPTS=[
 'Continue. Read docs/headroom-claude-cli.md and README.md; return three concise bullets about why Headroom plus vLLM prefix cache matters. Do not edit files.',
 'Continue. Read docs/configuration.md; return three concise bullets about parameters that must not be changed casually. Do not edit files.',
 'Continue. Read docs/runbook.md; return three concise bullets about verification steps for a reproduced setup. Do not edit files.'
]

def hj():
 s=json.load(urllib.request.urlopen(HEADROOM+'/stats', timeout=8))
 return {'api_requests':s['summary']['api_requests'],'requests_compressed':s['summary']['compression']['requests_compressed'],'input_tokens_after_compression':s['tokens']['input'],'total_tokens_before_compression':s['tokens']['proxy_total_before_compression'],'tokens_saved':s['tokens']['saved'],'active_savings_percent':s['tokens']['active_savings_percent'],'failed_requests':s['requests']['failed'],'cache_bust_count':s['prefix_cache']['compression_vs_cache']['cache_bust_count'],'average_overhead_ms':s['overhead']['average_ms']}

def vm():
 try:
  text=urllib.request.urlopen(VLLM_METRICS_URL, timeout=5).read().decode()
 except Exception:
  text=''
 def val(n):
  m=re.search(r'^'+re.escape(n)+r'\{[^\n]*\} ([0-9.eE+-]+)', text, re.M)
  return float(m.group(1)) if m else None
 return {'prefix_cache_queries_total':val('vllm:prefix_cache_queries_total'),'prefix_cache_hits_total':val('vllm:prefix_cache_hits_total'),'spec_draft_tokens_total':val('vllm:spec_decode_num_draft_tokens_total'),'spec_accepted_tokens_total':val('vllm:spec_decode_num_accepted_tokens_total'),'kv_cache_usage_perc':val('vllm:kv_cache_usage_perc'),'num_requests_running':val('vllm:num_requests_running'),'num_requests_waiting':val('vllm:num_requests_waiting')}

def delta(a,b,k):
 return None if a.get(k) is None or b.get(k) is None else a[k]-b[k]

def run(prompt,i):
 env=os.environ.copy(); env.update({'ANTHROPIC_BASE_URL':HEADROOM,'ANTHROPIC_MODEL':'qwen-local','ANTHROPIC_API_KEY':'local-vllm'})
 cmd=['claude','-p',prompt,'--resume',SESSION,'--model','qwen-local','--output-format','json','--allowed-tools','Read,Grep,Glob,LS','--permission-mode','dontAsk']
 t=time.perf_counter(); p=subprocess.run(cmd,cwd='.',env=env,text=True,capture_output=True,timeout=300); elapsed=time.perf_counter()-t
 parsed=None
 if p.stdout.strip():
  try: parsed=json.loads(p.stdout)
  except Exception: pass
 return {'turn':i,'returncode':p.returncode,'elapsed_s':elapsed,'stdout_chars':len(p.stdout),'stderr_chars':len(p.stderr),'duration_ms':parsed.get('duration_ms') if isinstance(parsed,dict) else None,'ttft_ms':parsed.get('ttft_ms') if isinstance(parsed,dict) else None,'num_turns':parsed.get('num_turns') if isinstance(parsed,dict) else None,'input_tokens':(parsed.get('usage') or {}).get('input_tokens') if isinstance(parsed,dict) else None,'output_tokens':(parsed.get('usage') or {}).get('output_tokens') if isinstance(parsed,dict) else None,'result_chars':len(parsed.get('result','')) if isinstance(parsed,dict) and isinstance(parsed.get('result'),str) else None,'stop_reason':parsed.get('stop_reason') if isinstance(parsed,dict) else None,'error':None if p.returncode==0 else (p.stderr[-300:] or p.stdout[-300:])}

def main():
 OUT.mkdir(parents=True,exist_ok=True)
 bh=hj(); bv=vm(); turns=[]
 for i,p in enumerate(PROMPTS):
  turns.append(run(p,i)); time.sleep(2)
 ah=hj(); av=vm(); hd={k:delta(ah,bh,k) for k in bh}; vd={k:delta(av,bv,k) for k in bv}
 if vd.get('prefix_cache_queries_total'): vd['prefix_cache_hit_rate_percent_delta_window']=round((vd.get('prefix_cache_hits_total') or 0)/vd['prefix_cache_queries_total']*100,2)
 if vd.get('spec_draft_tokens_total'): vd['spec_acceptance_rate_percent_delta_window']=round((vd.get('spec_accepted_tokens_total') or 0)/vd['spec_draft_tokens_total']*100,2)
 out={'schema_version':'twin-turing-real-claude-cli-resume-workflow-v1','captured_at_utc':datetime.now(timezone.utc).isoformat(),'source':'real claude -p --resume through Headroom; read-only tools; prompts/results not stored','turns':len(PROMPTS),'headroom_before':bh,'headroom_after':ah,'headroom_delta':hd,'vllm_before':bv,'vllm_after':av,'vllm_delta':vd,'turn_results':turns,'notes':['This is the closest release artifact to actual local Claude CLI continuous work.', 'No prompt bodies or model outputs are stored.']}
 (OUT/'summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 (OUT/'README.md').write_text('# Real Claude CLI Resume Workflow Evidence\n\nSanitized aggregate data from `claude -p --resume` through Headroom to local vLLM. Full prompts and outputs are not stored.\n')
 print(json.dumps(out,ensure_ascii=False,indent=2))
if __name__=='__main__': main()
