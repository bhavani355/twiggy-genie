import assert from 'node:assert/strict'
import {measured,recordTool,beginModel} from '../src/agent/metrics.ts'
import {aggregate,collect} from './scenario-metrics.ts'
import {mealIdea} from '../../frontend/src/meal.ts'
const [a,b]=await Promise.all(['get_menu','view_cart'].map(tool=>measured(async()=>{
  recordTool(tool)
  await new Promise(resolve=>setTimeout(resolve,2))
  if(tool==='get_menu'){
    recordTool('add_to_cart')
    beginModel('gemini-3.1-flash-lite')({promptTokenCount:1000,totalTokenCount:1100,cachedContentTokenCount:100})
  }
})))
assert.deepEqual(a.metrics.tools,['get_menu','add_to_cart'])
assert.deepEqual(b.metrics.tools,['view_cart'])
const run=collect()
for(const turn of [a,b]){run.start();run.receive(turn.metrics)}
const s=aggregate([{metrics:run.finish(),violations:['diet','budget']}])
assert.equal(s.averageToolCalls,3)
assert.equal(s.constraintViolations,2)
assert.equal(s.scenariosWithViolations,1)
assert.equal(s.estimatedCostUSD,0.0003775)
const missing=collect()
missing.start()
assert.equal(missing.finish().calls,null)
missing.receive((await measured(async()=>{beginModel('unknown')()})).metrics)
assert.equal(missing.finish().usd,null)
assert.equal(missing.finish().calls,0)
assert.equal(mealIdea(new Date('2026-01-01T02:00:00Z'),500)[0],'Breakfast ideas')
assert.equal(mealIdea(new Date('2026-01-01T15:00:00Z'),500)[0],'Dinner ideas')
console.log('Metrics, isolation and time-based suggestion checks passed.')
