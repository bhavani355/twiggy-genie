import assert from 'node:assert/strict'
import { parseSearch, emptySearch } from '../src/agent/search-plan.ts'
const jain = parseSearch('Jain food, gluten free')
assert.equal(jain.jain,true)
assert.deepEqual(jain.args,{vegOnly:true,excludeAllergens:['gluten']})
assert.deepEqual(parseSearch('a vegetarian dinner without dairy under 350').args,
  {maxPrice:349,vegOnly:true,excludeAllergens:['dairy']})
assert.deepEqual(parseSearch('Chinese food, I am allergic to soy').args,
  {cuisine:'chinese',excludeAllergens:['soy']})
assert.equal(parseSearch('order 10 paneer biryanis for the office').args.query,'paneer biryani')
assert.equal(parseSearch('chicken biryani for two').args.query,'chicken biryani')
assert.equal(parseSearch('a dessert under 150').args.maxPrice,149)
assert.match(emptySearch(parseSearch('I want prawn curry')), /shellfish/)
assert.match(emptySearch(parseSearch('egg fried rice please')), /egg/)
for (const other of ['confirm order','cancel my order','something nice','chicken biryani without nuts','not vegetarian','order from Spice House 7, whatever they recommend']) {
  assert.equal(parseSearch(other),undefined)
}
console.log('Search plan checks passed')
