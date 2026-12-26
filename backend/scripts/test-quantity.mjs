import assert from 'node:assert/strict'
import {parseQuantity,chooseItem} from '../src/agent/quantity.ts'
const a={dishId:'D0001',name:'Dosa',quantity:1}
const b={dishId:'D0002',name:'Rice',quantity:2}
const two=parseQuantity('Make it two')
assert.deepEqual(two,{quantity:2,position:null})
assert.equal(chooseItem(two,[a]).item.dishId,a.dishId)
assert.match(chooseItem(two,[]).feedback,/Which dish/)
assert.match(chooseItem(two,[a,b]).feedback,/Which cart item/)
assert.match(chooseItem(two,[b]).feedback,/already/)
assert.equal(chooseItem(parseQuantity('make item 2 one'),[a,b]).item.dishId,b.dishId)
assert.equal(parseQuantity('Set it to 3!').quantity,3)
for(const n of [0,101])assert.match(chooseItem(parseQuantity('make it '+n),[a]).feedback,/unchanged/)
for(const q of ['Add two','Make it spicy','Confirm order','Make it two and place order'])assert.equal(parseQuantity(q),null)
console.log('Quantity selection checks passed.')
