// Cloudflare Pages Functions. This implementation intentionally accepts sandbox payments only.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"}});
const encoder=new TextEncoder();
function validSession(s,env){
  return s && s.object==="checkout.session" && s.livemode===false &&
    s.payment_link===env.STRIPE_PAYMENT_LINK_ID && s.mode==="payment" &&
    s.payment_status==="paid" && s.status==="complete" && s.currency==="usd" &&
    Number.isSafeInteger(s.amount_total) && s.amount_total>=100 &&
    typeof s.id==="string" && s.id.startsWith("cs_test_");
}
async function verifySignature(raw,header,secret){
  if(!header||!secret)return false;
  const parts=header.split(",").map(p=>p.split("="));
  const t=parts.find(p=>p[0]==="t")?.[1];
  if(!t||!/^\d+$/.test(t)||Math.abs(Date.now()/1000-Number(t))>300)return false;
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(t+"."+raw))),b=>b.toString(16).padStart(2,"0")).join("");
  return parts.filter(p=>p[0]==="v1").some(([,v])=>{
    if(!v||v.length!==signature.length)return false;
    let mismatch=0;for(let i=0;i<v.length;i++)mismatch|=v.charCodeAt(i)^signature.charCodeAt(i);return mismatch===0;
  });
}
async function fulfill(s,env){
  if(!validSession(s,env))return null;
  // Do not retain email, card, address, or even name in D1.
  // Stable ID, date, and amount only. The name is retrieved privately from Stripe at claim time.
  await env.DB.prepare("INSERT OR IGNORE INTO test_contributions(session_id,cents,paid_at) VALUES(?,?,?)").bind(s.id,s.amount_total,new Date(s.created*1000).toISOString()).run();
  return env.DB.prepare("SELECT id,paid_at FROM test_contributions WHERE session_id=?").bind(s.id).first();
}
async function getSession(id,env){
  const res=await fetch("https://api.stripe.com/v1/checkout/sessions/"+encodeURIComponent(id),{headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY}});
  if(!res.ok)throw new Error("Stripe checkout session could not be verified");
  return res.json();
}
export async function onRequest({request,env,params}){
  try{
    const path=Array.isArray(params.path)?params.path.join("/"):params.path;
    if(path==="stats"&&request.method==="GET")return json({live:false,count:0,cents:0});
    if(!env.DB||!env.STRIPE_PAYMENT_LINK_ID||!env.STRIPE_SECRET_KEY||!/^(?:sk|rk)_test_/.test(env.STRIPE_SECRET_KEY))return json({error:"Sandbox certificate service has not been configured yet."},503);
    if(path==="webhook"&&request.method==="POST"){
      const raw=await request.text();
      if(!await verifySignature(raw,request.headers.get("Stripe-Signature"),env.STRIPE_WEBHOOK_SECRET))return json({error:"Invalid signature"},400);
      const event=JSON.parse(raw);
      if(event.livemode!==false)return json({error:"Live events are disabled"},400);
      if(["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event.type)){
        const s=event.data?.object;
        if(validSession(s,env))await fulfill(s,env);
      }
      return json({received:true});
    }
    if(path==="claim"&&request.method==="POST"){
      const body=await request.json().catch(()=>null);
      const id=body?.session_id;
      if(typeof id!=="string"||!/^cs_test_[A-Za-z0-9_]{10,240}$/.test(id))return json({error:"Invalid sandbox checkout identifier."},400);
      const s=await getSession(id,env);
      if(!validSession(s,env))return json({error:"No verified, completed sandbox payment was found for this campaign."},409);
      const row=await fulfill(s,env);
      const name=String(s.collected_information?.individual_name||s.customer_details?.name||"One in a Million Supporter").trim().slice(0,120)||"One in a Million Supporter";
      return json({test:true,number:row.id,name,date:row.paid_at.slice(0,10)});
    }
    return json({error:"Not found"},404);
  }catch{
    return json({error:"Verification is temporarily unavailable."},503);
  }
}
