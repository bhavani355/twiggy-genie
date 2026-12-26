// All supported cities share the same time zone. Suggestions only populate the composer.
export function mealIdea(now: Date,budget:number):[string,string]{
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).format(now))
  const price=Math.max(2,Math.floor(budget))
  if(hour>=5&&hour<11)return ['Breakfast ideas','Find a light breakfast under '+price]
  if(hour>=11&&hour<16)return ['Lunch picks','Find lunch under '+price]
  if(hour>=16&&hour<19)return ['Evening snack','Find street food under '+price]
  if(hour>=19&&hour<23)return ['Dinner ideas','Find dinner under '+price]
  return ['Late-night options','Find a light meal under '+price]
}
