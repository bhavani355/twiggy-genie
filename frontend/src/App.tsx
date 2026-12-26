import { useEffect, useRef, useState } from 'react'

import { mealIdea } from "./meal"

type Profile = {city:string; diet:string; budget:number; allergens:string[]}
type Dish = {id:string;name:string;price:number;rating:number;eta_minutes:number;veg_type:string;allergens:string[]}
type Shop = {name:string;matching_dishes:Dish[]}
type Cart = {items:{dishId:string;quantity:number;name:string;subtotal:number}[];totalItems:number;totalPrice:number;restaurantName?:string}
type Result = {metrics?:{tools:string[]};success:boolean;message:string;toolUsed?:string;data?:Partial<Cart> & {
  restaurants?:Shop[];orderPlaced?:boolean;orderId?:string;exceedsBudget?:boolean;requiresExtraConfirmation?:boolean
}}
type Turn = {question:string;answer:Result}
const cities = ['Hyderabad','Bengaluru','Mumbai','Delhi','Chennai','Pune']
const diets:Record<string,string> = {veg:'Vegetarian',nonveg:'Non-vegetarian',jain:'Jain',eggetarian:'Eggetarian'}
const allergens = ['peanut','tree_nut','soy','dairy','gluten','egg','shellfish']
const initial:Profile = {city:'Hyderabad',diet:'veg',budget:500,allergens:[]}
const money = (n:number)=>'₹'+n.toLocaleString('en-IN')
const label = (s:string)=>s.replaceAll('_',' ')
const clean = (s:string)=>s.replace(/(?:Ã[^\s\d]*|â‚¹)(?=\d)/g,'₹')
async function post(path:string, body:object, token?:string) {
  const r = await fetch('/api/'+path,{method:'POST',redirect:'error',headers:{
    'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})
  },body:JSON.stringify(body),signal:AbortSignal.timeout(95000)})
  if(!r.ok) throw Error(String(r.status))
  return r.json()
}

function Answer({answer,active,send}:{answer:Result;active:boolean;send:(s:string)=>void}) {
  const {data,toolUsed,message} = answer
  const [quantity,setQuantity] = useState(1)
  const dishes = (data?.restaurants??[]).flatMap(r=>r.matching_dishes.map(d=>({...d,shop:r.name})))
    .sort((a,b)=>b.rating-a.rating||a.price-b.price||a.eta_minutes-b.eta_minutes).slice(0,5)
  const preview = toolUsed==='preview_order' && data?.totalPrice!==undefined
  const extra = toolUsed==='place_order' && data?.orderPlaced===false && data.requiresExtraConfirmation
  const canAct = active && answer.success
  return <div className="reply">
    <small>✦ &nbsp; TWIGGY GENIE</small>
    {!!answer.metrics?.tools.length && <details className="trace"><summary>Tool calls ({answer.metrics.tools.length})</summary>
      <ol>{answer.metrics.tools.map((tool,i)=><li key={i}><code>{tool}</code></li>)}</ol></details>}
    {dishes.length ? <>
      <p>{message.split('Here are my top recommendations')[0]?.trim()}</p>
      {canAct && <label className="qty">Quantity per add <select value={quantity} onChange={e=>setQuantity(Number(e.target.value))}>
        {Array.from({length:10},(_,i)=><option key={i}>{i+1}</option>)}</select></label>}
      {dishes.map((dish,i)=><div className="dish" key={dish.id}>
        <div><strong>{i+1}. {dish.name}</strong><div>{dish.shop} · ★ {dish.rating} · {dish.eta_minutes} min</div>
        <div>{dish.veg_type} · Listed allergens: {dish.allergens.map(label).join(', ')||'None listed'}</div></div>
        <div><strong>{money(dish.price)}</strong>
        {canAct && <button onClick={()=>send('Add '+quantity+' of option '+(i+1)+' to my cart')}>+ Add</button>}</div>
      </div>)}
      <p className="hint">Check ingredients and cross-contact with the restaurant if you have allergies.</p>
    </> : <p>{clean(message)}</p>}
    {canAct && (preview||extra) && <div className="actions">
      <button className="primary" onClick={()=>send(extra?'Confirm again':data?.exceedsBudget?'I approve the budget and confirm the order':'Confirm order')}>
        {extra?'Confirm again':data?.exceedsBudget?'Approve over-budget order':'Confirm order'} · {money(data?.totalPrice??0)}</button>
      <button onClick={()=>send('Cancel checkout')}>Cancel checkout</button>
    </div>}
  </div>
}

export default function App(){
  const [profile,setProfile]=useState(initial)
  const [draft,setDraft]=useState(initial)
  const [turns,setTurns]=useState<Turn[]>([])
  const [cart,setCart]=useState<Cart|null>(null)
  const [order,setOrder]=useState('')
  const [pending,setPending]=useState('')
  const [input,setInput]=useState('')
  const [health,setHealth]=useState('Connecting')
  const [error,setError]=useState('')
  const token=useRef('')
  const busy=useRef(false)
  const modal=useRef<HTMLDialogElement>(null)
  const chat=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const c=new AbortController()
    async function ping(){
      try{
        const r=await fetch('/api/health',{signal:c.signal})
        const h=await r.json()
        if(!c.signal.aborted)setHealth(r.ok&&h.database==='connected'?'Online':'Offline')
      }catch{if(!c.signal.aborted)setHealth('Offline')}
    }
    void ping()
    const id=setInterval(ping,20000)
    return ()=>{c.abort();clearInterval(id)}
  },[])
  useEffect(()=>{
    const el=chat.current
    if(el) {
      if(pending)el.scrollTop=el.scrollHeight
      else if(turns.length)el.scrollTop=Math.max(0,(el.lastElementChild as HTMLElement).offsetTop-14)
    }
  },[turns,pending])
  function reset(next:Profile){
    if(busy.current)return
    if(token.current&&!window.confirm('Start a new simulator session? This disconnects the current cart and order history. Existing orders will not be cancelled.'))return
    token.current=''
    setTurns([]);setOrder('');setCart(null);setError('');setProfile(next);setInput('')
    modal.current?.close()
  }
  async function send(text:string){
    const question=text.trim()
    if(!question||busy.current)return
    if(/^cancel (?:my |the |last |recent )*order\b/i.test(question)&&!window.confirm('Send this order cancellation request?'))return
    busy.current=true
    setError('');setPending(question);setInput('')
    try{
      if(!token.current){
        const auth=await post('eval/token',profile)
        if(typeof auth.token!=='string'||!auth.token)throw Error('session')
        token.current=auth.token
      }
      const answer:Result=await post('chat',{message:question},token.current)
      if(typeof answer.message!=='string')throw Error('response')
      setTurns(prev=>[...prev,{question,answer}])
      setHealth('Online')
      const d=answer.data
      if(answer.success&&d){
        if((answer.toolUsed==='add_to_cart'||answer.toolUsed==='view_cart')&&d.items&&typeof d.totalPrice==='number'&&typeof d.totalItems==='number'){
          setCart({items:d.items,totalItems:d.totalItems,totalPrice:d.totalPrice,restaurantName:d.restaurantName??''})
        }
        if(d.orderId&&answer.toolUsed==='place_order'&&d.orderPlaced!==false){setOrder(d.orderId);setCart(null)}
        if(answer.toolUsed==='cancel_order')setOrder('')
      }
    }catch(e){
      const code=e instanceof Error?e.message:''
      setError(code==='401'||code==='403'?'Session expired. Start a new session.':
        code==='429'?'Request limit reached. Please wait before trying again.':
        'No confirmed reply. Check the backend on port 5000. Check cart or order status before repeating any action.')
      setInput(question)
    }finally{busy.current=false;setPending('')}
  }
  const waiting=!!pending
  const total=cart?.totalPrice??0
  const edit=()=>{setDraft(profile);modal.current?.showModal()}
  const [clock,setClock]=useState(()=>new Date())
  useEffect(()=>{
    const timer=setInterval(()=>setClock(new Date()),60000)
    return ()=>clearInterval(timer)
  },[])
  const [mealTitle,mealPrompt]=mealIdea(clock,profile.budget)
  const suggestions=[['01','Something spicy','Find spicy food under 300'],['02',mealTitle,mealPrompt],['03','A sweet treat','A dessert under 150']]
  return <>
    <header><div className="bar"><b><i>✦</i> Twiggy Genie</b><span className={'status '+health}>{health}</span>
      <button disabled={waiting} onClick={()=>reset(profile)}>＋ New session</button></div></header>
    <main>
      <section className="panel">
        <div className="feed" ref={chat} aria-live="polite">
          {!turns.length&&!waiting&&<div className="welcome">
            <img src="/bowl.svg" alt=""/>
            <small>YOUR FOOD ASSISTANT</small>
            <h1>What are you <em>craving?</em></h1>
            <p>Try a dish or explore suggestions for this time of day.</p>
            <div className="samples">{suggestions.map(([id,title,q])=>
              <button key={id} onClick={()=>setInput(q!)}><small>{id}</small> {title} <span>↗</span></button>)}</div>
          </div>}
          {turns.map((t,i)=><article key={i}><div className="question">{t.question}</div>
            <Answer answer={t.answer} active={!waiting&&!error&&i===turns.length-1} send={send}/></article>)}
          {pending&&<article><div className="question">{pending}</div><p role="status">✦ &nbsp; Genie is working…</p></article>}
        </div>
        <div className="bottom">
          {error&&<p role="alert">{error}</p>}
          <form className="compose" onSubmit={e=>{e.preventDefault();void send(input)}}>
            <input aria-label="Message Twiggy Genie" value={input} disabled={waiting} maxLength={2000} onChange={e=>setInput(e.target.value)} placeholder="Ask Genie to find a meal…"/>
            <button className="primary" aria-label="Send message" disabled={waiting||!input.trim()}>↑</button>
          </form>
          <div className="hint">Demo mode · Orders are simulated. Refreshing ends this session.</div>
        </div>
      </section>
      <aside>
        <section className="prefs"><div className="row"><small>YOUR PREFERENCES</small><button disabled={waiting} onClick={edit}>Edit</button></div>
          <h2>{profile.city}</h2>
          <div>{diets[profile.diet]} · {money(profile.budget)} budget</div>
          <p>{profile.allergens.length?'Exclude '+profile.allergens.map(label).join(', '):'No allergies selected'}</p>
        </section>
        <section className="basket">
          <div className="row"><h2>Your cart</h2><b>{cart?.totalItems??0}</b></div>
          {cart?.totalItems?<><p>{cart.restaurantName}</p>
            {cart.items.map(item=><div key={item.dishId} className="row item"><span>{item.quantity} × {item.name}</span><strong>{money(item.subtotal)}</strong></div>)}
            <div className="row sum"><strong>Total</strong><strong>{money(total)}</strong></div>
            {total>profile.budget&&<p role="alert">Over budget by {money(total-profile.budget)}</p>}
            <button className="primary wide" disabled={waiting} onClick={()=>send('Place my order')}>Review order →</button>
          </>:<div className="empty"><svg width="54" height="50" viewBox="0 0 60 56" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round"><path d="M7 23h46l-6 25H13zM18 23 27 8m15 15L33 8M22 32v8m8-8v8m8-8v8M5 23h50"/></svg><p>Add a recommendation <br/>to get started.</p></div>}
          <button className="wide" disabled={waiting} onClick={()=>send('Show my cart')}>Check cart</button>
        </section>
        {order&&<section className="orders"><small>LATEST ORDER</small><p>{order}</p>
          <button disabled={waiting} onClick={()=>send('Track order '+order)}>Track order</button>{' '}
          <button disabled={waiting} onClick={()=>send('Cancel order '+order)}>Cancel order</button></section>}
      </aside>
    </main>
    <dialog ref={modal} aria-label="Preferences">
      <form onSubmit={e=>{e.preventDefault();reset(draft)}}>
        <h2>Your preferences</h2>
        <label>City<select value={draft.city} onChange={e=>setDraft({...draft,city:e.target.value})}>{cities.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>Diet<select value={draft.diet} onChange={e=>setDraft({...draft,diet:e.target.value})}>{Object.entries(diets).map(([d,l])=><option key={d} value={d}>{l}</option>)}</select></label>
        <label>Budget in rupees<input type="number" required min="1" max="100000" value={draft.budget||''} onChange={e=>setDraft({...draft,budget:Number(e.target.value)})}/></label>
        <fieldset><legend>Exclude listed allergens</legend>{allergens.map(a=><label key={a}><input type="checkbox" checked={draft.allergens.includes(a)} onChange={e=>setDraft({...draft,allergens:e.target.checked?[...draft.allergens,a]:draft.allergens.filter(v=>v!==a)})}/>{label(a)}</label>)}</fieldset>
        <div className="actions"><button type="button" onClick={()=>modal.current?.close()}>Close</button><button className="primary">Save preferences</button></div>
      </form>
    </dialog>
  </>
}
