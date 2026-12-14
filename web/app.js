{
/* ---------- utilidades ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>ymd(new Date());
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const fd=s=>s?pd(s).toLocaleDateString('es-AR'):'';
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const diffDays=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const ars=n=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(+n||0);
const url=s=>/^https:\/\//i.test(s||'')?s:'';
const MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const season=(d=new Date())=>{const m=d.getMonth();return m===11||m<2?'verano':m<5?'otoño':m<8?'invierno':'primavera'};
const CATS=[['sup','Parte de arriba'],['inf','Parte de abajo'],['ent','Vestido / enterito'],['abr','Abrigo'],['cal','Calzado'],['bol','Cartera / bolso'],['joy','Joyas'],['cin','Cinturón'],['len','Lentes'],['rel','Reloj'],['som','Sombrero / gorro'],['acc','Otro accesorio']];
const CAT=Object.fromEntries(CATS);
const ROPA=['sup','inf','ent','abr'],ACCS=['bol','joy','cin','len','rel','som','acc'];
const ESTADOS=['nuevo','muy bueno','bueno','gastado','a reparar'];
const SEASONS=[['todo','Todo el año'],['verano','Verano'],['otoño','Otoño'],['invierno','Invierno'],['primavera','Primavera']];
const SHARE=[['no','Privada (solo yo)'],['ver','La familia puede verla'],['usar','La familia puede verla y usarla en looks']];
const STYLES=[['Clásico','#1f2a44,#c9b99a'],['Minimalista','#f2f2f2,#9a9a9a'],['Urbano','#2b2b2b,#d14b2a'],['Romántico','#f4c6d4,#b0124f'],['Bohemio','#c98b4f,#6b8f5e'],['Deportivo','#1e88e5,#f5f5f5'],['Elegante','#111,#b8a06a'],['Vanguardista','#6a1b9a,#00bfa5'],['Casual','#7aa0c4,#e8dcc8'],['Ejecutivo','#3a3f4b,#dfe3ea']];
const TONOS=['cercano','profesional','experto','sofisticado'];
const CARE={'algodón':'Lavar a 30–40 °C, secar a la sombra para evitar que destiña.','lana':'Lavado a mano en frío o programa lana; secar en plano, nunca colgar.','seda':'Lavado a mano en frío con jabón neutro o tintorería; no retorcer.','lino':'Lavar en frío o tibio; planchar húmedo.','cuero':'No lavar; limpiar con paño húmedo e hidratar cada pocos meses.','jean':'Lavar del revés en frío y con poca frecuencia.','poliéster':'Lavar en frío; plancha a temperatura baja.','cashmere':'Lavado a mano en frío; guardar doblado con protección antipolillas.','gamuza':'Cepillo de gamuza e impermeabilizante; evitar el agua.','viscosa':'Lavado delicado en frío; puede encoger.'};
const NOTIF=[['cal','Calendario y outfits'],['pre','Préstamos'],['cui','Cuidado y mantenimiento'],['gas','Presupuesto y compras'],['via','Viajes y valija'],['ia','Recomendaciones']];
const VIEWS=[['inicio','Inicio'],['closet','Closet'],['estilista','Estilista'],['calendario','Calendario'],['familia','Familia'],['compras','Compras'],['viajes','Viajes'],['cuidado','Cuidado'],['perfil','Perfil']];
const KINDS=['items','looks','buys','wish','trips','care','memo','prefs','chat'];

/* ---------- estado ---------- */
const S={me:null,mode:'local',fam:{},loans:{},gifts:{},view:'inicio',f:{cat:'',q:'',fam:false},cal:null,tab:{compras:'gastos'},chatBusy:false,lookCtx:{occ:'',temp:'',rain:''},cur:null};
KINDS.forEach(k=>S[k]={});
const CFG=window.CLOSET_CONFIG||{};
let sb=null,sample=null,assets=null,installEvt=null;
const BUCKET='photos';
const hasPh=o=>!!(o&&(o.thumb||o.thumbData));
const appUrl=()=>location.origin+location.pathname;
const LS='closet-familiar-v1';
const P=()=>S.prefs.p||{id:'p'};
const vals=k=>Object.values(S[k]);
const mine=()=>vals('items').filter(i=>!i.rev);

/* Guardado: copia local inmediata + cola de pendientes que se sube a la nube y se reintenta. */
let Q={},ready=false,flushing=false,syncErr='';
const ck=()=>LS+':'+(S.me||'local');
function lsRead(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch(e){return null}}
function lsLoad(key){const o=lsRead(key||ck());if(!o)return;KINDS.forEach(k=>S[k]={...S[k],...(o[k]||{})});Q={...Q,...(o.Q||{})}}
function lsSave(){try{const o={Q};KINDS.forEach(k=>o[k]=S[k]);localStorage.setItem(ck(),JSON.stringify(o));S.lsOk=true}catch(e){S.lsOk=false}}
async function remoteSet(k,id,o){const{error}=await sb.from('docs').upsert({user_id:S.me,kind:k,id,data:o});if(error)throw error}
async function remoteDel(k,id){const{error}=await sb.from('docs').delete().match({user_id:S.me,kind:k,id});if(error)throw error}
const pending=()=>Object.keys(Q).length;
async function flush(){if(!ready||flushing)return;flushing=true;setStatus();
  try{for(let n=0;n<3&&pending();n++)for(const key of Object.keys(Q)){const i=key.indexOf('/'),k=key.slice(0,i),id=key.slice(i+1),op=Q[key];
    try{if(op==='del')await remoteDel(k,id);else if(S[k][id])await remoteSet(k,id,S[k][id]);if(Q[key]===op)delete Q[key];syncErr=''}
    catch(e){syncErr=e?.message||e?.code||'error';break}}}
  finally{flushing=false;lsSave();setStatus();render()}}
setInterval(()=>{if(pending())flush()},20000);addEventListener('online',flush);
async function put(k,o){o.upd=Date.now();S[k]={...S[k],[o.id]:o};Q[k+'/'+o.id]=1;lsSave();render();await flush();
  if(['items','looks','wish','prefs'].includes(k))schedFam();}
async function del(k,id){const c={...S[k]};delete c[id];S[k]=c;Q[k+'/'+id]='del';lsSave();render();await flush();schedFam();}
const setP=patch=>put('prefs',{...P(),...patch});

/* ---------- familia compartida ---------- */
let famT,lastFam='';
function schedFam(){clearTimeout(famT);famT=setTimeout(pubFam,900)}
const shp=t=>t&&S.me&&t.startsWith(S.me+'/p/')?t.replace('/p/','/f/'):(t||'');
function miniItem(i){return{id:i.id,name:i.name||'',cat:i.cat||'',color:i.color||'',size:i.size||'',thumb:shp(i.thumb),thumbData:i.thumb?'':(i.thumbData||''),bg:!!i.bg,share:i.share}}
async function pubFam(){if(!sb||!S.me||!S.family||!ready)return;const p=P();
  const doc={uid:S.me,name:p.name||S.profName||'Integrante',
    items:mine().filter(i=>i.share==='ver'||i.share==='usar').map(miniItem),
    looks:vals('looks').filter(l=>l.shared&&l.state==='usado').sort((a,b)=>b.date<a.date?-1:1).slice(0,40).map(l=>({id:l.id,date:l.date,occ:l.occ||'',comment:l.comment||'',items:(l.items||[]).map(r=>{const x=resolve(r);return x?{name:x.name||'',bg:!!x.bg,thumb:shp(x.thumb),thumbData:x.thumb?'':(x.thumbData||'')}:null}).filter(Boolean)})),
    wish:vals('wish').filter(w=>w.shared&&!w.bought).map(w=>({id:w.id,name:w.name,price:w.price||'',store:w.store||'',link:url(w.link),prio:w.prio||'',thumb:shp(w.thumb),thumbData:w.thumb?'':(w.thumbData||'')}))};
  const j=JSON.stringify(doc);if(j===lastFam)return;lastFam=j;
  try{const bad=await syncShared(doc);const cl=o=>{if(bad.has(o.thumb))o.thumb=''};doc.items.forEach(cl);doc.looks.forEach(l=>l.items.forEach(cl));doc.wish.forEach(cl);const{error}=await sb.from('fam').upsert({user_id:S.me,family_id:S.family.id,data:{...doc,at:Date.now()}});if(error)throw error}catch(e){lastFam=''}}
/* las fotos de lo compartido se copian a <yo>/f/, la única carpeta que la familia puede leer */
async function syncShared(doc){const need=new Set(),add=t=>{if(t&&t.startsWith(S.me+'/f/'))need.add(t)};
  doc.items.forEach(i=>add(i.thumb));doc.looks.forEach(l=>l.items.forEach(i=>add(i.thumb)));doc.wish.forEach(w=>add(w.thumb));
  const st=sb.storage.from(BUCKET);const{data:have,error}=await st.list(S.me+'/f',{limit:1000});if(error)throw error;
  const hs=new Set((have||[]).map(o=>S.me+'/f/'+o.name));
  const bad=new Set();for(const f of need)if(!hs.has(f)){const r=await st.copy(f.replace('/f/','/p/'),f);if(r.error&&!/exist/i.test(r.error.message||''))bad.add(f)}
  const extra=[...hs].filter(f=>!need.has(f));if(extra.length)await st.remove(extra);return bad}
const famName=uid=>uid===S.me?'Vos':(S.fam[uid]?.name||'Integrante');
const famUsable=()=>Object.values(S.fam).filter(f=>f.uid!==S.me).flatMap(f=>(f.items||[]).filter(i=>i.share==='usar').map(i=>({...i,ref:f.uid+':'+i.id,owner:f.uid})));
function resolve(ref){if(!ref)return null;if(!ref.includes(':')){const i=S.items[ref];return i?{...i,ref}:{ref,name:'Prenda eliminada',gone:true}}
  const[u,id]=ref.split(':');const i=(S.fam[u]?.items||[]).find(x=>x.id===id);
  return i?{...i,ref,owner:u}:{ref,name:'Prenda que ya no está compartida',gone:true,owner:u}}

/* ---------- fotos ---------- */
/* las fotos son privadas: se muestran con enlaces firmados que vencen */
const surls={},sq=new Set();let sT=0;
function surl(p){const c=surls[p];if(c&&c.e>Date.now())return c.u;if(sb&&S.me){sq.add(p);clearTimeout(sT);sT=setTimeout(signNow,30)}return ''}
async function signNow(){const ps=[...sq];sq.clear();
  for(let i=0;i<ps.length;i+=100){let r;try{r=await sb.storage.from(BUCKET).createSignedUrls(ps.slice(i,i+100),21600)}catch(e){continue}
    (r.data||[]).forEach(d=>{if(d.signedUrl&&d.path)surls[d.path]={u:d.signedUrl,e:Date.now()+18e6}})}
  document.querySelectorAll('img[data-p]').forEach(im=>{const c=surls[im.dataset.p];if(c&&im.getAttribute('src')!==c.u)im.src=c.u})}
const src=o=>o?(o.thumb?surl(o.thumb):(o.thumbData||'')):'';
const imgA=o=>{const s=src(o);return (o?.thumb?`data-p="${esc(o.thumb)}"`:'')+(s?` src="${esc(s)}"`:'')};
function imgEl(f){return new Promise((res,rej)=>{const u=URL.createObjectURL(f);const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('img'));i.src=u})}
async function loadImg(f){try{return await imgEl(f)}catch(e){}
  if(window.createImageBitmap){try{const b=await createImageBitmap(f);return Object.assign(b,{naturalWidth:b.width,naturalHeight:b.height})}catch(e){}}
  throw new Error(/heic|heif/i.test((f.type||'')+(f.name||''))?'Este navegador no puede leer fotos HEIC del iPhone. Abrí la app en Safari, o en el iPhone andá a Ajustes → Cámara → Formatos y elegí “Más compatible”.':'No se pudo leer la imagen. Probá con una foto JPG o PNG.')}
let warned=0;function photoWarn(e){console.warn(e);if(Date.now()-warned>60000){warned=Date.now();toast('La nube de fotos no respondió ('+(e?.message||e)+'). La foto se guardó en versión reducida. Revisá Perfil → Diagnóstico.')}}
async function resize(f,max,q=.84){const i=await loadImg(f);const s=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*s);c.height=Math.round(i.naturalHeight*s);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,'image/jpeg',q))}
const toData=b=>new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(b)});
async function upBlob(blob,suffix){const p=`${S.me}/p/${gid()}${suffix}`;const{error}=await sb.storage.from(BUCKET).upload(p,blob,{contentType:blob.type||'image/jpeg'});if(error)throw error;return p}
async function storePhoto(file){const thumb=await resize(file,700);
  if(assets){try{const orig=await resize(file,2000,.88);const[a,b]=await Promise.all([upBlob(orig,'-o.jpg'),upBlob(thumb,'-t.jpg')]);return{photo:a,thumb:b,blob:thumb}}catch(e){photoWarn(e)}}
  return{thumbData:await toData(await resize(file,420,.72)),blob:thumb}}
/* ---------- quitar fondo con IA (modelo U2-Net que corre en el propio dispositivo) ---------- */
let bgLoad=null;
function loadScript(u){return new Promise((r,j)=>{const e=document.createElement('script');e.src=u;e.onload=r;e.onerror=()=>j(new Error('No se pudo cargar el motor de IA'));document.head.appendChild(e)})}
async function fetchBuf(u,onp){const r=await fetch(u);if(!r.ok)throw new Error('No se pudo descargar el modelo ('+r.status+')');const tot=+r.headers.get('content-length')||0,rd=r.body?.getReader?.();if(!rd)return await r.arrayBuffer();
  const ch=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);n+=value.length;onp&&onp(n,tot)}const out=new Uint8Array(n);let o=0;for(const c of ch){out.set(c,o);o+=c.length}return out.buffer}
function bgModel(onp){return bgLoad||(bgLoad=(async()=>{const base=new URL('ort/',location.href).href;
  if(!window.ort)await loadScript(base+'ort.wasm.min.js');
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=base;
  const W=16e6,M=4.6e6;ort.env.wasm.wasmBinary=await fetchBuf(base+'ort-wasm-simd-threaded.wasm',n=>onp&&onp(n,W+M));
  const m=new Uint8Array(await fetchBuf(base+'u2netp.onnx',n=>onp&&onp(11.25e6+n,W+M)));
  return await ort.InferenceSession.create(m,{executionProviders:['wasm'],graphOptimizationLevel:'all'})})().catch(e=>{bgLoad=null;throw e}))}
async function removeBg(blob,onp){const ses=await bgModel(onp);const img=await loadImg(blob);const W=img.naturalWidth,H=img.naturalHeight,N=320,NN=N*N;
  const c=document.createElement('canvas');c.width=N;c.height=N;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
  let mx=1;for(let i=0;i<d.length;i+=4)mx=Math.max(mx,d[i],d[i+1],d[i+2]);
  const f=new Float32Array(3*NN),mean=[.485,.456,.406],sd=[.229,.224,.225];for(let p=0,i=0;p<NN;p++,i+=4)for(let k=0;k<3;k++)f[k*NN+p]=(d[i+k]/mx-mean[k])/sd[k];
  const out=await ses.run({[ses.inputNames[0]]:new ort.Tensor('float32',f,[1,3,N,N])});const m=out[ses.outputNames[0]].data;
  let lo=Infinity,hi=-Infinity;for(let p=0;p<NN;p++){if(m[p]<lo)lo=m[p];if(m[p]>hi)hi=m[p]}
  const mc=document.createElement('canvas');mc.width=N;mc.height=N;const mx2=mc.getContext('2d'),md=mx2.createImageData(N,N);let x0=N,y0=N,x1=-1,y1=-1,cov=0;
  for(let p=0;p<NN;p++){let a=(m[p]-lo)/((hi-lo)||1);a=Math.min(1,Math.max(0,(a-.12)/.6));md.data[p*4+3]=Math.round(a*255);if(a>.5){cov++;const px=p%N,py=(p/N)|0;if(px<x0)x0=px;if(px>x1)x1=px;if(py<y0)y0=py;if(py>y1)y1=py}}
  if(cov<NN*.01)throw new Error('No se distinguió la prenda del fondo. Probá con una foto con más contraste.');
  mx2.putImageData(md,0,0);
  const oc=document.createElement('canvas');oc.width=W;oc.height=H;const o=oc.getContext('2d');o.drawImage(img,0,0);o.globalCompositeOperation='destination-in';o.imageSmoothingEnabled=true;o.imageSmoothingQuality='high';o.drawImage(mc,0,0,W,H);
  /* recorte automático con un margen */
  const sx=W/N,sy=H/N,pad=.05*Math.max(x1-x0,y1-y0);const cx=Math.max(0,(x0-pad)*sx),cy=Math.max(0,(y0-pad)*sy),cw=Math.min(W,(x1+pad)*sx)-cx,ch=Math.min(H,(y1+pad)*sy)-cy;
  const s=Math.min(1,800/Math.max(cw,ch));const fc=document.createElement('canvas');fc.width=Math.round(cw*s);fc.height=Math.round(ch*s);fc.getContext('2d').drawImage(oc,cx,cy,cw,ch,0,0,fc.width,fc.height);
  const webp=await new Promise(r=>fc.toBlob(r,'image/webp',.9));if(webp&&webp.type==='image/webp')return webp;return await new Promise(r=>fc.toBlob(r,'image/png'))}
/* aplica el recorte a una ficha: guarda la versión sin fondo y conserva la original */
async function applyBg(d,onp){const b=await blobOf({thumb:d.t0||d.thumb,thumbData:d.d0||d.thumbData,photo:d.photo},true);if(!b)throw new Error('La prenda no tiene foto');
  const out=await removeBg(b,onp);
  if(d.thumb&&!d.t0)d.t0=d.thumb;if(d.thumbData&&!d.d0)d.d0=d.thumbData;
  let up=null;if(assets){try{up=await upBlob(out,out.type==='image/webp'?'-b.webp':'-b.png')}catch(e){photoWarn(e)}}
  if(up){d.t1=up;d.thumb=up;delete d.thumbData}
  else{const u=await toData(out);if(u.length>350000)throw new Error('La imagen recortada es muy pesada para guardarla sin la nube');d.d1=u;d.thumbData=u;delete d.thumb}
  d.bg=true;return d}
function showOrig(d,orig){if(orig){if(d.t0){d.thumb=d.t0}else if(d.d0){d.thumbData=d.d0}d.bg=false}else{if(d.t1)d.thumb=d.t1;else if(d.d1)d.thumbData=d.d1;d.bg=true}return d}
const autoBg=()=>P().autoBg!==false;
let bgMsg='';const bgProg=(n,t)=>{bgMsg=`Preparando la IA de recorte (solo la primera vez)… ${Math.min(99,Math.round(n/t*100))}%`;const e=$('#bgMsg');if(e)e.textContent=bgMsg};
async function blobOf(o,big){if(!o)return null;const dl=async p=>{const{data,error}=await sb.storage.from(BUCKET).download(p);if(error)throw error;return data};
  try{if(big&&o.photo&&assets)return await resize(await dl(o.photo),1024,.9);if(o.thumb&&assets)return await dl(o.thumb);if(o.thumbData)return await (await fetch(o.thumbData)).blob()}catch(e){}return null}
const ph=(o,label)=>`<div class="ph${o?.bg?' bg':''}">${hasPh(o)?`<img ${imgA(o)} alt="${esc(label||o?.name||'')}" loading="lazy">`:`<span class="ini">${esc((o?.name||'?').trim().charAt(0).toUpperCase()||'?')}</span>`}</div>`;
const mini=o=>`<span class="mini">${hasPh(o)?`<img ${imgA(o)} alt="">`:esc((o?.name||'?').charAt(0))}</span>`;

/* ---------- IA ---------- */
async function ask_ai(prompt,opts={}){if(!sample||!sb||!S.me)throw{code:'off',message:'La IA necesita que inicies sesión'};
  if(!P().aiOk){if(!await ask(`Para esta función se envía a ${CFG.AI_LABEL||'un servicio de IA externo'} el texto necesario${opts.images?' y la foto':''}. ${CFG.AI_NOTICE||''} ¿Aceptás?`,'Aceptar'))throw{code:'not_granted'};await setP({aiOk:true})}
  const images=[];for(const b of opts.images||[]){const d=await toData(await resize(b,1024,.85));images.push({mime:'image/jpeg',data:d.split(',')[1]})}
  const{data,error}=await sb.functions.invoke('ai',{body:{prompt,images,tier:opts.modelTier||'default'}});
  if(error){const st=error.context?.status;let msg=error.message;try{const j=await error.context.json();msg=j.error||msg}catch(e){}throw{code:st===429?'rate_limited':'error',message:msg}}
  const t=String(data?.text||'');const m=t.match(/[\[{][\s\S]*[\]}]/);try{return JSON.parse(m?m[0]:t)}catch(e){throw{code:'error',message:'la respuesta no tuvo el formato esperado'}}}
const aiErr=e=>e?.code==='rate_limited'?(e.message||'Se alcanzó el límite de consultas de IA. Probá más tarde.'):e?.code==='not_granted'?'No se dio permiso para usar la IA.':'La IA no pudo responder: '+(e?.message||'error');
async function canImg(){return !!sample}

/* ---------- métricas ---------- */
function usage(){const u={},last={};vals('looks').filter(l=>l.state==='usado').forEach(l=>(l.items||[]).forEach(r=>{u[r]=(u[r]||0)+1;if(!last[r]||l.date>last[r])last[r]=l.date}));return{u,last}}
function careCost(id){return vals('care').filter(c=>c.item===id).reduce((s,c)=>s+(+c.cost||0),0)}
function cpw(i,U){const n=U.u[i.id]||0;const tot=(+i.price||0)+careCost(i.id);return tot?tot/Math.max(1,n):null}
function dupes(){const g={};mine().forEach(i=>{if(!i.cat||!i.color)return;const k=i.cat+'|'+i.color.trim().toLowerCase()+'|'+(i.sub||'').trim().toLowerCase();(g[k]=g[k]||[]).push(i)});return Object.values(g).filter(a=>a.length>1)}
const loanState=l=>l.status==='prestada'&&l.due&&l.due<today()?'vencida':l.status;
const myLoans=()=>Object.values(S.loans).filter(l=>l.owner===S.me||l.borrower===S.me);
function spent(from,to){return vals('buys').filter(b=>b.date>=from&&b.date<=to).reduce((s,b)=>s+(+b.price||0),0)}
function streak(){const d=new Set(vals('looks').filter(l=>l.state==='usado').map(l=>l.date));let s=0,c=today();if(!d.has(c))c=addDays(c,-1);while(d.has(c)){s++;c=addDays(c,-1)}return s}

function notifs(){const n=[],t=today(),p=P(),off=p.notif||{},U=usage();
  vals('looks').filter(l=>l.state==='planificado'&&(l.date===t||l.date===addDays(t,1))).forEach(l=>n.push(['cal',`Tenés un look planificado para ${l.date===t?'hoy':'mañana'}${l.occ?' ('+l.occ+')':''}.`,'calendario']));
  myLoans().forEach(l=>{const st=loanState(l);
    if(st==='vencida')n.push(['pre',`Préstamo vencido: ${l.itemName} — ${l.owner===S.me?'lo tiene '+famName(l.borrower):'tenés que devolverlo a '+famName(l.owner)}.`,'familia']);
    else if(st==='prestada'&&l.due&&diffDays(t,l.due)<=2)n.push(['pre',`${l.itemName} vence el ${fd(l.due)}.`,'familia']);
    if(l.status==='solicitada'&&l.owner===S.me)n.push(['pre',`${famName(l.borrower)} te pidió prestada: ${l.itemName}.`,'familia'])});
  vals('care').filter(c=>!c.done&&c.next&&c.next<=addDays(t,3)).forEach(c=>n.push(['cui',`${c.type||'Cuidado'}: ${S.items[c.item]?.name||'prenda'} (${fd(c.next)}).`,'cuidado']));
  mine().filter(i=>i.state==='a reparar').forEach(i=>n.push(['cui',`${i.name||'Una prenda'} está marcada para reparar.`,'cuidado']));
  const bm=+p.budgetM||0,ms=t.slice(0,8)+'01';if(bm){const g=spent(ms,t);if(g>=bm*.9)n.push(['gas',`Llevás ${ars(g)} de ${ars(bm)} del presupuesto mensual.`,'compras'])}
  vals('trips').filter(v=>!v.tpl&&v.from>=t&&diffDays(t,v.from)<=7).forEach(v=>{const f=(v.list||[]).filter(x=>!x.packed).length;if(f)n.push(['via',`Viaje a ${v.dest||'tu destino'} en ${diffDays(t,v.from)} días: faltan ${f} cosas en la valija.`,'viajes'])});
  const old=mine().filter(i=>!U.last[i.id]||diffDays(U.last[i.id],t)>90).length;if(old>=3)n.push(['ia',`${old} prendas no se usan hace más de 90 días. Pedile al estilista un look con ellas.`,'estilista']);
  const rev=vals('items').filter(i=>i.rev).length;if(rev)n.push(['ia',`${rev} prendas esperan revisión en la bandeja.`,'closet']);
  return n.filter(x=>off[x[0]]!==false)}

/* ---------- UI base ---------- */
let tT;function toast(m){const e=$('#toast');e.textContent=m;e.hidden=false;clearTimeout(tT);tT=setTimeout(()=>e.hidden=true,3500)}
function modal(title,html,mount){const m=$('#modal');m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Cerrar">×</button></header><div class="mbody">${html}</div></div>`;m.hidden=false;mount&&mount(m.querySelector('.mbody'));setTimeout(()=>m.querySelector('.mbody input,.mbody textarea,.mbody button')?.focus({preventScroll:true}),30)}
function closeModal(){const m=$('#modal');m.hidden=true;m.innerHTML='';render()}
function ask(text,ok='Confirmar'){return new Promise(res=>{const a=$('#ask');a.innerHTML=`<div class="sheet" role="alertdialog" aria-modal="true"><p style="margin-top:0">${esc(text)}</p><div class="row" style="justify-content:flex-end"><button data-r="0">Cancelar</button><button class="pri" data-r="1">${esc(ok)}</button></div></div>`;a.hidden=false;a.querySelector('[data-r="1"]').focus();a.onclick=e=>{const b=e.target.closest('[data-r]');if(!b)return;a.hidden=true;a.innerHTML='';res(b.dataset.r==='1')}})}
const opt=(arr,v)=>arr.map(([k,l])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(l)}</option>`).join('');
const formVals=f=>{const o={};new FormData(f).forEach((v,k)=>o[k]=typeof v==='string'?v.trim():v);f.querySelectorAll('input[type=checkbox][name]').forEach(c=>o[c.name]=c.checked);return o};

let rq=0,pend=false;
function render(){if(rq)return;rq=requestAnimationFrame(()=>{rq=0;draw()})}
function busyField(){const a=document.activeElement;return a&&$('#view').contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pend&&!busyField()){pend=false;render()}},50));
function draw(){if(S.mode==='auth'||S.mode==='mfa'||S.mode==='boot'){$('#nav').innerHTML='';if(!busyField())$('#view').innerHTML=S.mode==='boot'?'<p class="muted">Cargando…</p>':S.mode==='mfa'?V.mfa():V.login();return}
  const n=notifs().length;
  $('#nav').innerHTML=VIEWS.map(([k,l])=>`<a href="#${k}"${S.view===k?' aria-current="page"':''}>${l}${k==='inicio'&&n?`<span class="n">${n}</span>`:''}</a>`).join('');
  if(busyField()){pend=true;return}
  const y=scrollY;$('#view').innerHTML=(V[S.view]||V.inicio)();scrollTo(0,y)}

/* ---------- vistas ---------- */
const V={};
const itemCard=(i,U,extra='')=>{const n=U?.u[i.ref||i.id]||0;const loan=Object.values(S.loans).find(l=>l.itemId===i.id&&l.owner===(i.owner||S.me)&&l.status==='prestada');
  return `<button class="it" data-act="${i.owner?'famItem':'item'}" data-id="${esc(i.ref||i.id)}"><div style="position:relative">${ph(i)}<div class="badges">${i.fav?'<span class="tag acc">♥</span>':''}${i.rev?'<span class="tag warn">revisar</span>':''}${i.share==='usar'?'<span class="tag">compartida</span>':i.share==='ver'?'<span class="tag">visible</span>':''}${loan?'<span class="tag acc">prestada</span>':''}</div></div><div class="nm">${esc(i.name||'Sin nombre')}</div><div class="meta">${esc(CAT[i.cat]||'')}${i.color?' · '+esc(i.color):''}${U?` · ${n} uso${n===1?'':'s'}`:''}${extra}</div></button>`};

V.inicio=()=>{const p=P(),U=usage(),t=today(),ms=t.slice(0,8)+'01',its=mine();
  const looksM=vals('looks').filter(l=>l.state==='usado'&&l.date>=ms).length,g=spent(ms,t),bm=+p.budgetM||0;
  const plan=vals('looks').filter(l=>l.date===t).sort((a,b)=>a.state==='usado'?-1:1)[0];
  const N=notifs();
  const top=its.filter(i=>U.u[i.id]).sort((a,b)=>U.u[b.id]-U.u[a.id]).slice(0,5);
  const idle=its.filter(i=>!U.last[i.id]||diffDays(U.last[i.id],t)>60).slice(0,8);
  const cnt=a=>its.filter(i=>a.includes(i.cat)).length;
  const cols={};its.forEach(i=>{const c=(i.color||'').trim().toLowerCase();if(c)cols[c]=(cols[c]||0)+1});const colT=Object.entries(cols).sort((a,b)=>b[1]-a[1]).slice(0,6),cmax=colT[0]?.[1]||1;
  const game=p.game!==false;
  const forgot=new Set();vals('looks').filter(l=>l.state==='usado'&&l.date>=ms).forEach(l=>(l.items||[]).forEach(r=>{const prev=vals('looks').filter(x=>x.state==='usado'&&x.date<ms&&(x.items||[]).includes(r)).map(x=>x.date).sort().pop();if(!prev||diffDays(prev,ms)>60)forgot.add(r)}));
  const goals=[['Usar 5 prendas olvidadas este mes',forgot.size,5],['Registrar 8 looks este mes',looksM,8]];if(bm)goals.push(['Quedarte dentro del presupuesto',Math.max(0,bm-g),bm]);
  return `<section class="hero"><div class="hero-in"><div><p class="muted" style="margin:0">${new Date().toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'})} · ${season()}</p><h1>Hola${p.name?', '+esc(p.name):''}.</h1><p style="max-width:52ch">${its.length?`Tu closet tiene <b>${its.length}</b> elementos. ${idle.length?`Hay ${idle.length} que no usás hace más de dos meses.`:'Estás aprovechando bien tu guardarropa.'}`:'Empezá cargando tus prendas: una foto alcanza, el resto lo completás después.'}</p>
  <div class="row"><button class="pri" data-act="newItem">Agregar prenda</button><a href="#estilista"><button class="ink" tabindex="-1">Pedir un look</button></a><button data-act="newLook">Registrar look</button></div>
  <div class="kpis"><div><b>${cnt(ROPA)}</b>prendas</div><div><b>${cnt(['cal'])}</b>calzado</div><div><b>${cnt(ACCS)}</b>accesorios</div><div><b>${looksM}</b>looks en ${MES[new Date().getMonth()]}</div><div><b>${ars(g)}</b>gastado este mes${bm?` de ${ars(bm)}`:''}</div></div></div>
  <div>${plan?`<h3>${plan.state==='usado'?'Tu look de hoy':'Planificado para hoy'}${plan.occ?' · '+esc(plan.occ):''}</h3>${collage(plan.items)}<div class="row" style="margin-top:8px">${plan.state!=='usado'?`<button class="sm pri" data-act="wore" data-id="${plan.id}">Lo usé</button>`:''}<button class="sm" data-act="look" data-id="${plan.id}">Ver</button></div>`:
  its.length?`<h3>Sin look para hoy</h3>${collage(idle.slice(0,4).map(i=>i.id))}<p class="cap">Prendas que hace tiempo no usás.</p>`:`<div class="empty">Tu primer look aparecerá acá.</div>`}</div></div></section>
  <div class="cols"><div><div class="sec"><h2>Avisos</h2><span class="muted small">${N.length} pendientes</span></div>${N.length?`<div class="list">${N.map(x=>`<a class="li" href="#${x[2]}" style="text-decoration:none;color:inherit"><span class="tag">${esc(NOTIF.find(c=>c[0]===x[0])[1])}</span><span class="grow small">${esc(x[1])}</span></a>`).join('')}</div>`:'<div class="empty">Todo al día.</div>'}
  ${game?`<div class="sec"><h2>Objetivos</h2><span class="muted small">Racha: ${streak()} día${streak()===1?'':'s'} registrando</span></div><div class="bars">${goals.map(([l,v,m])=>`<div class="b"><span>${esc(l)}</span><span class="track"><i style="width:${Math.min(100,v/m*100)}%"></i></span><span class="small">${l.includes('presupuesto')?ars(v):v+'/'+m}</span></div>`).join('')}</div><p class="note">Opcional: podés desactivar los objetivos en Perfil.</p>`:''}</div>
  <div><div class="sec"><h2>Lo que más usás</h2></div>${top.length?`<div class="bars">${top.map(i=>`<div class="b"><span>${esc(i.name)}</span><span class="track"><i class="ink" style="width:${U.u[i.id]/U.u[top[0].id]*100}%"></i></span><span class="small">${U.u[i.id]}</span></div>`).join('')}</div>`:'<p class="muted">Registrá looks en el calendario para ver tus prendas más usadas.</p>'}
  <div class="sec"><h2>Colores predominantes</h2></div>${colT.length?`<div class="bars">${colT.map(([c,n])=>`<div class="b"><span>${esc(c)}</span><span class="track"><i style="width:${n/cmax*100}%"></i></span><span class="small">${n}</span></div>`).join('')}</div>`:'<p class="muted">Aparecerán al cargar prendas con color.</p>'}
  ${dupes().length?`<div class="sec"><h2>Posibles duplicados</h2></div><div class="list">${dupes().slice(0,4).map(a=>`<div class="li">${a.slice(0,3).map(mini).join('')}<span class="grow small">${a.length}× ${esc(CAT[a[0].cat])} ${esc(a[0].color)}</span></div>`).join('')}</div>`:''}</div></div>`};

function collage(refs){refs=refs||[];if(!refs.length)return '<div class="empty">Sin prendas</div>';
  return `<div class="collage">${refs.map(r=>{const x=resolve(r);return `<div>${ph(x)}<div class="cap">${esc(x?.name||'')}${x?.owner&&x.owner!==S.me?' · de '+esc(famName(x.owner)):''}</div></div>`}).join('')}</div><p class="cap">Collage con fotos reales de tu inventario.</p>`}

V.closet=()=>{const U=usage(),f=S.f,q=f.q.toLowerCase();
  const rev=vals('items').filter(i=>i.rev);
  let list=f.fam?famUsable().concat(Object.values(S.fam).filter(x=>x.uid!==S.me).flatMap(x=>(x.items||[]).filter(i=>i.share==='ver').map(i=>({...i,ref:x.uid+':'+i.id,owner:x.uid})))):mine();
  list=list.filter(i=>(!f.cat||i.cat===f.cat)&&(!q||[i.name,i.color,i.brand,i.sub,i.tags,i.style].join(' ').toLowerCase().includes(q)));
  list.sort((a,b)=>(b.fav?1:0)-(a.fav?1:0)||String(a.name).localeCompare(b.name));
  return `<div class="sec" style="margin-top:0"><h1 style="margin:0">${f.fam?'Closet de la familia':'Mi closet'}</h1><div class="row"><button class="pri" data-act="newItem">Agregar prenda</button><button data-act="multi">Carga múltiple</button>${mine().some(i=>hasPh(i)&&!i.t1&&!i.d1)?`<button data-act="bgAll" ${S.bgAllBusy?'disabled':''}>${S.bgAllBusy?'<span class="spin"></span> Quitando fondos…':'Quitar fondo a todas'}</button>`:''}<input type="file" id="multiIn" accept="image/*" multiple hidden></div></div>
  ${rev.length&&!f.fam?`<div class="card" style="margin-bottom:18px;background:var(--field);border:0"><div class="row sp"><h3 style="margin:0">Bandeja de revisión · ${rev.length}</h3><span class="small muted">Confirmá cada prenda antes de que entre al inventario.</span></div><div class="grid" style="margin-top:12px">${rev.map(i=>itemCard(i)).join('')}</div></div>`:''}
  <div class="row" style="margin-bottom:10px"><input type="search" id="q" placeholder="Buscar por nombre, color, marca, etiqueta…" value="${esc(f.q)}" style="flex:1 1 240px" aria-label="Buscar"><button data-act="toggleFam" aria-pressed="${f.fam}">${f.fam?'Ver mi closet':'Ver lo compartido por la familia'}</button></div>
  <div class="chips" role="group" aria-label="Categorías"><button data-act="cat" data-id="" aria-pressed="${!f.cat}">Todo</button>${CATS.map(([k,l])=>`<button data-act="cat" data-id="${k}" aria-pressed="${f.cat===k}">${l}</button>`).join('')}</div>
  <p class="muted small">${list.length} elementos</p>
  ${list.length?`<div class="grid">${list.map(i=>itemCard(i,f.fam?null:U,i.owner?' · de '+esc(famName(i.owner)):'')).join('')}</div>`:`<div class="empty">${f.fam?'Nadie de la familia compartió prendas todavía.':'No hay prendas con ese filtro. Tocá “Agregar prenda” para empezar.'}</div>`}`};

const famSetupV=()=>`<h1>Familia</h1><p class="muted" style="max-width:70ch;margin-top:-6px">Creá el grupo familiar o unite con el código que te pasaron. Crear el grupo no da acceso a los datos privados de nadie.</p>
  <div class="cols"><form id="famNewF" class="card form"><h3 class="full" style="margin:0">Crear una familia</h3><label class="full">Nombre del grupo<input name="name" required maxlength="80" placeholder="Familia García"></label><button class="pri full">Crear</button></form>
  <form id="famJoinF" class="card form"><h3 class="full" style="margin:0">Unirme con un código</h3><label class="full">Código de invitación<input name="code" required autocapitalize="characters" autocomplete="off" placeholder="ABCD1234"></label><button class="ink full">Unirme</button></form></div>`;
V.login=()=>`<section class="hero" style="margin-bottom:0;min-height:calc(100dvh - 60px)"><div class="hero-in"><div><h1>Closet Familiar</h1><p style="max-width:44ch">Tu guardarropa digital, privado y sincronizado en iPhone, Samsung, Mac y la web. Compartí con tu familia solo lo que elijas.</p></div>
  <form id="loginF" class="card form" style="max-width:440px;width:100%"><label class="full">Email<input name="email" type="email" autocomplete="email" required></label><label class="full">Contraseña<input name="pass" type="password" autocomplete="current-password"></label>
  <button class="pri full">Ingresar</button><button class="full" type="button" data-act="signup">Crear cuenta</button>
  ${CFG.GOOGLE_LOGIN!==false?'<button class="ink full" type="button" data-act="oauth" data-id="google">Continuar con Google</button>':''}${CFG.APPLE_LOGIN?'<button class="ink full" type="button" data-act="oauth" data-id="apple">Continuar con Apple</button>':''}
  <button class="sm full" type="button" data-act="forgot" style="border:0">Olvidé mi contraseña</button><button class="sm full" type="button" data-act="localOnly" style="border:0">Probar sin cuenta (solo en este dispositivo)</button>
  <p class="full small" id="loginMsg" role="status" style="margin:0"></p></form></div></section>`;
V.mfa=()=>`<section class="hero" style="margin-bottom:0"><div class="hero-in"><div><h1>Verificación en dos pasos</h1><p>Ingresá el código de 6 dígitos de tu app de autenticación.</p></div><form id="mfaF" class="card form" style="max-width:420px"><label class="full">Código<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><button class="pri full">Verificar</button><button class="sm full" type="button" data-act="logout" style="border:0">Usar otra cuenta</button><p class="full small" id="mfaMsg" style="margin:0"></p></form></div></section>`;
V.estilista=()=>{const c=(S.chat.c?.msgs)||[],x=S.lookCtx,cur=S.cur;
  return `<div class="cols" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))"><div><h1>Tu estilista</h1><p class="muted" style="margin-top:-6px">Recomienda looks solo con prendas que tenés (y las que la familia te comparte). Nunca registra un uso sin tu confirmación.</p>
  <div class="form" style="margin-bottom:12px"><label>Ocasión<input id="cxOcc" value="${esc(x.occ)}" placeholder="trabajo, cumpleaños, salida…"></label><label>Temperatura (°C)<input id="cxTemp" inputmode="numeric" value="${esc(x.temp)}" placeholder="ej. 18"></label><label>Clima<select id="cxRain">${opt([['','Sin indicar'],['sol','Soleado'],['nublado','Nublado'],['lluvia','Lluvia'],['viento','Viento']],x.rain)}</select></label></div>
  <div class="card"><div class="chat" id="chatBox">${c.length?c.map(m=>`<div class="msg ${m.r==='u'?'u':'a'}">${esc(m.t)}</div>`).join(''):`<div class="msg a">¡Hola! Contame para qué ocasión querés vestirte, o tocá “Proponeme un look”.${sample?'':'\n\n(La IA no está disponible acá: usaré sugerencias automáticas según temporada, clima y prendas poco usadas.)'}</div>`}${S.chatBusy?'<div class="msg a"><span class="spin"></span> Pensando…</div>':''}</div>
  <form id="chatF" class="row" style="margin-top:10px"><input id="chatIn" placeholder="Ej: algo cómodo pero arreglado para una cena" aria-label="Mensaje" style="flex:1 1 220px"><button class="pri" ${S.chatBusy?'disabled':''}>Enviar</button></form>
  <div class="row" style="margin-top:8px"><button class="sm" data-act="propose" ${S.chatBusy?'disabled':''}>Proponeme un look</button><button class="sm" data-act="missing" ${S.chatBusy||!sample?'disabled':''}>¿Qué me falta?</button><button class="sm" data-act="clearChat">Borrar conversación</button></div></div></div>
  <div><h2>Look propuesto</h2>${cur?`${collage(cur.items)}${cur.why?`<p><b>Por qué:</b> ${esc(cur.why)}</p>`:''}${cur.auto?'<p class="note">Sugerencia automática (sin IA).</p>':''}
  <div class="row"><button class="pri" data-act="likeLook">Me gusta, guardar</button><button data-act="noLook">No me convence</button><button data-act="altLook">Cambiar una prenda</button></div>
  <div class="row" style="margin-top:8px"><label style="flex:1 1 160px">Planificar para<input type="date" id="planDate" value="${today()}"></label><button data-act="planCur" style="align-self:end">Planificar</button><button data-act="woreCur" style="align-self:end">Lo usé hoy</button></div>`:'<div class="empty">Cuando el estilista proponga un look, lo vas a ver acá armado con tus fotos reales.</div>'}</div></div>`};

V.calendario=()=>{const t=today();if(!S.cal){const d=new Date();S.cal={y:d.getFullYear(),m:d.getMonth()}}const{y,m}=S.cal;
  const first=new Date(y,m,1),start=new Date(y,m,1-((first.getDay()+6)%7));const days=[];for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);days.push(d)}
  const by={};vals('looks').forEach(l=>(by[l.date]=by[l.date]||[]).push(l));
  const trips=vals('trips').filter(v=>!v.tpl&&v.from);
  const sel=S.calSel||t,sl=(by[sel]||[]);
  return `<div class="sec" style="margin-top:0"><h1 style="margin:0">${MES[m][0].toUpperCase()+MES[m].slice(1)} ${y}</h1><div class="row"><button data-act="calMove" data-id="-1" aria-label="Mes anterior">‹</button><button data-act="calMove" data-id="0">Hoy</button><button data-act="calMove" data-id="1" aria-label="Mes siguiente">›</button><button class="pri" data-act="newLook">Registrar look</button></div></div>
  <div class="cal">${['lu','ma','mi','ju','vi','sá','do'].map(d=>`<div class="h">${d}</div>`).join('')}${days.map(d=>{const k=ymd(d),ls=by[k]||[],tr=trips.some(v=>k>=v.from&&k<=(v.to||v.from));
   return `<button class="day${d.getMonth()!==m?' out':''}${k===t?' today':''}${tr?' trip':''}" data-act="calDay" data-id="${k}" aria-label="${fd(k)}${ls.length?', '+ls.length+' looks':''}"${k===sel?' style="outline:2px solid var(--ink)"':''}><span>${d.getDate()}</span><span class="th">${ls.slice(0,2).flatMap(l=>(l.items||[]).slice(0,3).map(r=>{const x=resolve(r);return `<span class="${l.state==='usado'?'us':'pl'}">${hasPh(x)?`<img ${imgA(x)} alt="">`:''}</span>`})).join('')}</span></button>`}).join('')}</div>
  <p class="note">Borde punteado: planificado · borde lleno: usado · fondo rosa: viaje.</p>
  <div class="sec"><h2>${fd(sel)}</h2><button class="sm" data-act="newLook" data-id="${sel}">Agregar look este día</button></div>
  ${sl.length?`<div class="cols">${sl.map(l=>`<div class="card"><div class="row sp"><b>${esc(l.occ||'Look')}</b><span class="tag ${l.state==='usado'?'ok':l.state==='idea'?'':'warn'}">${esc(l.state)}</span></div>${collage(l.items)}${l.comment?`<p class="small">${esc(l.comment)}</p>`:''}<div class="row">${l.state!=='usado'?`<button class="sm pri" data-act="wore" data-id="${l.id}">Lo usé</button>`:''}<button class="sm" data-act="look" data-id="${l.id}">Editar</button></div></div>`).join('')}</div>`:'<p class="muted">Sin looks este día. El registro es opcional: anotá solo lo que quieras.</p>'}
  ${trips.filter(v=>sel>=v.from&&sel<=(v.to||v.from)).map(v=>`<p>✈ Viaje a <b>${esc(v.dest)}</b> · <a href="#viajes">ver valija</a></p>`).join('')}`};

V.familia=()=>{if(S.mode!=='cloud')return `<h1>Familia</h1><div class="card" style="background:var(--field);border:0"><p style="margin-top:0">Para compartir prendas, looks y préstamos con tu familia, cada integrante necesita su cuenta.</p>${S.noCfg?'<p class="small">La app todavía no está conectada a un servidor (ver LEEME.md).</p>':'<button class="pri" data-act="goLogin">Iniciar sesión o crear cuenta</button>'}</div>`;
  if(!S.family)return famSetupV();
  const fam=Object.values(S.fam).filter(f=>f.uid!==S.me),L=myLoans().sort((a,b)=>(a.due||'')<(b.due||'')?-1:1),allL=Object.values(S.loans);
  const looks=fam.flatMap(f=>(f.looks||[]).map(l=>({...l,uid:f.uid}))).sort((a,b)=>a.date<b.date?1:-1).slice(0,24);
  return `<h1>Familia</h1><p class="muted" style="max-width:70ch;margin-top:-6px">Cada integrante tiene su espacio privado. Acá solo ves lo que cada uno decidió compartir. Crear el grupo no da acceso a los datos de nadie.</p>
  <div class="card" style="background:var(--field);border:0"><div class="row sp"><div><b>${esc(S.family.name)}</b><br><span class="small">Código de invitación: <b style="font-size:20px;letter-spacing:2px">${esc(S.family.code)}</b></span></div><div class="row"><button class="sm pri" data-act="famInvite">Invitar</button><button class="sm" data-act="famRenew">Nuevo código</button><button class="sm" data-act="famLeave">Salir de la familia</button></div></div><p class="note">Pasale el enlace de la app y el código a cada integrante. Al salir, se deja de compartir lo tuyo; tus datos privados no se tocan.</p></div>
  ${(S.members||[]).filter(u=>u!==S.me&&!S.fam[u]).length?`<p class="small muted">${(S.members||[]).filter(u=>u!==S.me&&!S.fam[u]).length} integrante(s) se unieron pero todavía no abrieron la app.</p>`:''}
  <div class="sec"><h2>Integrantes</h2></div>${fam.length?`<div class="list">${fam.map(f=>`<div class="li"><span class="mini">${esc((f.name||'?').charAt(0))}</span><span class="grow"><b>${esc(f.name)}</b><br><span class="small muted">${(f.items||[]).length} prendas compartidas · ${(f.wish||[]).length} en su wishlist</span></span><button class="sm" data-act="famCloset" data-id="${esc(f.uid)}">Ver prendas</button></div>`).join('')}</div>`:'<div class="empty">Todavía no hay otros integrantes. Tocá “Invitar” y mandales el enlace con el código.</div>'}
  <div class="sec"><h2>Préstamos</h2><button class="sm" data-act="newLoan">Prestar una prenda</button></div>
  ${L.length?`<div class="list">${L.map(l=>{const st=loanState(l),own=l.owner===S.me;return `<div class="li">${mini(l)}<span class="grow"><b>${esc(l.itemName)}</b><br><span class="small muted">${own?'Prestada a '+esc(famName(l.borrower)):'Te la prestó '+esc(famName(l.owner))} · desde ${fd(l.start)}${l.due?' · devolver el '+fd(l.due):''}</span></span><span class="tag ${st==='vencida'?'bad':st==='devuelta'?'ok':st==='prestada'||st==='solicitada'?'warn':''}">${esc(st)}</span>
   <span class="row">${l.status==='solicitada'&&own?`<button class="sm pri" data-act="loanAccept" data-id="${l.id}">Aceptar</button>`:''}${l.status==='prestada'?`<button class="sm" data-act="loanReturn" data-id="${l.id}">Devuelta</button>`:''}${l.status==='prestada'&&own?`<button class="sm" data-act="loanRenew" data-id="${l.id}">Renovar</button>`:''}${l.status==='prestada'||l.status==='solicitada'?`<button class="sm" data-act="loanCancel" data-id="${l.id}">Cancelar</button>`:''}<button class="sm" data-act="loanHist" data-id="${l.id}">Historial</button></span></div>`}).join('')}</div>`:'<p class="muted">Sin préstamos activos.</p>'}
  ${allL.filter(l=>l.status==='prestada'&&l.owner!==S.me&&l.borrower!==S.me).length?`<p class="small muted">Otras prendas prestadas en la familia: ${allL.filter(l=>l.status==='prestada'&&l.owner!==S.me&&l.borrower!==S.me).map(l=>esc(l.itemName)+' (la tiene '+esc(famName(l.borrower))+')').join(', ')}</p>`:''}
  <div class="sec"><h2>Looks compartidos</h2></div>${looks.length?`<div class="cols">${looks.map(l=>`<div class="card"><div class="row sp"><b>${esc(famName(l.uid))}</b><span class="small muted">${fd(l.date)}${l.occ?' · '+esc(l.occ):''}</span></div><div class="collage" style="margin-top:8px">${(l.items||[]).map(x=>`<div>${ph(x)}</div>`).join('')}</div>${l.comment?`<p class="small">${esc(l.comment)}</p>`:''}<button class="sm" data-act="inspo" data-id="${esc(l.uid+'|'+l.id)}">Guardar como inspiración</button></div>`).join('')}</div>`:'<p class="muted">Nadie compartió looks todavía.</p>'}
  <div class="sec"><h2>Wishlists para regalar</h2></div>${fam.some(f=>(f.wish||[]).length)?fam.filter(f=>(f.wish||[]).length).map(f=>`<h3>${esc(f.name)}</h3><div class="list">${f.wish.map(w=>{const g=S.gifts[f.uid+'_'+w.id];return `<div class="li">${mini(w)}<span class="grow"><b>${esc(w.name)}</b><br><span class="small muted">${w.price?ars(w.price):''} ${esc(w.store||'')} ${w.link?`· <a href="${esc(w.link)}" target="_blank" rel="noopener">ver</a>`:''}</span></span>${g?(g.by===S.me?`<button class="sm" data-act="unreserve" data-id="${esc(f.uid+'_'+w.id)}">Reservado por vos · quitar</button>`:`<span class="tag">reservado por ${esc(famName(g.by))}</span>`):`<button class="sm" data-act="reserve" data-id="${esc(f.uid+'|'+w.id)}">Lo regalo yo</button>`}</div>`}).join('')}</div>`).join(''):'<p class="muted">Cuando alguien comparta su wishlist, vas a poder reservar regalos sin que esa persona lo vea.</p>'}`};

V.compras=()=>{const t=S.tab.compras;return `<h1>Compras</h1><div class="tabs2">${[['gastos','Gastos y presupuesto'],['wish','Wishlist'],['asesor','Asesor de compras']].map(([k,l])=>`<button data-act="tabC" data-id="${k}" aria-pressed="${t===k}">${l}</button>`).join('')}</div>${t==='wish'?wishV():t==='asesor'?asesorV():gastosV()}`};
function gastosV(){const p=P(),t=today(),y=t.slice(0,4),ms=t.slice(0,8)+'01',gm=spent(ms,t),gy=spent(y+'-01-01',t),bm=+p.budgetM||0,by=+p.budgetY||0,U=usage();
  const bs=vals('buys').sort((a,b)=>a.date<b.date?1:-1);const cat={};bs.filter(b=>b.date>=y).forEach(b=>cat[b.cat||'acc']=(cat[b.cat||'acc']||0)+(+b.price||0));const cm=Math.max(1,...Object.values(cat));
  const seas={};bs.filter(b=>b.date>=y).forEach(b=>{const s=season(pd(b.date));seas[s]=(seas[s]||0)+(+b.price||0)});
  const cp=mine().map(i=>({i,c:cpw(i,U),n:U.u[i.id]||0})).filter(x=>x.c!==null).sort((a,b)=>b.c-a.c);
  const bar=(g,b)=>`<span class="track"><i class="${b&&g>b?'over':''}" style="width:${b?Math.min(100,g/b*100):0}%"></i></span>`;
  return `<div class="cols"><div class="card"><h3>Presupuesto</h3><div class="bars"><div class="b"><span>${MES[new Date().getMonth()]}</span>${bar(gm,bm)}<span class="small">${ars(gm)}${bm?' / '+ars(bm):''}</span></div><div class="b"><span>Año ${y}</span>${bar(gy,by)}<span class="small">${ars(gy)}${by?' / '+ars(by):''}</span></div></div>
  <form id="budF" class="form" style="margin-top:10px"><label>Mensual (ARS)<input name="budgetM" inputmode="numeric" value="${esc(p.budgetM||'')}"></label><label>Anual (ARS)<input name="budgetY" inputmode="numeric" value="${esc(p.budgetY||'')}"></label><button class="full">Guardar presupuesto</button></form><p class="note">Tu presupuesto es privado.</p></div>
  <div class="card"><h3>Gasto ${y} por categoría</h3>${Object.keys(cat).length?`<div class="bars">${Object.entries(cat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="b"><span>${esc(CAT[k]||k)}</span><span class="track"><i style="width:${v/cm*100}%"></i></span><span class="small">${ars(v)}</span></div>`).join('')}</div>`:'<p class="muted">Sin compras este año.</p>'}
  ${Object.keys(seas).length?`<p class="small muted">Por temporada: ${Object.entries(seas).map(([s,v])=>esc(s)+' '+ars(v)).join(' · ')}</p>`:''}</div></div>
  <div class="sec"><h2>Historial de compras</h2><div class="row"><button class="pri" data-act="newBuy">Agregar compra</button><button data-act="ticket" ${sample?'':'disabled'}>Leer ticket con IA</button><input type="file" id="ticketIn" accept="image/*" hidden></div></div>
  ${bs.length?`<div class="list">${bs.map(b=>`<button class="li it" data-act="buy" data-id="${b.id}" style="display:flex"><span class="grow"><b>${esc(b.desc||'Compra')}</b><br><span class="small muted">${fd(b.date)} · ${esc(b.store||'')} · ${esc(CAT[b.cat]||'')}${b.est?' · <span class="est">datos estimados</span>':''}</span></span><b>${ars(b.price)}</b></button>`).join('')}</div>`:'<div class="empty">Registrá compras a mano o leyendo un ticket.</div>'}
  <div class="sec"><h2>Costo por uso</h2><span class="small muted">(precio + mantenimiento) ÷ usos registrados</span></div>
  ${cp.length?`<div class="list">${cp.slice(0,12).map(x=>`<div class="li">${mini(x.i)}<span class="grow">${esc(x.i.name)}<br><span class="small muted">${x.n} usos</span></span><b>${ars(x.c)}</b>${x.n<2?'<span class="tag warn">poco usada</span>':''}</div>`).join('')}</div>`:'<p class="muted">Cargá el precio de tus prendas para calcularlo.</p>'}`}
function wishV(){const w=vals('wish').sort((a,b)=>(a.bought?1:0)-(b.bought?1:0)||({alta:0,media:1,baja:2}[a.prio]??1)-({alta:0,media:1,baja:2}[b.prio]??1));
  return `<div class="sec" style="margin-top:0"><p class="muted" style="margin:0">Guardá lo que te gustaría comprar. Si la compartís, la familia puede reservarte regalos sin que vos lo veas.</p><button class="pri" data-act="newWish">Agregar a la wishlist</button></div>
  ${w.length?`<div class="grid">${w.map(x=>`<button class="it" data-act="wish" data-id="${x.id}"><div style="position:relative">${ph(x)}<div class="badges">${x.prio?`<span class="tag ${x.prio==='alta'?'acc':''}">${esc(x.prio)}</span>`:''}${x.shared?'<span class="tag">compartida</span>':''}${x.bought?'<span class="tag ok">comprado</span>':''}</div></div><div class="nm">${esc(x.name)}</div><div class="meta">${x.price?ars(x.price):''} ${esc(x.store||'')}${(x.hist||[]).length>1?` · ${+x.hist.at(-1).p<+x.hist.at(-2).p?'bajó':'cambió'} de precio`:''}</div></button>`).join('')}</div>`:'<div class="empty">Tu wishlist está vacía.</div>'}`}
function asesorV(){const r=S.adv;return `<div class="cols"><div class="card"><h3>¿Lo compro?</h3><p class="small muted" style="margin-top:0">Subí una foto o describí el producto. El asesor lo compara con tu closet, tu estilo y tu presupuesto. No vende nada ni inventa datos que no puede ver.</p>
  <form id="advF" class="form"><label class="full">Foto del producto<input type="file" name="photo" accept="image/*"></label><label class="full">Descripción<input name="desc" placeholder="Ej: campera de jean celeste oversize"></label><label>Precio (ARS)<input name="price" inputmode="numeric"></label><label>Categoría<select name="cat">${opt([['','Sin indicar'],...CATS],'')}</select></label><label>Color<input name="color"></label><label class="full">Enlace (opcional)<input name="link" type="url" placeholder="https://"></label><button class="pri full" ${S.advBusy?'disabled':''}>${S.advBusy?'<span class="spin"></span> Analizando…':'Analizar'}</button></form>
  <p class="note">${sample?`La foto y la descripción se envían a ${esc(CFG.AI_LABEL||'el servicio de IA')} solo para este análisis. El asesor no abre enlaces: si no ve un dato, lo dice.`:'Sin IA: el análisis usa reglas simples (similares por categoría y color, presupuesto).'}</p></div>
  <div>${r?`<div class="card"><div class="verdict">${esc(r.veredicto)}</div><p>${esc(r.explicacion)}</p>${r.similares?.length?`<h3>Ya tenés algo parecido</h3>${collage(r.similares)}`:''}${r.looks!=null?`<p><b>Looks nuevos estimados:</b> ${esc(r.looks)}</p>`:''}${r.cpw?`<p><b>Costo por uso estimado:</b> ${esc(r.cpw)}</p>`:''}${r.noVerificado?`<p class="small muted"><b>No pude verificar:</b> ${esc(r.noVerificado)}</p>`:''}<p class="note">${r.auto?'Análisis automático sin IA.':'Estimaciones de IA: tomalas como orientación.'}</p><button class="sm" data-act="advWish">Guardar en wishlist</button></div>`:'<div class="empty">El resultado aparecerá acá.</div>'}</div></div>`}

V.viajes=()=>{const tr=vals('trips').filter(v=>!v.tpl).sort((a,b)=>a.from<b.from?1:-1),tp=vals('trips').filter(v=>v.tpl);
  return `<div class="sec" style="margin-top:0"><h1 style="margin:0">Viajes y valijas</h1><button class="pri" data-act="newTrip">Nuevo viaje</button></div>
  ${tp.length?`<p class="small">Plantillas: ${tp.map(v=>`<button class="sm" data-act="fromTpl" data-id="${v.id}">${esc(v.dest||'Plantilla')}</button>`).join(' ')}</p>`:''}
  ${tr.length?`<div class="cols">${tr.map(v=>{const l=v.list||[],pk=l.filter(x=>x.packed).length;return `<div class="card"><div class="row sp"><h3 style="margin:0">${esc(v.dest||'Viaje')}</h3><span class="small muted">${fd(v.from)} – ${fd(v.to)}</span></div><p class="small muted">${esc(v.acts||'')}${v.weather?' · Clima: '+esc(v.weather):''}</p><div class="bars"><div class="b"><span>Valija</span><span class="track"><i style="width:${l.length?pk/l.length*100:0}%"></i></span><span class="small">${pk}/${l.length}</span></div></div><div class="collage" style="margin-top:8px">${l.filter(x=>x.ref).slice(0,8).map(x=>`<div>${ph(resolve(x.ref))}</div>`).join('')||'<span class="small muted">Sin prendas elegidas</span>'}</div><div class="row" style="margin-top:10px"><button class="sm pri" data-act="trip" data-id="${v.id}">Abrir valija</button></div></div>`}).join('')}</div>`:'<div class="empty">Creá un viaje para armar la valija con prendas de tu closet.</div>'}`};

V.cuidado=()=>{const c=vals('care').sort((a,b)=>(a.done?1:0)-(b.done?1:0)||((a.next||a.date||'')<(b.next||b.date||'')?-1:1)),rep=mine().filter(i=>i.state==='a reparar'||i.state==='gastado');
  const mats=[...new Set(mine().map(i=>(i.material||'').toLowerCase()).filter(m=>Object.keys(CARE).some(k=>m.includes(k))))];
  return `<div class="sec" style="margin-top:0"><h1 style="margin:0">Cuidado de prendas</h1><button class="pri" data-act="newCare">Registrar cuidado</button></div>
  ${rep.length?`<div class="card" style="background:var(--field);border:0"><h3>Necesitan atención</h3><div class="list">${rep.map(i=>`<div class="li">${mini(i)}<span class="grow">${esc(i.name)}</span><span class="tag ${i.state==='a reparar'?'bad':'warn'}">${esc(i.state)}</span><button class="sm" data-act="newCare" data-id="${i.id}">Agendar</button></div>`).join('')}</div></div>`:''}
  <div class="sec"><h2>Recordatorios e historial</h2><span class="small muted">Gasto total: ${ars(c.reduce((s,x)=>s+(+x.cost||0),0))}</span></div>
  ${c.length?`<div class="list">${c.map(x=>{const i=S.items[x.item];return `<div class="li">${mini(i)}<span class="grow"><b>${esc(x.type)}</b> · ${esc(i?.name||'Prenda')}<br><span class="small muted">${x.done?'Hecho el '+fd(x.date):'Para el '+fd(x.next||x.date)}${x.cost?' · '+ars(x.cost):''}${x.notes?' · '+esc(x.notes):''}</span></span>${!x.done?`<button class="sm pri" data-act="careDone" data-id="${x.id}">Hecho</button>`:''}<button class="sm" data-act="care" data-id="${x.id}">Editar</button></div>`}).join('')}</div>`:'<div class="empty">Sin registros. Agendá lavados, tintorería o arreglos.</div>'}
  <div class="sec"><h2>Consejos por material</h2></div><div class="cols">${(mats.length?Object.entries(CARE).filter(([k])=>mats.some(m=>m.includes(k))):Object.entries(CARE).slice(0,6)).map(([k,v])=>`<div class="card"><b>${esc(k[0].toUpperCase()+k.slice(1))}</b><p class="small" style="margin:4px 0 0">${esc(v)}</p></div>`).join('')}</div>
  <p class="note">Consejos generales: priorizá siempre la etiqueta de la prenda.</p>`};

V.perfil=()=>{const p=P(),st=p.styles||[],mem=vals('memo').sort((a,b)=>b.upd-a.upd),off=p.notif||{};
  return `<h1>Perfil</h1><div class="cols"><div><form id="profF" class="card form"><label class="full">Tu nombre visible para la familia<input name="name" value="${esc(p.name||S.profName||'')}"></label><label>Tono del estilista<select name="tone">${opt(TONOS.map(t=>[t,t[0].toUpperCase()+t.slice(1)]),p.tone||'cercano')}</select></label><label>Talles habituales<input name="sizes" value="${esc(p.sizes||'')}" placeholder="M, 40, 38"></label><label class="full">Colores que te gustan<input name="likes" value="${esc(p.likes||'')}"></label><label class="full">Colores o cortes que evitás<input name="avoid" value="${esc(p.avoid||'')}"></label><label class="full">Algo más sobre tu estilo (opcional)<textarea name="about">${esc(p.about||'')}</textarea></label><label class="chk full"><input type="checkbox" data-act="autoBgT" ${autoBg()?'checked':''}> Quitar el fondo automáticamente al cargar fotos</label><label class="chk full"><input type="checkbox" name="game" ${p.game!==false?'checked':''}> Mostrar objetivos y rachas</label><button class="pri full">Guardar perfil</button></form>
  <h2 style="margin-top:28px">Tu estilo</h2><p class="small muted" style="margin-top:-6px">Elegí los que te representen (podés combinar varios).</p><div class="styles">${STYLES.map(([n,c])=>{const[a,b]=c.split(',');return `<button data-act="style" data-id="${n}" aria-pressed="${st.includes(n)}"><div class="sw" style="background:linear-gradient(135deg,${a} 0 55%,${b} 55%)"></div><span>${n}</span></button>`}).join('')}</div>
  <div class="card" style="margin-top:14px"><b>Perfil de estilo</b><p class="small">${esc(p.summary||'Todavía no generaste tu perfil.')}</p><button class="sm" data-act="genProfile" ${sample?'':'disabled'}>${S.profBusy?'<span class="spin"></span>':''} Generar con IA</button></div></div>
  <div><h2>Lo que el estilista aprendió</h2><p class="small muted" style="margin-top:-6px">Memoria solo tuya. Podés corregir o borrar cualquier dato.</p><div class="list">${mem.map(m=>`<div class="li"><span class="grow small">${esc(m.t)}</span><button class="sm" data-act="memEdit" data-id="${m.id}">Editar</button><button class="sm" data-act="memDel" data-id="${m.id}">Borrar</button></div>`).join('')||'<p class="muted">Nada aprendido todavía.</p>'}</div>
  <form id="memF" class="row" style="margin-top:8px"><input name="t" placeholder="Agregar una preferencia, ej: no uso tacos" style="flex:1 1 200px" aria-label="Nueva preferencia"><button>Agregar</button></form>${mem.length?'<button class="sm" data-act="memClear" style="margin-top:8px">Borrar toda la memoria</button>':''}
  <h2 style="margin-top:28px">Notificaciones</h2><div class="card">${NOTIF.map(([k,l])=>`<label class="chk"><input type="checkbox" data-act="notif" data-id="${k}" ${off[k]!==false?'checked':''}> ${l}</label>`).join('')}<p class="note">Se muestran en Avisos (Inicio). Sin publicidad.</p></div>
  <h2 style="margin-top:28px">Cuenta y seguridad</h2><div class="card">${S.mode==='cloud'?`<p class="small" style="margin-top:0">Sesión iniciada como <b>${esc(S.email)}</b>.</p>
  <div class="row"><button data-act="mfa">${S.mfaF?'Desactivar':'Activar'} verificación en dos pasos</button><button data-act="chgPass">Cambiar contraseña</button>${CFG.GOOGLE_LOGIN!==false?'<button data-act="linkGoogle">Vincular mi cuenta de Google</button>':''}</div>
  <div class="row" style="margin-top:8px"><button data-act="logout">Cerrar sesión</button><button data-act="logoutAll">Cerrar sesión en todos los dispositivos</button></div><div class="card" style="margin-top:14px"><b>Diagnóstico</b><p class="small">Si no se cargan las fotos o no se guarda algo, tocá este botón: prueba la conexión y te dice qué falla.</p><button class="sm" data-act="diag">Probar conexión</button><pre id="diagOut" class="small" style="white-space:pre-wrap;margin:8px 0 0"></pre></div>`:`<p class="small" style="margin-top:0">Estás usando la app sin cuenta: tus datos quedan solo en este dispositivo.</p>${S.noCfg?'':'<button class="pri" data-act="goLogin">Iniciar sesión o crear cuenta</button>'}`}</div>
  <h2 style="margin-top:28px">Datos y dispositivos</h2><div class="card"><p class="small" style="margin-top:0">Estado: <b>${S.mode==='cloud'?'sincronizado en la nube':'solo en este dispositivo'}</b>. ${S.mode==='cloud'?'Entrá con la misma cuenta en iPhone, Samsung, Mac o cualquier navegador y vas a ver todo.':''}</p>
  <div class="row"><button data-act="export">Exportar copia</button><button data-act="import">Importar copia</button><input type="file" id="impIn" accept="application/json,.json" hidden>${S.canInstall?'<button class="pri" data-act="install">Instalar la app</button>':''}</div>
  <p class="note">Respaldo en Google Drive: tocá “Exportar copia” y, en el celular, elegí Drive; en la computadora, subí el archivo a drive.google.com. Las fotos quedan en la nube de la app; la copia guarda sus referencias.</p>
  <details style="margin-top:10px"><summary class="small"><b>Cómo instalarla en cada dispositivo</b></summary><ul class="small"><li><b>iPhone:</b> abrila en Safari → botón Compartir → “Agregar a inicio”.</li><li><b>Samsung / Android:</b> abrila en Chrome o Samsung Internet → menú → “Instalar app” o “Agregar a pantalla de inicio”.</li><li><b>MacBook:</b> en Safari → Archivo → “Agregar al Dock”; en Chrome → ícono de instalar en la barra de direcciones.</li></ul></details>
  <div class="row" style="margin-top:10px"><button class="sm" data-act="wipe" style="color:var(--bad)">Borrar todos mis datos</button>${S.mode==='cloud'?'<button class="sm" data-act="delAccount" style="color:var(--bad)">Eliminar mi cuenta</button>':''}</div></div>
  <details class="card" style="margin-top:14px"><summary><b>Privacidad y seguridad</b></summary><p class="small">Tus prendas, looks, compras, presupuesto, conversaciones y memoria se guardan en tu espacio privado: la base de datos no deja que el resto de la familia ni quien creó el grupo los lea. Solo se comparte lo que marcás como compartido; las fotos de lo compartido se copian a una carpeta que tu familia puede ver y se borran al dejar de compartir. Las reservas de regalos no las puede leer quien los recibe. Los datos viajan cifrados (HTTPS) y se guardan cifrados en el servidor; no hay cifrado de extremo a extremo, porque el servidor tiene que poder guardar y mostrar tus fotos. El quitado de fondo se hace en tu dispositivo. ${sample?`El estilista, el asesor, la lectura de tickets y el autocompletado envían el texto o la foto necesarios a ${esc(CFG.AI_LABEL||'un servicio de IA')}, solo cuando los usás y con tu autorización. ${esc(CFG.AI_NOTICE||'')}`:'La IA está desactivada en esta instalación.'}</p></details></div></div>`};

/* ---------- formularios ---------- */
let draft=null;
function itemForm(it){draft=it?{...it}:{id:gid(),share:'no',season:'todo',state:'muy bueno',est:[],cat:'sup'};paintItem()}
function paintItem(){const d=draft,est=new Set(d.est||[]),U=usage(),isNew=!S.items[d.id];
  const fl=(k,l,t='text',x='')=>`<label>${esc(l)}${est.has(k)?' <span class="est">estimado</span>':''}<input name="${k}" type="${t}" value="${esc(d[k]??'')}" ${x}></label>`;
  const sel=(k,l,o)=>`<label>${esc(l)}${est.has(k)?' <span class="est">estimado</span>':''}<select name="${k}">${opt(o,d[k])}</select></label>`;
  const dup=mine().filter(i=>i.id!==d.id&&i.cat===d.cat&&d.color&&(i.color||'').toLowerCase().trim()===d.color.toLowerCase().trim());
  const hist=vals('care').filter(c=>c.item===d.id);
  modal(isNew&&!d.rev?'Nueva prenda':d.rev?'Revisar prenda':d.name||'Prenda',`<form id="itemF" class="form">
  <div class="full row" style="align-items:flex-start;gap:16px"><div style="width:140px">${ph(d)}${d.photo&&assets?`<button type="button" class="sm" data-act="openOrig" style="margin-top:6px">Foto original completa</button>`:''}</div><div style="flex:1 1 220px;display:grid;gap:8px"><label>Sacar foto<input type="file" accept="image/*" capture="environment" data-photo></label><label>Elegir de la galería<input type="file" accept="image/*" data-photo></label>
  ${hasPh(d)?`<div class="row"><button type="button" data-act="bgItem" ${S.bgBusy?'disabled':''}>${S.bgBusy?'<span class="spin"></span> Quitando fondo…':d.t1||d.d1?'Volver a quitar el fondo':'Quitar fondo con IA'}</button>${d.t1||d.d1?`<button type="button" class="sm" data-act="bgToggle">${d.bg?'Ver foto original':'Ver sin fondo'}</button>`:''}</div><p class="note" id="bgMsg" style="margin:0">${S.bgBusy&&bgMsg?esc(bgMsg):d.bg?'Imagen procesada (sin fondo). La foto original se conserva.':'El recorte se hace en tu dispositivo: la foto no sale de la app.'}</p>`:''}
  ${sample?`<button type="button" data-act="autofill" ${hasPh(d)?'':'disabled'}>${S.afBusy?'<span class="spin"></span> Analizando…':'Completar con IA'}</button><p class="note" style="margin:0">La foto se envía a ${esc(CFG.AI_LABEL||'el servicio de IA')} para sugerir los datos. Lo que complete queda como <span class="est">estimado</span> hasta que lo confirmes.</p>`:''}${est.size?'<button type="button" class="sm" data-act="confirmEst">Confirmar todos los datos estimados</button>':''}</div></div>
  ${fl('name','Nombre','text','required placeholder="Ej: Camisa blanca de lino"')}${sel('cat','Categoría',CATS)}${fl('sub','Subcategoría')}${fl('color','Color')}${fl('pattern','Estampado')}${fl('brand','Marca')}${fl('size','Talle')}${fl('material','Material')}${sel('season','Temporada',SEASONS)}${fl('style','Estilo')}${fl('price','Precio (ARS)','text','inputmode="numeric"')}${fl('bought','Fecha de compra','date')}${fl('store','Tienda')}${sel('state','Estado',ESTADOS.map(e=>[e,e]))}${fl('loc','Ubicación física','text','placeholder="placard, valija, casa de…"')}${fl('tags','Etiquetas y colecciones','text','placeholder="oficina, favoritas"')}
  <label class="full">Instrucciones de cuidado${est.has('care')?' <span class="est">estimado</span>':''}<textarea name="care">${esc(d.care||'')}</textarea></label>
  <label class="full">¿Quién puede verla?<select name="share">${opt(SHARE,d.share)}</select></label>
  <label class="chk"><input type="checkbox" name="fav" ${d.fav?'checked':''}> Favorita</label>${isNew&&!d.rev?'<label class="chk"><input type="checkbox" name="asBuy" checked> Registrar también como compra</label>':''}
  ${dup.length?`<div class="full card" style="background:var(--field);border:0"><b>¿Posible duplicado?</b> Ya tenés: ${dup.map(i=>esc(i.name)).join(', ')}.</div>`:''}
  ${!isNew?`<div class="full small muted">${U.u[d.id]||0} usos registrados${U.last[d.id]?' · último: '+fd(U.last[d.id]):''}${cpw(d,U)!==null?' · costo por uso: '+ars(cpw(d,U)):''}${hist.length?' · '+hist.length+' registros de cuidado':''}</div>`:''}
  <div class="full row sp"><span class="row">${!isNew?`<button type="button" data-act="delItem" data-id="${d.id}" style="color:var(--bad)">Eliminar</button>`:''}${!isNew&&!d.rev?`<button type="button" data-act="lendItem" data-id="${d.id}">Prestar</button><button type="button" data-act="newCare" data-id="${d.id}">Cuidado</button>`:''}</span><button class="pri">${d.rev?'Confirmar e incorporar':'Guardar'}</button></div></form>`)}
function syncDraft(){const f=$('#itemF');if(!f)return;const v=formVals(f);const est=new Set(draft.est||[]);['name','cat','sub','color','pattern','brand','size','material','season','style','price','bought','store','state','loc','tags','care','share'].forEach(k=>{if(v[k]!==undefined){if((draft[k]??'')!==v[k])est.delete(k);draft[k]=v[k]}});draft.fav=!!v.fav;draft.asBuy=v.asBuy;draft.est=[...est]}

async function autofillItem(d,blob){const img=await canImg();if(!img)throw new Error('Esta vista no permite enviar imágenes a la IA');
  const r=await ask_ai(`Analizá la foto de una prenda o accesorio para un inventario de ropa (Argentina, español). Respondé SOLO JSON con estas claves (usá "" si no lo podés ver con certeza razonable; NO inventes marca ni material si no son visibles): {"name":"nombre corto descriptivo","cat":"uno de ${CATS.map(c=>c[0]).join('|')} (${CATS.map(c=>c[0]+'='+c[1]).join(', ')})","sub":"","color":"","pattern":"","brand":"","material":"","season":"todo|verano|otoño|invierno|primavera","style":"","care":"cuidado sugerido breve según material probable"}`,{images:[blob],modelTier:'quick'});
  const est=new Set(d.est||[]);for(const k of ['name','cat','sub','color','pattern','brand','material','season','style','care']){const v=String(r?.[k]??'').trim();if(!v)continue;if(k==='cat'&&!CAT[v])continue;if(k==='season'&&!SEASONS.some(s=>s[0]===v))continue;if(!d[k]||est.has(k)||(k==='cat'&&d.rev)){d[k]=v;est.add(k)}}d.est=[...est];return d}

function lookForm(l,date){draft={id:gid(),date:date||today(),state:(date||today())>today()?'planificado':'usado',items:[],shared:false,...(l||{})};draft.items=[...(draft.items||[])];S.pickCat='';paintLook()}
function paintLook(){const d=draft,own=mine(),fam=famUsable(),pc=S.pickCat||'';const fil=a=>a.filter(i=>!pc||i.cat===pc);
  modal(S.looks[d.id]?'Editar look':'Registrar look',`<form id="lookF" class="form"><label>Fecha<input type="date" name="date" value="${esc(d.date)}"></label><label>Estado<select name="state">${opt([['usado','Lo usé'],['planificado','Planificado'],['idea','Idea / inspiración']],d.state)}</select></label><label class="full">Ocasión<input name="occ" value="${esc(d.occ||'')}" placeholder="trabajo, casamiento, fin de semana…"></label>
  <div class="full"><div class="row sp"><b>Prendas (${d.items.length})</b><select id="pickCat" style="width:auto" aria-label="Filtrar categoría">${opt([['','Todas'],...CATS],pc)}</select></div><div class="pick" style="margin-top:8px">${fil(own).map(i=>`<button type="button" data-act="pick" data-id="${i.id}" aria-pressed="${d.items.includes(i.id)}">${ph(i)}${esc(i.name)}</button>`).join('')}${fil(fam).map(i=>`<button type="button" data-act="pick" data-id="${esc(i.ref)}" aria-pressed="${d.items.includes(i.ref)}">${ph(i)}${esc(i.name)} · ${esc(famName(i.owner))}</button>`).join('')}${own.length+fam.length?'':'<p class="muted">Cargá prendas para poder elegirlas.</p>'}</div>
  ${d.items.filter(r=>resolve(r)?.gone).length?`<p class="note">${d.items.filter(r=>resolve(r)?.gone).length} prenda(s) del registro ya no están disponibles; se conservan en el historial.</p>`:''}</div>
  <label class="full">Comentario<textarea name="comment">${esc(d.comment||'')}</textarea></label>
  <label class="full">Foto del look (opcional)<input type="file" accept="image/*" data-lookphoto></label>${hasPh(d)?`<div style="width:120px">${ph(d)}</div>`:''}
  <label class="chk full"><input type="checkbox" name="shared" ${d.shared?'checked':''}> Compartir este look con la familia (se verán las fotos de sus prendas)</label>
  <div class="full row sp"><span>${S.looks[d.id]?`<button type="button" data-act="delLook" data-id="${d.id}" style="color:var(--bad)">Eliminar</button>`:''}</span><button class="pri">Guardar look</button></div></form>`)}
function syncLook(){const f=$('#lookF');if(!f)return;const v=formVals(f);Object.assign(draft,{date:v.date||draft.date,state:v.state,occ:v.occ,comment:v.comment,shared:!!v.shared})}

function simpleForm(title,id,fields,data,extra=''){modal(title,`<form id="${id}" class="form">${fields.map(([k,l,t,o])=>t==='select'?`<label${/full/.test(o?.c||'')?' class="full"':''}>${esc(l)}<select name="${k}">${opt(o.opts,data[k]??o.def)}</select></label>`:t==='area'?`<label class="full">${esc(l)}<textarea name="${k}">${esc(data[k]||'')}</textarea></label>`:t==='check'?`<label class="chk full"><input type="checkbox" name="${k}" ${data[k]?'checked':''}> ${esc(l)}</label>`:`<label${o?.full?' class="full"':''}>${esc(l)}<input name="${k}" type="${t||'text'}" value="${esc(data[k]??(o?.def||''))}" ${o?.x||''}></label>`).join('')}${extra}</form>`)}

const buyFields=()=>[['desc','Descripción','text',{full:1,x:'required'}],['price','Precio (ARS)','text',{x:'inputmode="numeric"'}],['date','Fecha','date',{def:today()}],['store','Tienda'],['cat','Categoría','select',{opts:CATS,def:'sup'}],['item','Prenda vinculada','select',{opts:[['','Ninguna'],...mine().map(i=>[i.id,i.name])]}]];
const careFields=()=>[['item','Prenda','select',{opts:mine().map(i=>[i.id,i.name])}],['type','Tipo','select',{opts:['Lavado','Tintorería','Reparación','Arreglo','Otro'].map(x=>[x,x]),def:'Lavado'}],['next','Recordar el','date'],['date','Fecha realizada','date'],['cost','Costo (ARS)','text',{x:'inputmode="numeric"'}],['notes','Notas','area'],['done','Ya está hecho','check']];
const wishFields=()=>[['name','Producto','text',{full:1,x:'required'}],['price','Precio (ARS)','text',{x:'inputmode="numeric"'}],['store','Tienda'],['link','Enlace','url',{full:1,x:'placeholder="https://"'}],['prio','Prioridad','select',{opts:[['alta','Alta'],['media','Media'],['baja','Baja']],def:'media'}],['cat','Categoría','select',{opts:CATS,def:'sup'}],['season','Temporada','select',{opts:SEASONS,def:'todo'}],['shared','Compartir con la familia (para regalos)','check'],['bought','Ya lo compré','check']];

function tripForm(v){draft=v?JSON.parse(JSON.stringify(v)):{id:gid(),dest:'',from:today(),to:addDays(today(),3),list:[]};paintTrip()}
function paintTrip(){const d=draft,own=mine();const sel=new Set(d.list.filter(x=>x.ref).map(x=>x.ref));
  modal(d.dest||'Nuevo viaje',`<form id="tripF" class="form"><label class="full">Destino<input name="dest" value="${esc(d.dest)}" required></label><label>Desde<input type="date" name="from" value="${esc(d.from)}"></label><label>Hasta<input type="date" name="to" value="${esc(d.to)}"></label><label class="full">Actividades<input name="acts" value="${esc(d.acts||'')}" placeholder="playa, cena formal, trekking"></label><label class="full">Clima esperado (lo cargás vos)<input name="weather" value="${esc(d.weather||'')}" placeholder="18–26 °C, lluvias aisladas"></label>
  <div class="full"><div class="row sp"><b>Prendas del closet (${sel.size})</b><button type="button" class="sm" data-act="suggestTrip" ${S.tripBusy?'disabled':''}>${S.tripBusy?'<span class="spin"></span> ':''}Sugerir valija</button></div><div class="pick" style="margin-top:8px">${own.map(i=>`<button type="button" data-act="tripPick" data-id="${i.id}" aria-pressed="${sel.has(i.id)}">${ph(i)}${esc(i.name)}</button>`).join('')||'<p class="muted">Cargá prendas primero.</p>'}</div></div>
  <div class="full"><b>Checklist</b><div class="list" style="margin-top:8px">${d.list.map((x,n)=>{const i=x.ref?resolve(x.ref):null;return `<div class="li">${i?mini(i):''}<span class="grow">${esc(i?i.name:x.t)}</span><label class="chk small"><input type="checkbox" data-act="tripChk" data-id="${n}|packed" ${x.packed?'checked':''}> en valija</label><label class="chk small"><input type="checkbox" data-act="tripChk" data-id="${n}|used" ${x.used?'checked':''}> usado</label><button type="button" class="sm" data-act="tripDel" data-id="${n}" aria-label="Quitar">×</button></div>`}).join('')}</div>
  <div class="row" style="margin-top:8px"><input id="tripExtra" placeholder="Agregar: cargador, documentos, protector…" style="flex:1 1 200px" aria-label="Agregar a la checklist"><button type="button" data-act="tripAdd">Agregar</button></div>
  ${d.list.some(x=>x.packed)&&d.to<today()?`<p class="note">De lo que llevaste usaste ${d.list.filter(x=>x.used).length} de ${d.list.filter(x=>x.packed).length}. ${d.list.filter(x=>x.packed&&!x.used).length?'La próxima podés llevar menos.':''}</p>`:''}</div>
  ${S.tripTip?`<p class="full small card">${esc(S.tripTip)}</p>`:''}
  <div class="full row sp"><span class="row">${S.trips[d.id]?`<button type="button" data-act="delTrip" data-id="${d.id}" style="color:var(--bad)">Eliminar</button><button type="button" data-act="tplTrip">Guardar como plantilla</button><button type="button" data-act="tripLooks">Planificar looks</button>`:''}</span><button class="pri">Guardar viaje</button></div></form>`)}
function syncTrip(){const f=$('#tripF');if(!f)return;const v=formVals(f);Object.assign(draft,{dest:v.dest,from:v.from,to:v.to,acts:v.acts,weather:v.weather})}

/* ---------- estilista ---------- */
function inventoryTxt(){const U=usage();return mine().concat(famUsable()).slice(0,250).map(i=>`${i.ref||i.id} | ${i.name} | ${CAT[i.cat]||''} | ${i.color||''} | ${i.season||''} | ${i.style||''} | usos:${U.u[i.ref||i.id]||0}${i.fav?' | favorita':''}${i.owner?' | de '+famName(i.owner):''}${i.state==='a reparar'?' | A REPARAR':''}`).join('\n')}
function ctxTxt(){const x=S.lookCtx,p=P();return `Fecha: ${fd(today())}, estación en Argentina (hemisferio sur): ${season()}. Ocasión: ${x.occ||'no indicada'}. Temperatura informada: ${x.temp?x.temp+' °C':'no indicada'}. Clima: ${x.rain||'no indicado'}.
Perfil: estilos ${(p.styles||[]).join(', ')||'sin definir'}. ${p.summary||''} Le gustan: ${p.likes||'-'}. Evita: ${p.avoid||'-'}. ${p.about||''}
Memoria (preferencias aprendidas): ${vals('memo').map(m=>m.t).join(' / ')||'ninguna'}`}
async function stylist(userText){const c=S.chat.c?.msgs||[];const msgs=[...c,...(userText?[{r:'u',t:userText}]:[])];
  await put('chat',{id:'c',msgs:msgs.slice(-40)});
  if(!sample){const l=autoLook();S.cur=l;await addMsg(l?`Te propongo este look: ${l.items.map(r=>resolve(r).name).join(', ')}.`:'Necesito más prendas cargadas (al menos parte de arriba, de abajo y calzado) para proponerte un look.');return}
  S.chatBusy=true;render();
  try{const r=await ask_ai(`Sos un estilista personal ${P().tone||'cercano'} que habla en español rioplatense. Recomendás looks SOLO con prendas del inventario (usá sus ids exactos). No inventes prendas ni atributos. Si falta algo, decilo y sugerí qué tipo de prenda sumar, sin recomendar tiendas. Explicá brevemente por qué la combinación funciona. No digas que un look fue usado.
${ctxTxt()}
INVENTARIO (id | nombre | categoría | color | temporada | estilo | usos):
${inventoryTxt()||'(vacío)'}
${S.cur?'Look actual propuesto: '+S.cur.items.join(', '):''}
CONVERSACIÓN:
${msgs.slice(-10).map(m=>(m.r==='u'?'Usuario: ':'Estilista: ')+m.t).join('\n')}
Respondé SOLO JSON: {"respuesta":"texto breve para el chat","look":["ids si proponés un look, si no []"],"porque":"explicación breve del look","aprendizaje":"solo si el usuario expresó explícitamente una preferencia nueva y duradera, si no \"\""}`,{modelTier:'default',cache:false});
    const ok=new Set([...mine().map(i=>i.id),...famUsable().map(i=>i.ref)]);const look=(Array.isArray(r?.look)?r.look:[]).map(String).filter(x=>ok.has(x));
    if(look.length)S.cur={items:look,why:String(r.porque||'')};
    if(r?.aprendizaje&&String(r.aprendizaje).trim())await put('memo',{id:gid(),t:String(r.aprendizaje).trim(),src:'chat'});
    S.chatBusy=false;await addMsg(String(r?.respuesta||'Listo.'))}
  catch(e){S.chatBusy=false;await addMsg(aiErr(e))}}
async function addMsg(t){const c=S.chat.c?.msgs||[];await put('chat',{id:'c',msgs:[...c,{r:'a',t}].slice(-40)});setTimeout(()=>{const b=$('#chatBox');if(b)b.scrollTop=b.scrollHeight},60)}
function autoLook(keep){const U=usage(),s=season(),x=S.lookCtx,temp=+x.temp;
  const ok=i=>!i.season||i.season==='todo'||i.season===s;const pool=mine().filter(i=>ok(i)&&i.state!=='a reparar').concat(famUsable());
  const w=i=>(1/(1+(U.u[i.ref||i.id]||0)))*(i.fav?1.6:1)*Math.random();
  const pick=cat=>pool.filter(i=>i.cat===cat).sort((a,b)=>w(b)-w(a))[0];
  const items=[];const ent=pick('ent');if(ent&&Math.random()<.35)items.push(ent);else{const a=pick('sup'),b=pick('inf');if(a)items.push(a);if(b)items.push(b)}
  if((x.temp&&temp<17)||x.rain==='lluvia'||s==='invierno'){const c=pick('abr');if(c)items.push(c)}
  const z=pick('cal');if(z)items.push(z);const ac=pool.filter(i=>ACCS.includes(i.cat)).sort((a,b)=>w(b)-w(a))[0];if(ac)items.push(ac);
  if(keep)keep.forEach(r=>{const o=resolve(r);const n=items.findIndex(i=>i.cat===o.cat);if(n>=0)items[n]=o});
  if(items.length<2)return null;return{items:items.map(i=>i.ref||i.id),why:`Elegido según la temporada (${s})${x.temp?', '+x.temp+' °C':''}, priorizando prendas que usás poco.`,auto:true}}

/* ---------- acciones ---------- */
const A={};
A.close=closeModal;
A.diag=async()=>{const o=document.getElementById('diagOut');const L=[];const out=t=>{L.push(t);if(o)o.textContent=L.join('\n')};
  const hint=m=>/bucket not found/i.test(m)?' → Falta la carpeta de fotos: en Supabase → SQL Editor pegá y ejecutá el archivo supabase/arreglo-fotos.sql.':/row-level security|policy|unauthorized|403/i.test(m)?' → Faltan los permisos de fotos: ejecutá supabase/arreglo-fotos.sql en el SQL Editor de Supabase.':/payload too large|exceeded|413/i.test(m)?' → La foto es muy pesada.':/fetch|network/i.test(m)?' → Sin conexión a Supabase: revisá internet y la dirección SUPABASE_URL en config.js.':/mime|content type/i.test(m)?' → Tipo de archivo no permitido: ejecutá supabase/arreglo-fotos.sql.':'';
  const step=async(n,f)=>{try{await f();out('✅ '+n)}catch(e){const m=e?.message||String(e);out('❌ '+n+': '+m+hint(m));return 1}};
  out('Probando…');L.length=0;
  if(!sb||!S.me){out('❌ No hay sesión iniciada en la nube (estás en modo solo este dispositivo).');return}
  await step('Sesión',async()=>{const{data,error}=await sb.auth.getUser();if(error||!data?.user)throw error||new Error('sin usuario')});
  await step('Leer datos guardados',async()=>{const{error}=await sb.from('docs').select('id').limit(1);if(error)throw error});
  const c=document.createElement('canvas');c.width=c.height=8;const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));const p=`${S.me}/p/diag-${Date.now()}.jpg`;
  if(!await step('Subir foto',async()=>{const{error}=await sb.storage.from(BUCKET).upload(p,b,{contentType:'image/jpeg'});if(error)throw error})){
    await step('Ver foto',async()=>{const{data,error}=await sb.storage.from(BUCKET).createSignedUrl(p,60);if(error)throw error;const r=await fetch(data.signedUrl);if(!r.ok)throw new Error('HTTP '+r.status)});
    await sb.storage.from(BUCKET).remove([p]).catch(()=>{})}
  out(navigator.onLine?'Internet: conectado':'Internet: sin conexión');out('Listo. Si ves ❌, mandame una captura de esta pantalla.')};
const authMsg=e=>{const m=String(e?.message||e||'');return /Invalid login/i.test(m)?'Email o contraseña incorrectos.':/already registered|already been registered/i.test(m)?'Ese email ya tiene una cuenta. Ingresá o recuperá la contraseña.':/not confirmed/i.test(m)?'Confirmá tu email: revisá tu correo (y la carpeta de spam).':/Password should|weak/i.test(m)?'La contraseña es muy débil: usá al menos 8 caracteres combinando letras y números.':/rate limit|too many/i.test(m)?'Demasiados intentos. Esperá unos minutos.':/Invalid TOTP|invalid.*code/i.test(m)?'Código incorrecto.':m||'Algo salió mal.'};
const lmsg=(t,id='loginMsg')=>{const e=$('#'+id);if(e)e.textContent=t};
const lf=()=>formVals($('#loginF'));
A.signup=async()=>{const v=lf();if(!v.email||(v.pass||'').length<8)return lmsg('Completá el email y una contraseña de al menos 8 caracteres.');lmsg('Creando cuenta…');
  const{data,error}=await sb.auth.signUp({email:v.email,password:v.pass,options:{emailRedirectTo:appUrl()}});if(error)return lmsg(authMsg(error));
  if(!data.session)lmsg('¡Listo! Te mandamos un mail para confirmar la cuenta. Después volvé y tocá Ingresar.');else start(data.session.user)};
A.oauth=async pr=>{const{error}=await sb.auth.signInWithOAuth({provider:pr,options:{redirectTo:appUrl()}});if(error)lmsg(authMsg(error))};
A.forgot=async()=>{const v=lf();if(!v.email)return lmsg('Escribí tu email y tocá de nuevo “Olvidé mi contraseña”.');const{error}=await sb.auth.resetPasswordForEmail(v.email,{redirectTo:appUrl()});lmsg(error?authMsg(error):'Si el email tiene cuenta, te llega un enlace para crear una contraseña nueva.')};
A.localOnly=()=>{try{localStorage.setItem('cf-local','1')}catch(e){}S.mode='local';setStatus();render()};
A.goLogin=()=>{try{localStorage.removeItem('cf-local')}catch(e){}location.reload()};
const passModal=title=>modal(title,`<form id="passF" class="form"><label class="full">Nueva contraseña<input name="pass" type="password" autocomplete="new-password" minlength="8" required></label><button class="pri full">Guardar contraseña</button></form>`);
A.newPass=()=>passModal('Crear contraseña nueva');A.chgPass=()=>passModal('Cambiar contraseña');
A.logout=async()=>{if(pending()&&!await ask(`Hay ${pending()} cambios que todavía no se subieron y se perderán. ¿Cerrar sesión igual?`,'Cerrar sesión'))return;try{localStorage.removeItem(ck())}catch(e){}await sb.auth.signOut();location.reload()};
A.logoutAll=async()=>{if(!await ask('Se cerrará la sesión en todos tus dispositivos, incluido este.','Cerrar en todos'))return;try{localStorage.removeItem(ck())}catch(e){}await sb.auth.signOut({scope:'global'});location.reload()};
A.linkGoogle=async()=>{const{error}=await sb.auth.linkIdentity({provider:'google',options:{redirectTo:appUrl()}});if(error)toast(authMsg(error))};
A.delAccount=async()=>{if(!await ask('Se elimina tu cuenta con todos tus datos y fotos. No se puede deshacer.','Eliminar cuenta'))return;await wipeData();const{error}=await sb.rpc('delete_my_account');if(error)return toast(error.message);try{localStorage.removeItem(ck())}catch(e){}await sb.auth.signOut().catch(()=>{});location.reload()};
A.mfa=async()=>{if(S.mfaF){if(!await ask('¿Desactivar la verificación en dos pasos?','Desactivar'))return;const{error}=await sb.auth.mfa.unenroll({factorId:S.mfaF.id});if(error)return toast(authMsg(error));S.mfaF=null;render();return toast('Verificación en dos pasos desactivada')}
  const{data:fs}=await sb.auth.mfa.listFactors();for(const f of (fs?.all||[]).filter(f=>f.status!=='verified'))await sb.auth.mfa.unenroll({factorId:f.id});
  const{data,error}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'Closet Familiar '+today()});if(error)return toast(authMsg(error));S.enroll=data;
  modal('Verificación en dos pasos',`<p style="margin-top:0">Escaneá el código con una app de autenticación (Google Authenticator, Microsoft Authenticator, 1Password…) y escribí el código que muestra.</p><div style="width:200px;background:#fff;padding:8px;border-radius:12px"><img src="${esc(data.totp.qr_code)}" alt="Código QR" style="width:100%"></div><p class="small">Clave manual: <code>${esc(data.totp.secret)}</code></p><form id="mfaOnF" class="form"><label>Código<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required></label><button class="pri" style="align-self:end">Activar</button></form>`)};
A.famInvite=async()=>{const t=`Unite a “${S.family.name}” en Closet Familiar: ${appUrl()} — código de invitación: ${S.family.code}`;
  if(navigator.share){try{await navigator.share({title:'Closet Familiar',text:t});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(t);toast('Invitación copiada: pegala en WhatsApp o un mail')}catch(e){modal('Invitación',`<p>${esc(t)}</p>`)}};
A.famRenew=async()=>{if(!await ask('El código actual deja de servir. ¿Generar uno nuevo?','Generar'))return;const{error}=await sb.rpc('renew_family_code');if(error)return toast(error.message);loadFamily()};
A.famLeave=async()=>{if(!await ask('Vas a dejar de compartir tus prendas, looks y wishlist con la familia. Tus datos privados no se borran.','Salir'))return;const{error}=await sb.rpc('leave_family');if(error)return toast(error.message);lastFam='';loadFamily()};
A.openOrig=async()=>{const w=window.open('','_blank');const{data,error}=await sb.storage.from(BUCKET).createSignedUrl(draft.photo,600);if(error||!data){w&&w.close();return toast('No se pudo abrir la foto')}if(w)w.location=data.signedUrl;else location.href=data.signedUrl};
A.newItem=()=>itemForm();
A.item=id=>itemForm(S.items[id]);
A.famItem=ref=>{const x=resolve(ref);modal(x.name||'Prenda',`<div class="row" style="align-items:flex-start;gap:16px"><div style="width:180px">${ph(x)}</div><div><p>De <b>${esc(famName(x.owner))}</b></p><p class="small muted">${esc(CAT[x.cat]||'')} · ${esc(x.color||'')} ${x.size?'· talle '+esc(x.size):''}</p><p class="small">${x.share==='usar'?'Podés incluirla en tus looks.':'Solo para ver.'}</p><button class="pri" data-act="askLoan" data-id="${esc(ref)}">Pedir prestada</button></div></div>`)};
A.cat=id=>{S.f.cat=id;render()};
A.toggleFam=()=>{S.f.fam=!S.f.fam;render()};
A.famCloset=()=>{S.f.fam=true;location.hash='closet'};
A.multi=()=>$('#multiIn').click();
A.delItem=async id=>{if(await ask('¿Eliminar esta prenda? Los looks pasados conservan el registro.','Eliminar')){closeModal();await del('items',id)}};
A.bgItem=async()=>{syncDraft();S.bgBusy=true;paintItem();try{await applyBg(draft,bgProg)}catch(e){toast('No se pudo quitar el fondo: '+(e.message||e))}S.bgBusy=false;bgMsg='';if($('#itemF'))paintItem()};
A.bgToggle=()=>{syncDraft();showOrig(draft,draft.bg);paintItem()};
A.bgAll=async()=>{const list=mine().filter(i=>hasPh(i)&&!i.t1&&!i.d1);if(!list.length)return;if(!await ask(`Quitar el fondo a ${list.length} fotos? Las originales se conservan.`,'Quitar fondos'))return;S.bgAllBusy=true;render();let ok=0;
  for(const i of list){try{const d=await applyBg({...i},(n,t)=>{bgProg(n,t);toast(bgMsg)});await put('items',d);ok++;toast(`Fondos quitados: ${ok} de ${list.length}`)}catch(e){}}S.bgAllBusy=false;render();toast(`Listo: ${ok} de ${list.length} fotos recortadas`)};
A.autoBgT=()=>setP({autoBg:!autoBg()});
A.confirmEst=()=>{syncDraft();draft.est=[];paintItem()};
A.autofill=async()=>{syncDraft();const b=await blobOf(draft);if(!b)return toast('Primero agregá una foto');S.afBusy=true;paintItem();try{await autofillItem(draft,b)}catch(e){toast(aiErr(e))}S.afBusy=false;if($('#itemF'))paintItem()};
A.lendItem=id=>loanForm(id);
A.newLoan=()=>loanForm();
function loanForm(id){const others=Object.values(S.fam).filter(f=>f.uid!==S.me);if(!others.length)return toast('No hay otros integrantes en la familia todavía');
  simpleForm('Prestar prenda','loanF',[['item','Prenda','select',{opts:mine().map(i=>[i.id,i.name]),def:id}],['to','A quién','select',{opts:others.map(f=>[f.uid,f.name])}],['due','Devolver el','date',{def:addDays(today(),7)}]],{item:id},'<button class="pri full">Registrar préstamo</button>')}
const hist=(l,a)=>[...(l.hist||[]),{d:today(),a,by:S.me}];
async function putLoan(l){S.loans={...S.loans,[l.id]:l};render();if(sb&&S.family)try{const{error}=await sb.from('loans').upsert({id:l.id,family_id:S.family.id,owner:l.owner,borrower:l.borrower,data:l});if(error)throw error}catch(e){toast('No se pudo guardar el préstamo: '+(e.message||''))}}
A.askLoan=async ref=>{const x=resolve(ref);await putLoan({id:gid(),owner:x.owner,borrower:S.me,itemId:x.id,itemName:x.name,thumb:x.thumb||'',thumbData:x.thumb?'':(x.thumbData||''),start:today(),due:addDays(today(),7),status:'solicitada',hist:[{d:today(),a:'solicitada',by:S.me}]});closeModal();toast('Pedido enviado a '+famName(x.owner))};
A.loanAccept=id=>{const l=S.loans[id];putLoan({...l,status:'prestada',start:today(),hist:hist(l,'aceptada')})};
A.loanReturn=id=>{const l=S.loans[id];putLoan({...l,status:'devuelta',returned:today(),hist:hist(l,'devuelta')})};
A.loanCancel=async id=>{if(await ask('¿Cancelar este préstamo?')){const l=S.loans[id];putLoan({...l,status:'cancelada',hist:hist(l,'cancelada')})}};
A.loanRenew=id=>{const l=S.loans[id];simpleForm('Renovar plazo','renewF',[['due','Nueva fecha de devolución','date',{def:addDays(l.due>today()?l.due:today(),7)}]],{},`<input type="hidden" name="id" value="${esc(id)}"><button class="pri full">Renovar</button>`)};
A.loanHist=id=>{const l=S.loans[id];modal('Historial · '+l.itemName,`<div class="list">${(l.hist||[]).map(h=>`<div class="li small">${fd(h.d)} · ${esc(h.a)} · ${esc(famName(h.by))}</div>`).join('')}</div>`)};
A.inspo=async k=>{const[u,id]=k.split('|');const l=(S.fam[u]?.looks||[]).find(x=>x.id===id);if(!l)return;await put('looks',{id:gid(),date:today(),state:'idea',occ:'Inspiración de '+famName(u),comment:(l.comment||'')+' — '+l.items.map(x=>x.name).join(', '),items:[]});toast('Guardado como idea en tu calendario')};
A.reserve=async k=>{const[u,id]=k.split('|');const g={id:u+'_'+id,owner:u,by:S.me};S.gifts={...S.gifts,[g.id]:g};render();if(sb&&S.family){const{error}=await sb.from('gifts').insert({id:g.id,family_id:S.family.id,wish_owner:u,by_user:S.me});if(error){toast('No se pudo reservar: '+error.message);loadFamilySoon()}}};
A.unreserve=async k=>{const c={...S.gifts};delete c[k];S.gifts=c;render();if(sb)await sb.from('gifts').delete().eq('id',k)};
A.newLook=d=>lookForm(null,d||undefined);
A.look=id=>lookForm(S.looks[id]);
A.pick=id=>{syncLook();const a=draft.items;draft.items=a.includes(id)?a.filter(x=>x!==id):[...a,id];const sc=$('.pick')?.scrollTop;paintLook();const p=$('.pick');if(p)p.scrollTop=sc};
A.delLook=async id=>{if(await ask('¿Eliminar este look?','Eliminar')){closeModal();await del('looks',id)}};
A.wore=async id=>{const l=S.looks[id];await put('looks',{...l,state:'usado',date:l.date>today()?today():l.date});toast('Registrado como usado')};
A.calMove=n=>{n=+n;if(!n){const d=new Date();S.cal={y:d.getFullYear(),m:d.getMonth()};S.calSel=today()}else{let{y,m}=S.cal;m+=n;if(m<0){m=11;y--}if(m>11){m=0;y++}S.cal={y,m}}render()};
A.calDay=k=>{S.calSel=k;render()};
A.propose=()=>stylist('Proponeme un look para hoy.');
A.missing=()=>stylist('Analizá mi guardarropa: ¿qué prendas me faltan para armar más looks? Sugerí tipos de prenda, sin marcas ni tiendas.');
A.clearChat=async()=>{if(await ask('¿Borrar la conversación? La memoria aprendida no se borra.')){S.cur=null;put('chat',{id:'c',msgs:[]})}};
A.likeLook=async()=>{const c=S.cur;await put('looks',{id:gid(),date:today(),state:'idea',occ:S.lookCtx.occ||'Look guardado',comment:c.why||'',items:c.items});await put('memo',{id:gid(),t:'Le gustó la combinación: '+c.items.map(r=>resolve(r).name).join(' + '),src:'look'});toast('Guardado en tus ideas')};
A.noLook=async()=>{const c=S.cur;await put('memo',{id:gid(),t:'No le convenció: '+c.items.map(r=>resolve(r).name).join(' + '),src:'look'});stylist('Ese look no me convence, proponeme otro distinto.')};
A.altLook=()=>{if(!sample){const k=S.cur.items.filter((_,n)=>n!==Math.floor(Math.random()*S.cur.items.length));S.cur=autoLook(k)||S.cur;render();return}stylist('Mantené casi todo el look pero cambiá una prenda por una alternativa.')};
A.planCur=async()=>{const d=$('#planDate')?.value||today();await put('looks',{id:gid(),date:d,state:'planificado',occ:S.lookCtx.occ||'',comment:S.cur.why||'',items:S.cur.items});toast('Planificado para el '+fd(d))};
A.woreCur=async()=>{await put('looks',{id:gid(),date:today(),state:'usado',occ:S.lookCtx.occ||'',comment:'',items:S.cur.items});toast('Registrado: lo usaste hoy')};
A.tabC=k=>{S.tab.compras=k;render()};
A.newBuy=()=>simpleForm('Nueva compra','buyF',buyFields(),{},'<button class="pri full">Guardar</button>');
A.buy=id=>{const b=S.buys[id];simpleForm('Compra','buyF',buyFields(),b,`<input type="hidden" name="id" value="${esc(id)}"><div class="full row sp"><button type="button" data-act="delBuy" data-id="${esc(id)}" style="color:var(--bad)">Eliminar</button><button class="pri">Guardar</button></div>`)};
A.delBuy=async id=>{if(await ask('¿Eliminar esta compra?','Eliminar')){closeModal();del('buys',id)}};
A.ticket=()=>$('#ticketIn').click();
A.newWish=()=>simpleForm('Wishlist','wishF',wishFields(),{shared:false},'<label class="full">Foto (opcional)<input type="file" name="photo" accept="image/*"></label><button class="pri full">Guardar</button>');
A.wish=id=>{const w=S.wish[id];simpleForm(w.name,'wishF',wishFields(),w,`<input type="hidden" name="id" value="${esc(id)}">${(w.hist||[]).length>1?`<p class="full small muted">Historial de precio: ${w.hist.map(h=>fd(h.d)+' '+ars(h.p)).join(' → ')}</p>`:''}<label class="full">Cambiar foto<input type="file" name="photo" accept="image/*"></label><div class="full row sp"><button type="button" data-act="delWish" data-id="${esc(id)}" style="color:var(--bad)">Eliminar</button><button class="pri">Guardar</button></div>`)};
A.delWish=async id=>{if(await ask('¿Quitar de la wishlist?','Quitar')){closeModal();del('wish',id)}};
A.advWish=()=>{const r=S.adv;if(!r)return;put('wish',{id:gid(),name:r.desc||'Producto analizado',price:r.price||'',link:url(r.link),prio:'media',shared:false,hist:r.price?[{d:today(),p:r.price}]:[],...(r.photo||{})});toast('Agregado a tu wishlist')};
A.newTrip=()=>tripForm();
A.trip=id=>tripForm(S.trips[id]);
A.fromTpl=id=>{const t=JSON.parse(JSON.stringify(S.trips[id]));tripForm({...t,id:gid(),tpl:false,from:today(),to:addDays(today(),3),list:(t.list||[]).map(x=>({...x,packed:false,used:false}))})};
A.tripPick=id=>{syncTrip();const n=draft.list.findIndex(x=>x.ref===id);if(n>=0)draft.list.splice(n,1);else draft.list.push({ref:id});const sc=$('.pick')?.scrollTop;paintTrip();const p=$('.pick');if(p)p.scrollTop=sc};
A.tripChk=k=>{syncTrip();const[n,f]=k.split('|');draft.list[+n][f]=!draft.list[+n][f]};
A.tripDel=n=>{syncTrip();draft.list.splice(+n,1);paintTrip()};
A.tripAdd=()=>{syncTrip();const v=$('#tripExtra').value.trim();if(v){draft.list.push({t:v});paintTrip()}};
A.tplTrip=()=>{syncTrip();put('trips',{...JSON.parse(JSON.stringify(draft)),id:gid(),tpl:true});toast('Guardado como plantilla')};
A.delTrip=async id=>{if(await ask('¿Eliminar este viaje?','Eliminar')){closeModal();del('trips',id)}};
A.tripLooks=()=>{syncTrip();put('trips',draft);const d=draft;closeModal();S.cal={y:pd(d.from).getFullYear(),m:pd(d.from).getMonth()};S.calSel=d.from;location.hash='calendario';toast('Elegí un día del viaje y agregá un look')};
A.suggestTrip=async()=>{syncTrip();const d=draft;const days=Math.max(1,diffDays(d.from,d.to)+1);
  if(!sample){const by=c=>mine().filter(i=>i.cat===c).sort(()=>Math.random()-.5);const want={sup:Math.min(days,5),inf:Math.ceil(Math.min(days,5)/2),cal:2,abr:1};
    Object.entries(want).forEach(([c,n])=>by(c).slice(0,n).forEach(i=>{if(!d.list.some(x=>x.ref===i.id))d.list.push({ref:i.id})}));S.tripTip=`Sugerencia automática para ${days} días: combiná pocas prendas que funcionen entre sí.`;paintTrip();return}
  S.tripBusy=true;paintTrip();
  try{const r=await ask_ai(`Armá una valija mínima y versátil para un viaje. Destino: ${d.dest}. ${days} días. Actividades: ${d.acts||'-'}. Clima informado por el usuario: ${d.weather||'no indicado'}. Usá SOLO prendas del inventario por id.
${ctxTxt()}
INVENTARIO:\n${mine().map(i=>`${i.id} | ${i.name} | ${CAT[i.cat]} | ${i.color||''} | ${i.season||''}`).join('\n')}
Respondé SOLO JSON: {"ids":["..."],"extras":["cosas no-ropa a no olvidar"],"consejo":"breve, incluye qué NO llevar"}`,{modelTier:'default'});
    const ok=new Set(mine().map(i=>i.id));(r.ids||[]).map(String).filter(x=>ok.has(x)&&!d.list.some(y=>y.ref===x)).forEach(x=>d.list.push({ref:x}));(r.extras||[]).slice(0,10).forEach(t=>{if(!d.list.some(y=>y.t===t))d.list.push({t:String(t)})});S.tripTip=String(r.consejo||'')}
  catch(e){toast(aiErr(e))}S.tripBusy=false;if($('#tripF'))paintTrip()};
A.newCare=id=>simpleForm('Cuidado','careF',careFields(),{item:id,next:addDays(today(),7)},'<button class="pri full">Guardar</button>');
A.care=id=>simpleForm('Cuidado','careF',careFields(),S.care[id],`<input type="hidden" name="id" value="${esc(id)}"><div class="full row sp"><button type="button" data-act="delCare" data-id="${esc(id)}" style="color:var(--bad)">Eliminar</button><button class="pri">Guardar</button></div>`);
A.delCare=async id=>{if(await ask('¿Eliminar este registro?','Eliminar')){closeModal();del('care',id)}};
A.careDone=id=>put('care',{...S.care[id],done:true,date:today()});
A.style=n=>{const s=new Set(P().styles||[]);s.has(n)?s.delete(n):s.add(n);setP({styles:[...s]})};
A.genProfile=async()=>{S.profBusy=true;render();try{const p=P();const r=await ask_ai(`Generá un perfil de estilo breve (2-3 oraciones, español rioplatense, sin juzgar el cuerpo) a partir de: estilos ${(p.styles||[]).join(', ')||'-'}; le gustan ${p.likes||'-'}; evita ${p.avoid||'-'}; ${p.about||''}; categorías del closet: ${[...new Set(mine().map(i=>CAT[i.cat]))].join(', ')}; colores: ${[...new Set(mine().map(i=>i.color).filter(Boolean))].slice(0,15).join(', ')}. Respondé SOLO JSON {"perfil":"..."}`,{modelTier:'quick'});await setP({summary:String(r.perfil||'')})}catch(e){toast(aiErr(e))}S.profBusy=false;render()};
A.memDel=id=>del('memo',id);
A.memEdit=id=>simpleForm('Editar preferencia','memEF',[['t','Preferencia','text',{full:1}]],S.memo[id],`<input type="hidden" name="id" value="${esc(id)}"><button class="pri full">Guardar</button>`);
A.memClear=async()=>{if(await ask('¿Borrar todo lo que aprendió el estilista?','Borrar todo'))for(const m of vals('memo'))await del('memo',m.id)};
A.notif=k=>{const n={...(P().notif||{})};n[k]=n[k]===false;setP({notif:n})};
A.export=async()=>{const o={app:'closet-familiar',v:2,at:new Date().toISOString()};KINDS.forEach(k=>o[k]=S[k]);const data=JSON.stringify(o,null,1),fn='closet-familiar-'+today()+'.json';
  const blob=new Blob([data],{type:'application/json'});let file=null;try{file=new File([blob],fn,{type:'application/json'})}catch(e){}
  if(file&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:'Copia de Closet Familiar'});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);toast('Copia descargada')};
A.import=()=>$('#impIn').click();
A.install=async()=>{if(!installEvt)return;installEvt.prompt();try{await installEvt.userChoice}catch(e){}installEvt=null;S.canInstall=false;render()};
A.wipe=async()=>{if(!await ask('Esto borra todas tus prendas, looks, compras, viajes, fotos, memoria y preferencias. No se puede deshacer. ¿Seguro?','Borrar todo'))return;await wipeData();toast('Tus datos fueron borrados')};
async function wipeData(){for(const k of KINDS)for(const o of vals(k))await del(k,o.id);
  if(sb&&S.me){try{await sb.from('docs').delete().eq('user_id',S.me);await sb.from('fam').delete().eq('user_id',S.me);lastFam='';
    for(const f of['p','f'])for(let n=0;n<50;n++){const{data}=await sb.storage.from(BUCKET).list(S.me+'/'+f,{limit:1000});if(!data?.length)break;await sb.storage.from(BUCKET).remove(data.map(o=>S.me+'/'+f+'/'+o.name))}}
    catch(e){toast('No se pudo borrar todo: '+(e.message||''))}}}

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=A[b.dataset.act];if(!a)return;if(b.tagName!=='INPUT')e.preventDefault();a(b.dataset.id)});
document.addEventListener('error',e=>{if(e.target?.tagName==='IMG')e.target.style.visibility='hidden'},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal').hidden&&$('#ask').hidden)closeModal()});
document.addEventListener('input',e=>{if(e.target.id==='q'){S.f.q=e.target.value;clearTimeout(S.qT);S.qT=setTimeout(()=>{const p=e.target.selectionStart;draw2();const q=$('#q');if(q){q.focus();q.setSelectionRange(p,p)}},250)}
  if(e.target.id==='cxOcc')S.lookCtx.occ=e.target.value;if(e.target.id==='cxTemp')S.lookCtx.temp=e.target.value});
function draw2(){$('#view').innerHTML=V[S.view]()}
document.addEventListener('change',async e=>{const t=e.target;
  if(t.id==='cxRain')S.lookCtx.rain=t.value;
  if(t.id==='pickCat'){syncLook();S.pickCat=t.value;paintLook()}
  if(t.matches('[data-photo]')&&t.files[0]){syncDraft();const f=t.files[0];t.closest('label').insertAdjacentHTML('beforeend','<span class="small"><span class="spin"></span> Subiendo…</span>');
    try{const r=await storePhoto(f);delete draft.thumbData;delete draft.thumb;delete draft.photo;Object.assign(draft,r);delete draft.blob;delete draft.t0;delete draft.t1;delete draft.d0;delete draft.d1;draft.bg=false;
      if(autoBg()){S.bgBusy=true;paintItem();try{await applyBg(draft,bgProg)}catch(er){toast('No se pudo quitar el fondo: '+(er.message||er))}S.bgBusy=false;bgMsg='';if($('#itemF'))paintItem()}
      if(sample&&!draft.name&&await canImg()){S.afBusy=true;paintItem();try{await autofillItem(draft,r.blob)}catch(er){toast(aiErr(er))}S.afBusy=false}}catch(er){toast('No se pudo subir la foto: '+(er.message||''))}if($('#itemF'))paintItem()}
  if(t.matches('[data-lookphoto]')&&t.files[0]){syncLook();try{const r=await storePhoto(t.files[0]);delete r.blob;Object.assign(draft,r)}catch(er){toast('No se pudo subir la foto')}if($('#lookF'))paintLook()}
  if(t.id==='multiIn'&&t.files.length){const fs=[...t.files];toast(`Subiendo ${fs.length} fotos…`);for(const f of fs){try{const r=await storePhoto(f);const b=r.blob;delete r.blob;let d={id:gid(),rev:true,share:'no',season:'todo',state:'muy bueno',cat:'sup',est:['cat'],...r};
      if(autoBg())try{await applyBg(d,(n,t)=>{bgProg(n,t);toast(bgMsg)})}catch(er){}
      if(sample&&await canImg())try{await autofillItem(d,b)}catch(er){}await put('items',d)}catch(er){toast('Una foto no se pudo subir')}}toast('Listo: revisalas en la bandeja')}
  if(t.id==='ticketIn'&&t.files[0]){toast('Leyendo ticket…');try{const b=await resize(t.files[0],1600,.88);const r=await ask_ai(`Leé este ticket o factura de compra de ropa (Argentina). Respondé SOLO JSON {"tienda":"","fecha":"AAAA-MM-DD o \\"\\"","items":[{"descripcion":"","precio":número o null,"categoria":"una de ${CATS.map(c=>c[0]).join('|')}"}]}. No inventes valores ilegibles: dejalos vacíos o null.`,{images:[b],modelTier:'default'});
    let n=0;for(const it of (r.items||[])){await put('buys',{id:gid(),desc:String(it.descripcion||'Artículo'),price:it.precio??'',date:/^\d{4}-\d\d-\d\d$/.test(r.fecha||'')?r.fecha:today(),store:String(r.tienda||''),cat:CAT[it.categoria]?it.categoria:'acc',est:true});
      await put('items',{id:gid(),rev:true,name:String(it.descripcion||''),cat:CAT[it.categoria]?it.categoria:'sup',price:it.precio??'',bought:/^\d{4}-\d\d-\d\d$/.test(r.fecha||'')?r.fecha:'',store:String(r.tienda||''),share:'no',season:'todo',state:'nuevo',est:['name','cat','price']});n++}
    toast(n?`Se registraron ${n} compras; las prendas quedaron en la bandeja de revisión`:'No encontré artículos legibles en el ticket')}catch(er){toast(aiErr(er))}t.value=''}
  if(t.id==='impIn'&&t.files[0]){try{const o=JSON.parse(await t.files[0].text());if(o.app!=='closet-familiar')throw 0;if(!await ask('¿Importar la copia? Se suman o actualizan los elementos con el mismo identificador.','Importar'))return;let old=0;for(const k of KINDS)for(const x of Object.values(o[k]||{}))if(x&&x.id){for(const f of['thumb','photo','t0','t1'])if(x[f]&&!String(x[f]).includes('/p/')){delete x[f];if(f==='thumb')old++}if(!x.thumb&&!x.thumbData){x.bg=false}await put(k,x)}
    toast(old?`Copia importada. ${old} fotos de la versión anterior no se pueden traer: volvé a cargarlas.`:'Copia importada')}catch(er){toast('El archivo no es una copia válida')}t.value=''}
});
document.addEventListener('submit',async e=>{const f=e.target;e.preventDefault();const v=formVals(f);
  if(f.id==='loginF'){if(!v.email||!v.pass)return lmsg('Completá email y contraseña.');lmsg('Ingresando…');const{data,error}=await sb.auth.signInWithPassword({email:v.email,password:v.pass});if(error)return lmsg(authMsg(error));start(data.user);return}
  if(f.id==='mfaF'){const{data:fs}=await sb.auth.mfa.listFactors();const t=fs?.totp?.[0];if(!t)return lmsg('No hay factor configurado','mfaMsg');const{error}=await sb.auth.mfa.challengeAndVerify({factorId:t.id,code:v.code});if(error)return lmsg(authMsg(error),'mfaMsg');S.mode='boot';const{data:u}=await sb.auth.getUser();start(u.user);return}
  if(f.id==='mfaOnF'){const{error}=await sb.auth.mfa.challengeAndVerify({factorId:S.enroll.id,code:v.code});if(error)return toast(authMsg(error));closeModal();loadFactors();toast('Verificación en dos pasos activada');return}
  if(f.id==='passF'){const{error}=await sb.auth.updateUser({password:v.pass});if(error)return toast(authMsg(error));closeModal();toast('Contraseña guardada');return}
  if(f.id==='famNewF'){const{error}=await sb.rpc('create_family',{fname:v.name});if(error)return toast(error.message);await loadFamily();toast('Familia creada. Tocá “Invitar” para sumar integrantes');return}
  if(f.id==='famJoinF'){const{error}=await sb.rpc('join_family',{fcode:v.code});if(error)return toast(error.message);await loadFamily();toast('Te uniste a la familia');return}
  if(f.id==='itemF'){syncDraft();const d={...draft};const isNew=!S.items[d.id]||d.rev;const wasRev=d.rev;delete d.rev;delete d.asBuy;
    if(!d.name)return toast('Poné un nombre');if(wasRev)d.est=[];await put('items',d);
    if(isNew&&!wasRev&&draft.asBuy&&+d.price)await put('buys',{id:gid(),desc:d.name,price:d.price,date:d.bought||today(),store:d.store||'',cat:d.cat,item:d.id});closeModal();toast('Prenda guardada')}
  if(f.id==='lookF'){syncLook();if(!draft.items.length&&!hasPh(draft))return toast('Elegí al menos una prenda');await put('looks',{...draft});closeModal();toast('Look guardado')}
  if(f.id==='chatF'){const i=$('#chatIn'),t=i.value.trim();if(!t)return;i.value='';i.blur();stylist(t)}
  if(f.id==='budF'){await setP({budgetM:v.budgetM.replace(/\D/g,''),budgetY:v.budgetY.replace(/\D/g,'')});toast('Presupuesto guardado')}
  if(f.id==='profF'){await setP({name:v.name,tone:v.tone,sizes:v.sizes,likes:v.likes,avoid:v.avoid,about:v.about,game:!!v.game});toast('Perfil guardado')}
  if(f.id==='memF'){if(v.t)await put('memo',{id:gid(),t:v.t,src:'manual'});f.reset()}
  if(f.id==='memEF'){await put('memo',{...S.memo[v.id],t:v.t});closeModal()}
  if(f.id==='buyF'){const id=v.id||gid();await put('buys',{...(S.buys[id]||{}),id,desc:v.desc,price:v.price.replace(/[^\d.]/g,''),date:v.date||today(),store:v.store,cat:v.cat,item:v.item,est:false});closeModal()}
  if(f.id==='careF'){if(!v.item)return toast('Elegí una prenda');const id=v.id||gid();await put('care',{...(S.care[id]||{}),id,item:v.item,type:v.type,next:v.next,date:v.date||(v.done?today():''),cost:v.cost.replace(/[^\d.]/g,''),notes:v.notes,done:!!v.done});closeModal()}
  if(f.id==='wishF'){const id=v.id||gid(),old=S.wish[id]||{};const price=v.price.replace(/[^\d.]/g,'');let ph={};const file=f.querySelector('[name=photo]')?.files[0];if(file){try{ph=await storePhoto(file);delete ph.blob}catch(er){toast('No se pudo subir la foto')}}
    const h=[...(old.hist||[])];if(price&&(!h.length||h.at(-1).p!==price))h.push({d:today(),p:price});
    if(v.bought&&!old.bought&&+price)await put('buys',{id:gid(),desc:v.name,price,date:today(),store:v.store,cat:v.cat});
    await put('wish',{...old,id,name:v.name,price,store:v.store,link:url(v.link),prio:v.prio,cat:v.cat,season:v.season,shared:!!v.shared,bought:!!v.bought,hist:h,...ph});closeModal()}
  if(f.id==='loanF'){const i=S.items[v.item];if(!i)return;await putLoan({id:gid(),owner:S.me,borrower:v.to,itemId:i.id,itemName:i.name,thumb:i.thumb||'',thumbData:i.thumb?'':(i.thumbData||''),start:today(),due:v.due,status:'prestada',hist:[{d:today(),a:'prestada',by:S.me}]});closeModal();toast('Préstamo registrado')}
  if(f.id==='renewF'){const l=S.loans[v.id];await putLoan({...l,due:v.due,hist:hist(l,'renovado hasta '+fd(v.due))});closeModal()}
  if(f.id==='tripF'){syncTrip();if(!draft.dest)return toast('Poné un destino');await put('trips',{...draft});S.tripTip='';closeModal();toast('Viaje guardado')}
  if(f.id==='advF'){const file=f.querySelector('[name=photo]').files[0];S.advBusy=true;render();let photo=null,blob=null;
    try{if(file){const r=await storePhoto(file);blob=r.blob;delete r.blob;photo=r}}catch(er){}
    const base={desc:v.desc,price:v.price.replace(/[^\d.]/g,''),link:url(v.link),photo};
    const p=P(),t=today(),rem=(+p.budgetM||0)?(+p.budgetM-spent(t.slice(0,8)+'01',t)):null;
    try{if(!sample)throw {auto:1};const imgs=blob&&await canImg()?[blob]:undefined;
      const r=await ask_ai(`Sos un asesor de compras honesto (no vendés). Evaluá si conviene comprar este producto. Datos del usuario: descripción "${v.desc||'-'}", precio ${base.price?ars(base.price):'no indicado'}, categoría ${CAT[v.cat]||'no indicada'}, color ${v.color||'-'}${v.link?', enlace '+v.link+' (NO podés abrirlo: no inventes datos de la página)':''}. ${imgs?'Hay una foto adjunta.':'Sin foto.'}
Presupuesto mensual restante: ${rem===null?'sin presupuesto definido':ars(rem)}.
${ctxTxt()}
INVENTARIO:\n${inventoryTxt()||'(vacío)'}
Respondé SOLO JSON: {"veredicto":"Comprar|Esperar|No comprar","explicacion":"2-4 oraciones","similares":["ids del inventario parecidos o redundantes"],"looks":número estimado de looks nuevos que habilita,"cpw":"costo por uso estimado con supuesto explícito o \\"\\"","noVerificado":"datos que no pudiste confirmar (material, talle, calidad, etc.)"}`,{images:imgs,modelTier:'default'});
      const ok=new Set(mine().map(i=>i.id).concat(famUsable().map(i=>i.ref)));S.adv={...base,veredicto:String(r.veredicto||'Esperar'),explicacion:String(r.explicacion||''),similares:(r.similares||[]).map(String).filter(x=>ok.has(x)),looks:Number.isFinite(+r.looks)?+r.looks:null,cpw:String(r.cpw||''),noVerificado:String(r.noVerificado||'')}}
    catch(er){const sim=mine().filter(i=>(v.cat&&i.cat===v.cat)&&(!v.color||(i.color||'').toLowerCase().includes(v.color.toLowerCase())));const over=rem!==null&&+base.price>rem;
      S.adv={...base,auto:true,veredicto:sim.length>=2||over?'Esperar':'Comprar',explicacion:`${sim.length?`Ya tenés ${sim.length} prenda(s) parecida(s) de esa categoría y color.`:'No encontré prendas parecidas en tu closet.'} ${over?'Supera lo que te queda del presupuesto del mes.':rem!==null?'Entra en tu presupuesto del mes.':''}${er&&!er.auto?' ('+aiErr(er)+')':''}`,similares:sim.slice(0,6).map(i=>i.id),looks:null,cpw:'',noVerificado:'Material, calidad y calce: no verificables sin IA.'}}
    S.advBusy=false;render()}
});
addEventListener('hashchange',route);
function route(){const h=location.hash.slice(1);S.view=VIEWS.some(v=>v[0]===h)?h:'inicio';closeModalSoft();scrollTo(0,0);render()}
function closeModalSoft(){const m=$('#modal');if(!m.hidden){m.hidden=true;m.innerHTML=''}}

/* ---------- arranque ---------- */
function setStatus(){const n=pending(),c=S.mode==='cloud';$('#sdot').className='dot'+(c&&!n&&ready?' on':'');
  $('#who').textContent=S.mode==='auth'||S.mode==='mfa'||S.mode==='boot'?'':[P().name||S.profName,!c?'solo este dispositivo':!ready?(S.offline?'sin conexión':'conectando…'):n?(flushing?'guardando…':n+' cambios sin subir'):'guardado en la nube'].filter(Boolean).join(' · ');
  const w=$('#warn');let m='';
  if(S.mode==='local')m=S.lsOk===false?'Atención: este navegador no permite guardar datos. Lo que cargues se perderá al cerrar. Iniciá sesión para guardar en la nube.':S.noCfg?'Modo de prueba: la app todavía no está conectada a un servidor. Lo que cargues queda solo en este dispositivo.':'Estás usando la app sin cuenta: lo que cargues queda solo en este dispositivo. Iniciá sesión (en Perfil) para sincronizarlo y compartir con tu familia.';
  else if(c&&S.offline&&!ready)m='Sin conexión: estás viendo la copia guardada en este dispositivo. Los cambios se suben solos al volver la conexión.';
  else if(c&&n&&syncErr)m=`No se pudieron subir ${n} cambios (${syncErr}). Quedan guardados acá y se reintenta solo cada 20 segundos.`;
  w.hidden=!m;w.querySelector('span').textContent=m}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;S.canInstall=true;render()});
if('serviceWorker' in navigator&&/^https?:/.test(location.protocol))navigator.serviceWorker.register('sw.js').catch(()=>{});
const localOnly=()=>{try{return localStorage.getItem('cf-local')==='1'}catch(e){return false}};
lsLoad(LS+':local');route();
(async()=>{
  if(!CFG.SUPABASE_URL||!CFG.SUPABASE_ANON_KEY||!window.supabase||localOnly()){S.mode='local';S.noCfg=!CFG.SUPABASE_URL||!window.supabase;setStatus();render();return}
  S.mode='boot';render();
  sb=supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
  sample=CFG.AI_ENABLED===false?null:{};
  sb.auth.onAuthStateChange((ev,ses)=>{if(ev==='PASSWORD_RECOVERY')setTimeout(()=>A.newPass(),400);if(ev==='SIGNED_IN'&&ses&&!S.me)setTimeout(()=>start(ses.user),0);if(ev==='SIGNED_OUT'&&S.me)location.reload()});
  let ses=null;try{ses=(await sb.auth.getSession()).data.session}catch(e){}
  if(!ses){S.mode='auth';setStatus();render();return}
  start(ses.user)})();
let starting=false;
async function start(user){if(!user||starting||S.me)return;starting=true;
  try{const{data}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();if(data&&data.nextLevel==='aal2'&&data.currentLevel!=='aal2'){S.mode='mfa';starting=false;setStatus();render();return}}catch(e){}
  S.me=user.id;S.email=user.email||'';S.profName=user.user_metadata?.full_name||user.user_metadata?.name||'';
  /* lo cargado sin cuenta en este dispositivo se sube a la cuenta */
  KINDS.forEach(k=>Object.keys(S[k]).forEach(id=>{Q[k+'/'+id]=Q[k+'/'+id]||1}));
  lsLoad();lsSave();try{localStorage.removeItem(LS+':local')}catch(e){}
  assets=true;S.mode='cloud';setStatus();render();
  subscribe();await loadAll();await loadFamily();loadFactors();
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-(S.loadedAt||0)>60000){loadAll();loadFamily()}});
  addEventListener('online',()=>{loadAll();loadFamily()})}
async function loadFactors(){try{const{data}=await sb.auth.mfa.listFactors();S.mfaF=(data?.totp||[]).find(f=>f.status==='verified')||null;render()}catch(e){}}
async function loadAll(){try{const rows=[];for(let off=0;;off+=1000){const{data,error}=await sb.from('docs').select('kind,id,data').eq('user_id',S.me).range(off,off+999);if(error)throw error;rows.push(...data);if(data.length<1000)break}
    const nx={};KINDS.forEach(k=>nx[k]={});rows.forEach(r=>{if(nx[r.kind])nx[r.kind][r.id]=r.data});
    for(const key of Object.keys(Q)){const i=key.indexOf('/'),k=key.slice(0,i),id=key.slice(i+1);if(!nx[k])continue;if(Q[key]==='del')delete nx[k][id];else if(S[k][id])nx[k][id]=S[k][id]}
    KINDS.forEach(k=>S[k]=nx[k]);S.loadedAt=Date.now();S.offline=false;syncErr='';ready=true;lsSave();render();setStatus();flush();schedFam()}
  catch(e){S.offline=true;syncErr=e?.message||'sin conexión';setStatus()}}
function subscribe(){sb.channel('docs-'+S.me).on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'user_id=eq.'+S.me},p=>{
    const r=p.eventType==='DELETE'?p.old:p.new;if(!r||!r.kind||!S[r.kind]||(r.user_id&&r.user_id!==S.me)||Q[r.kind+'/'+r.id])return;
    const c={...S[r.kind]};if(p.eventType==='DELETE')delete c[r.id];else c[r.id]=r.data;S[r.kind]=c;lsSave();render()}).subscribe()}
let lfT;function loadFamilySoon(){clearTimeout(lfT);lfT=setTimeout(loadFamily,400)}
async function loadFamily(){if(!sb||!S.me)return;try{const{data:m,error}=await sb.from('members').select('family_id').eq('user_id',S.me).maybeSingle();if(error)throw error;
    if(!m){S.family=null;S.fam={};S.loans={};S.gifts={};S.members=[];if(S.famCh){sb.removeChannel(S.famCh);S.famCh=null;S.famSub=null}render();return}
    const fid=m.family_id;const[f,mem,fr,lo,gi]=await Promise.all([sb.from('families').select('id,name,code').eq('id',fid).single(),sb.from('members').select('user_id').eq('family_id',fid),sb.from('fam').select('user_id,data').eq('family_id',fid),sb.from('loans').select('data').eq('family_id',fid),sb.from('gifts').select('id,wish_owner,by_user').eq('family_id',fid)]);
    S.family=f.data;S.members=(mem.data||[]).map(r=>r.user_id);
    S.fam=Object.fromEntries((fr.data||[]).map(r=>[r.user_id,{...r.data,uid:r.user_id}]));
    S.loans=Object.fromEntries((lo.data||[]).map(r=>[r.data.id,r.data]));
    S.gifts=Object.fromEntries((gi.data||[]).filter(g=>g.wish_owner!==S.me).map(g=>[g.id,{id:g.id,owner:g.wish_owner,by:g.by_user}]));
    if(S.famSub!==fid)subFamily(fid);render();schedFam()}catch(e){}}
function subFamily(fid){if(S.famCh)sb.removeChannel(S.famCh);S.famSub=fid;const ch=sb.channel('fam-'+fid);
  for(const t of['fam','loans','gifts','members'])ch.on('postgres_changes',{event:'*',schema:'public',table:t,filter:'family_id=eq.'+fid},loadFamilySoon);
  S.famCh=ch.subscribe()}
}
