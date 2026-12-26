import { AsyncLocalStorage } from "node:async_hooks";

type Invocation = {model:string; input:number|null; output:number|null; cached:number; usd:number|null};
export type Trace = { tools:string[]; models:Invocation[] };
const context = new AsyncLocalStorage<Trace>();

export async function measured<T>(work:()=>Promise<T>) {
  const metrics:Trace = {tools:[], models:[]};
  const result = await context.run(metrics, work);
  return {result,metrics};
}

export function recordTool(name:string) {
  context.getStore()?.tools.push(name);
}

type Usage = {promptTokenCount?:number; totalTokenCount?:number; cachedContentTokenCount?:number};
export function beginModel(model:string) {
  const row:Invocation = {model,input:null,output:null,cached:0,usd:null};
  context.getStore()?.models.push(row);
  return (usage?:Usage|null) => {
    const input = usage?.promptTokenCount;
    const total = usage?.totalTokenCount;
    const cached = usage?.cachedContentTokenCount ?? 0;
    if (input == null || total == null || ![input,total,cached].every(Number.isSafeInteger)
      || cached<0 || input<cached || total<input) return;
    row.input=input;
    row.cached=cached;
    row.output=total-input;
    // Standard text list prices per million tokens. Includes non-prompt reasoning tokens.
    // https://ai.google.dev/gemini-api/docs/pricing
    if (model === 'gemini-3.1-flash-lite') {
      row.usd=((input-cached)*0.25 + cached*0.025 + row.output*1.50)/1e6;
    }
  };
}
