import { createHash } from "node:crypto";

type Line = { dishId:string; name:string; quantity:number; subtotal:number };
type Dish = { id:string; name:string; price:number; spice_level:number; allergens:string[]; veg_type:string };
type Proposal = { revision:number; oldId:string; dishId:string; total:number; details:string };
const pending = new Map<string,{proposal:Proposal; expires:number}>();
const key = (token:string) => createHash("sha256").update(token).digest("hex");

export function rememberSwap(token:string, proposal:Proposal, now=Date.now()) {
  for (const [id, entry] of pending) if (entry.expires <= now) pending.delete(id);
  if (pending.size >= 2000) pending.delete(pending.keys().next().value!);
  pending.set(key(token), {proposal,expires:now+120000});
}

// Only the immediately following message can confirm this proposal.
export function takeSwap(token:string, now=Date.now()) {
  const id = key(token);
  const entry = pending.get(id);
  pending.delete(id);
  return entry && entry.expires > now ? entry.proposal : undefined;
}

export function swapCommand(text:string) {
  const s = text.trim().toLowerCase().replace(/\s+/g," ").replace(/[.!?]+$/,"");
  if (s === "confirm swap" || s === "cancel swap") return {action:s};
  const match = /^(?:please |can you |could you )?(?:swap|replace|switch) (?:the |my )?(.+?) (?:for|with|to) (?:something |a |a dish that is )?(?:less spicy|milder)(?: dish| option)?(?: please)?$/.exec(s);
  if (match) return {action:"suggest",target:match[1]!};
  if (/^(?:please |can you |could you )?(?:swap|replace|switch)\b/.test(s)) return {action:"clarify"};
  return null;
}

export function selectLine(target:string, items:Line[]) {
  const pos = /^(?:cart )?item #?(\d+)$/.exec(target);
  if (pos) return items[Number(pos[1])-1];
  const words = target.split(/[^a-z0-9]+/).filter(Boolean);
  const matches = /^(it|this|that|this dish|dish|item)$/.test(target) ? items :
    items.filter(i => words.length && words.every(w => i.name.toLowerCase().split(/[^a-z0-9]+/).includes(w)));
  return matches.length === 1 ? matches[0] : undefined;
}

export function milder(cart:{items:Line[];revision:number;totalPrice:number;budget:number}, line:Line, menu:Dish[]):Proposal|undefined {
  const original = menu.find(d => d.id === line.dishId);
  if (!original) return;
  const total = (d:Dish) => cart.totalPrice - line.subtotal + line.quantity*d.price;
  const choice = menu.filter(d =>
    d.spice_level < original.spice_level && d.veg_type === original.veg_type &&
    d.allergens.every(a => original.allergens.includes(a)) &&
    !cart.items.some(i => i.dishId === d.id) && total(d) <= cart.budget
  ).sort((a,b) => a.spice_level-b.spice_level || a.price-b.price || a.id.localeCompare(b.id))[0];
  if (!choice) return;
  const details = line.quantity+" × "+line.name+" → "+choice.name+
    "\nSpice level "+original.spice_level+" → "+choice.spice_level+" out of 5"+
    "\nListed allergens: "+(choice.allergens.join(", ") || "none listed")+
    "\nNew cart total: ₹"+total(choice)+" (budget ₹"+cart.budget+")";
  return {revision:cart.revision,oldId:line.dishId,dishId:choice.id,total:total(choice),details};
}
