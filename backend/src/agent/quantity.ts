const words = ['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
type Item = {dishId:string;quantity:number;name:string};
export function parseQuantity(text:string) {
  const match = /^(?:please\s+)?(?:make|set)\s+(it|that|(?:cart\s+)?item\s+#?\d+)\s+(?:to\s+)?(\d+|[a-z]+)(?:\s+please)?[.!?]*$/i.exec(text.trim());
  if (!match) return null;
  const count=match[2]!.toLowerCase();
  const quantity=/^\d+$/.test(count)?Number(count):words.indexOf(count);
  if(quantity<0)return null;
  const index=match[1]!.match(/\d+/);
  return {quantity,position:index?Number(index[0]):null};
}
export function chooseItem(edit:NonNullable<ReturnType<typeof parseQuantity>>,items:Item[]) {
  if(!Number.isSafeInteger(edit.quantity)||edit.quantity<1||edit.quantity>100){
    return {feedback:'Please choose a quantity from 1 to 100. Your cart is unchanged.'};
  }
  if(!items.length)return {feedback:'Your cart is empty. Which dish would you like to add?'};
  const pos=edit.position??(items.length===1?1:0);
  const item=items[pos-1];
  if(!item){
    return {feedback:'Which cart item should I change? For example, say "Make item 1 '+edit.quantity+'".'};
  }
  if(item.quantity===edit.quantity)return {feedback:item.name+' is already at quantity '+edit.quantity+'.'};
  return {item};
}
