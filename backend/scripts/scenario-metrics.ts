import type {Trace} from '../src/agent/metrics.js';

export function collect() {
  const tools:string[]=[];
  const models:Trace['models']=[];
  let complete=true;
  let requests=0;
  let replies=0;
  return {
    start(){requests++},
    receive(trace?:Trace){
      replies++;
      if(!Array.isArray(trace?.tools)||!Array.isArray(trace?.models)){
        complete=false;
        return;
      }
      tools.push(...trace.tools);
      models.push(...trace.models);
    },
    finish(){
      const captured=complete && requests===replies && requests>0;
      const priced=captured && models.every(x=>typeof x.usd==='number' && Number.isFinite(x.usd));
      return {version:1,requests,replies,tools,models,captured,
        calls:captured?tools.length:null,
        usd:priced?models.reduce((n,m)=>n+(m.usd??0),0):null};
    }
  };
}
export type RunStats=ReturnType<ReturnType<typeof collect>['finish']>;
export function aggregate(rows:{metrics:RunStats;violations:string[]}[]){
  const measured=rows.filter(x=>x.metrics.captured);
  const priced=rows.filter(x=>x.metrics.usd!=null);
  const count=measured.reduce((n,x)=>n+x.metrics.tools.length,0);
  const dollars=priced.reduce((n,x)=>n+(x.metrics.usd??0),0);
  const round=(n:number)=>Number(n.toFixed(10));
  return {
    constraintViolations:rows.reduce((n,r)=>n+r.violations.length,0),
    scenariosWithViolations:rows.filter(r=>r.violations.length).length,
    toolCoverage:measured.length,
    observedCalls:count,
    averageToolCalls:measured.length?Number((count/measured.length).toFixed(3)):null,
    costCoverage:priced.length,
    estimatedCostUSD:priced.length===rows.length&&rows.length?round(dollars):null,
    averageCostUSD:priced.length===rows.length&&rows.length?round(dollars/rows.length):null
  };
}
