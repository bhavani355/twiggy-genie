import assert from 'node:assert/strict'
import {swapCommand,selectLine,milder,rememberSwap,takeSwap} from '../src/agent/swap.ts'
const line={dishId:'D2497',name:'Veg Dum Biryani (Combo)',quantity:1,subtotal:286}
const cart={items:[line],revision:3,totalPrice:286,budget:500}
const old={id:line.dishId,name:line.name,price:286,spice_level:4,veg_type:'veg',allergens:['tree_nut']}
const regular={...old,id:'D2483',name:'Veg Dum Biryani (Regular)',price:228,spice_level:2}
const menu=[old,regular,{...regular,id:'D2499',allergens:['tree_nut','dairy'],price:100}]
const cmd=swapCommand('Swap the biryani for something less spicy')
assert.equal(selectLine(cmd.target,cart.items),line)
assert.equal(swapCommand('Swap the paneer for something less spicy').target,'paneer')
assert.equal(selectLine('biryani',[line,line]),undefined)
assert.equal(selectLine('paneer',[line]),undefined)
assert.equal(selectLine('item 1',[line]),line)
assert.equal(swapCommand('yes'),null)
assert.equal(swapCommand('Confirm swap').action,'confirm swap')
assert.equal(swapCommand('Cancel swap').action,'cancel swap')
const offer=milder(cart,line,menu)
assert.equal(offer.total,228)
assert.equal(offer.dishId,'D2483')
assert.equal(line.dishId,'D2497')
assert.equal(milder({...cart,budget:227},line,menu),undefined)
assert.equal(milder(cart,line,[old,{...regular,spice_level:4}]),undefined)
assert.equal(milder(cart,line,[old,{...regular,veg_type:'nonveg'}]),undefined)
assert.equal(milder({...cart,totalPrice:572},{...line,subtotal:572,quantity:2},menu).total,456)
rememberSwap('a',offer,0)
assert.equal(takeSwap('b',1),undefined)
assert.equal(takeSwap('a',1),offer)
assert.equal(takeSwap('a',2),undefined)
rememberSwap('a',offer,0)
assert.equal(takeSwap('a',120000),undefined)
console.log('Swap checks passed')
