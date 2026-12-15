{
/* ================= Outils ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const load=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
const isHM=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const isDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(new Date(d+'T12:00'));
const arr=v=>Array.isArray(v)?v:[];const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const pick=(v,ok,d)=>ok.includes(v)?v:d;
const toMin=t=>{const m=/^(\d{1,2}):(\d{2})/.exec(t||'');return m?+m[1]*60+ +m[2]:null};
const fmt=m=>{m=Math.round(m);return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};
const depDefault=()=>{const m=nowMin();return m<525||m>990?540:m};
const km=L=>L>=1000?(L/1000).toFixed(1).replace('.',',')+' km':Math.round(L/10)*10+' m';
const dur=s=>{const m=Math.round(s/60);return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')};

/* ================= Constantes ================= */
const KX=7808.063,KY=11114;
const PRJ=(lo,la)=>[+((lo-6.85)*KX).toFixed(1),+((45.53-la)*KY).toFixed(1)];
const VIL=[["Val d'Isère",1003,906],['La Daille',890,765],['Le Fornet',1257,880],['Tignes Le Lac',425,705],['Val Claret',380,850],['Le Lavachet',520,630],['Tignes 1800',590,355],['Les Brévières',570,250],["Col de l'Iseran",1407,1240],['Grande Motte',190,1305]];
const CN={v:'Verte',b:'Bleue',r:'Rouge',n:'Noire',f:'Naturide'};
const CC={v:'var(--v)',b:'var(--b)',r:'var(--r)',n:'#111',f:'#555'};
const RK={v:0,b:1,r:2,n:3,f:4};
// niveau exigé pour emprunter une piste : les naturides du plan officiel (noires non damées) comptent comme des noires
const rkP=p=>p.nat?3:RK[p.c];
const PT={resto:['#8a3ffc','R','Restaurant'],pique:['#2e7d32','P','Pique-nique'],banc:['#6d8b74','B','Banc'],abri:['#6d8b74','A','Abri'],vue:['#0e8a7e','V','Point de vue'],info:['#ff8a00','!','Info pratique'],pic:['#7a8792','▲','Sommet'],photo:['#c2185b','Ph','Spot photo'],rdv:['#0e4a5c','RV','Rendez-vous'],serv:['#0e4a5c','i','Services']};
const GR={backcountry:'non damée',mogul:'bosses',classic:'damée'};
const NOTES={'face de bellevarde':'Piste de la descente olympique hommes de 1992. Pente maxi annoncée 71 %.','coupe du monde':'Tracé de la piste Coupe du monde « OK » (Oreiller-Killy), qui arrive à La Daille.','ok':'Piste Coupe du monde « OK » (Oreiller-Killy), arrivée à La Daille.','orange':'Rouge qui part au même endroit que la OK, au-dessus de l\'arrivée du Funival.','epaule du charvet':'Noire à bosses, réservée aux bons skieurs. Peut fermer en cas de risque d\'avalanche.','piste s':'Noire naturide du secteur Solaise : balisée, sécurisée, non damée.','foret':'Naturide du Fornet (noire non damée, balisée et sécurisée), dans les arbres.','trolles':'Ancien nom de la piste Johan Clarey.','sache':'La plus longue noire du domaine selon le plan officiel : environ 10 km et 1 200 m de dénivelé jusqu\'aux Brévières. Pas toujours damée. OSM ne nomme qu\'une partie du tracé.','leisse':'Naturide du glacier de la Grande Motte : balisée, sécurisée, non damée.','johan clarey':'Noire de Tovière vers Tignes Le Lac, anciennement « Trolles ».','vallons de la sache':'Itinéraire hors-piste : DVA, pelle, sonde et idéalement un guide.'};
const LNOTES={borsat:'Liaison vers Tignes. Restaurant Les Marmottes au départ.',toviere:'Liaison Tignes Le Lac ↔ sommet de Tovière, vers Val d\'Isère. Point photo au sommet (avec votre forfait).','grande motte':'Téléphérique jusqu\'à 3 456 m, point culminant du domaine.','aiguille percee':'Télésiège 6 places débrayable (2025-26).','tcd10 des boisses':'Point photo à l\'arrivée (avec votre forfait).',olympique:'Du village au Rocher de Bellevarde. Les piétons peuvent faire l\'aller-retour.','perce-neige':'Funiculaire jusqu\'au glacier (3 032 m, restaurant Le Panoramic). Point photo à l\'arrivée.',merles:'Snowpark en haut du télésiège ; Phototrap juste avant l\'arrivée.','vallon de l\'iseran':'Nouvelle télécabine mise en service pour l\'hiver 2024-25.'};
const LINK=new Set(['toviere','fresse','tufs','tommeuses','borsat']);
const EXTRA=[
 ['x2','Folie Douce / La Fruitière','resto',6.94331,45.45701,'Restaurants et après-ski à l\'arrivée de la télécabine de La Daille (2 300 m).'],
 ['x12','Le Refuge de Solaise','resto',6.99258,45.43475,'Hôtel-restaurant au sommet de Solaise, à 2 551 m, dans l\'ancienne gare du téléphérique.'],
 ['x13','Les Marmottes','resto',6.93815,45.44924,'Self-service au départ du télésiège du Borsat, au carrefour Val d\'Isère / Tignes.'],
 ['x14','Le Palet','resto',6.88162,45.45195,'Restaurant d\'altitude au télésiège de Grattalu (2 431 m). Position : départ du télésiège.'],
 ['x15','Sommet de Tovière','photo',6.91962,45.45581,'Point photo officiel : déclenchez-le avec votre forfait.'],
 ['x16','Arrivée télécabine des Boisses','photo',6.9151,45.49029,'Point photo officiel : déclenchez-le avec votre forfait.'],
 ['x18','Arrivée du funiculaire Perce-Neige','photo',6.8912,45.4234,'Point photo officiel : déclenchez-le avec votre forfait.'],
 ['x6','Aiguille Percée','photo',6.89018,45.48352,'Le rocher troué, à voir de près selon le plan officiel.'],
 ['x17','Snowpark (télésiège des Merles)','info',6.87608,45.45977,'Snowpark de Tignes en haut du télésiège des Merles. Phototrap juste avant l\'arrivée.']
];
/* ================= Plan officiel des pistes 2026-27 =================
   Corrections des tracés OpenStreetMap d'après le plan officiel Tignes – Val d'Isère, et éléments de sa légende. */
const PLAN_COL={'combe folle':'n','cugnai':'r','pays desert':'b','rabotch':'r','rosset':'v'};
const PLAN_NAT=new Set(['3000','aiguille percee','campanules','envers de campanules','foret','golf','guerlain chicherit','marmottons','paquerettes','piste s','silene','tunnel']);
const PLAN_HIDE=new Set(['rosolin i','rosolin ii','termignon 1','termignon 2','champagny']);
const PLAN_HARD=new Set(['signal 1','signal 2','3000','tkd1 chardonnet']);
const PLAN_BEG={val:['fornet','solaise','olympique','funival'],tig:['toviere','tcd10 des boisses']};
const PLAN_LAST={val:['toviere','fresse','tufs'],tig:['borsat','tommeuses']};
const SERV_T={wc:'Toilettes',hs:'Salle hors-sac',sec:'Poste de secours',info:'Point info - météo',vue:'Vue panoramique',photo:'Spot photo',det:'Zone détente',dva:'Point de contrôle DVA',sk:'Vente de forfaits'};
const SERV=[['cascade','b','wc'],['cascade','t','sec info'],['montet','t','photo vue'],['cema','t','info wc vue hs photo'],['signal 1','t','photo'],['signal 1','b','dva'],['3000','t','photo'],
 ['fornet','t','vue info sec wc det'],['fornet','b','wc info sk'],['cugnai','t','dva'],['madeleine express','t','vue det'],['glacier','t','photo'],['solaise','t','wc info sec hs vue photo'],
 ['olympique','b','sec wc sk'],['olympique','t','wc info sec det vue photo'],['grand pre','t','dva vue photo'],['daille','b','wc hs info sk'],['daille','t','wc photo'],['slalom','b','sec info'],
 ['fresse','t','det vue'],['toviere','t','vue dva sec info photo det'],['toviere','b','wc sk info'],['grande motte','t','vue'],['perce-neige','t','info dva wc sec'],['tkd1 col du palet','t','vue'],
 ['tsd6 grattalu','t','info sec dva vue'],['aiguille percee','t','sec info dva vue'],['tsd6 aiguille rouge','t','det vue photo'],['tsd6 bollin','b','sk wc'],['lavachet','b','sec'],
 ['tcd8 des brevieres','b','hs wc sk info'],['tcd10 des boisses','b','sk info']];
// [piste, couleur, bout de la piste (haut/bas), cible : piste voisine ou gare (sommet ou départ d'une remontée)]
const PLAN_JOIN=[['violettes','b','top',['p','creux','b']],['arollay','b','top',['l','laisinant','top']],['bruyeres','b','top',['l','aiguille percee','top']],['genepy','b','top',['l','perce-neige','top']],['pyramides','b','bot',['l','fornet','top']],['vallon','b','bot',['l','fornet','top']],['lac/parc a moutons','b','bot',['l','solaise','top']]];
const SIDE={val:"Val d'Isère",tig:'Tignes'};
function planFix(){
 PI.forEach(p=>{const k=key(p.n||'');if(PLAN_COL[k])p.c=PLAN_COL[k];else if(k==='signal'&&p.c==='n')p.c='b';if(PLAN_NAT.has(k)){p.c='f';p.nat=1}});
 LI.forEach(l=>{const k=key(l.n);if(PLAN_HIDE.has(k))l.hide=1;if(PLAN_HARD.has(k))l.hard=1;for(const sd of['val','tig']){if(PLAN_BEG[sd].includes(k))l.beg=sd;if(PLAN_LAST[sd].includes(k))l.last=sd}});
 SERV.forEach(([n,e,codes],i)=>{const l=LI.find(q=>key(q.n)===n);if(!l)return;const s=l.s,m=s.length,sv=codes.split(' ');const x=e==='b'?s[0]:s[m-2],y=e==='b'?s[1]:s[m-1];
  PO.push({id:'sv'+i,t:'serv',n:l.n+(e==='t'?' (sommet)':' (départ)'),x:+x+(e==='t'?4:-4),y:+y,sv,cur:1});(l.sv=l.sv||{})[e]=sv})}
const VILLAGES=[['valdaille',"Val d'Isère ou La Daille",['Olympique','Solaise','Daille','Funival']],['val',"Val d'Isère (village)",['Olympique','Solaise']],['daille','La Daille',['Daille','Funival']],['fornet','Le Fornet',['Fornet']],['lac','Tignes Le Lac',['Tovière','Palafour']],['lavachet','Le Lavachet',['TSD6 Chaudannes']],['claret','Val Claret',['Tufs','Perce-Neige','Fresse']],['1800','Tignes 1800',['TCD10 des Boisses']],['brev','Les Brévières',['TCD8 des Brévières']]];
const IT=[
 {id:'i1',n:'Le grand tour Val ↔ Tignes',lvl:'r',d:'Des rouges des deux côtés : Bellevarde et La Daille côté Val d\'Isère, Grande Motte et Palafour côté Tignes.',p:[['Coupe du Monde','r'],['Santons haut','r'],['Double M','r'],['Merles','r']]},
 {id:'i2',n:'Les noires de Val d\'Isère',lvl:'n',d:'Les noires de Bellevarde, de Solaise et du Fornet.',p:[['Face de Bellevarde','n'],['Épaule du Charvet','n'],['Piste S','n'],['Rhône-Alpes','n'],['Forêt','n']]},
 {id:'i3',n:'Glacier de la Grande Motte',lvl:'r',d:'Le haut du domaine, jusqu\'à 3 456 m, puis la Double M jusqu\'à Val Claret. Déjeuner possible au Panoramic (3 032 m).',p:[['Glacier','r'],['Rimaye','r'],['Dahu','r'],['Double M','r']]},
 {id:'i4',n:'La Sache jusqu\'aux Brévières',lvl:'n',d:'La plus longue noire du domaine selon le plan officiel, et la Johan Clarey au-dessus de Tignes Le Lac.',p:[['Sache','n'],['Johan Clarey','n']]},
 {id:'i5',n:'Iseran, Pissaillas & Fornet',lvl:'r',d:'Le secteur du col de l\'Iseran et du glacier du Pissaillas, puis la Forêt (noire) jusqu\'au Fornet.',p:[['Moraine','r'],['Combe du Géant','r'],['Pont Abatte','b'],['Mangard','r'],['Forêt','n']]}
];

/* ================= État ================= */
let PI=[],LI=[],PO=[],OLD={},byId={};
let SUNM=null,sunImg3=null,ME=null,DAY,GUIDE=null,DONEAT={};
const HOSTED=window.isSecureContext&&!/claude|anthropic|claudeusercontent/i.test(location.hostname);
const GEO=HOSTED&&'geolocation' in navigator;
let done,fav,mine,filt,bgMode,ST;
// Séjour (dates affichées dans « Aujourd'hui ») et mise en page grand écran (carte + panneau)
const STAY={from:'2027-03-20',to:'2027-03-27'};
const WIDE=matchMedia('(min-width:900px) and (min-height:560px)'),PANELS=['vToday','vIt','vMe'];let PANEL='vToday';
const svg=$('#map'),vp=$('#vp');
let X0,Y0,VW,VH,CX,CY;

fetch('data.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(D=>{try{init(D)}catch(e){console.error(e);bootFail(true)}}).catch(()=>bootFail(false));
function bootFail(code){const l=$('#loading');if(!l)return;l.innerHTML=`<div style="text-align:center;padding:20px"><p>${code?'Un problème est survenu au démarrage.':'La carte n\'a pas pu se charger (réseau ?).'}</p><button class="btn" onclick="location.reload()">Réessayer</button></div>`}

function init(D){
 PI=D.pistes;LI=D.lifts;PO=D.pois;OLD=D.old||{};
 EXTRA.forEach(([id,n,t,lo,la,nt])=>{const[x,y]=PRJ(lo,la);PO.push({id,n,t,x,y,nt,cur:1})});
 planFix();
 PI.forEach((p,i)=>byId[p.id]={...p,k:'p',i});LI.forEach((l,i)=>byId[l.id]={...l,k:'l',i});PO.forEach(o=>byId[o.id]={...o,k:'o'});
 // stockage + migration des versions précédentes
 const mig=ids=>{const out=new Set();(ids||[]).forEach(i=>{if(byId[i])out.add(i);else if(OLD[i])out.add(OLD[i])});return out};
 const ids=v=>arr(v).filter(i=>typeof i==='string');
 done=Array.isArray(load('tvi3.done',null))?new Set(ids(load('tvi3.done',[]))):mig(ids(load('tvi2.done',[])));
 fav=Array.isArray(load('tvi3.fav',null))?new Set(ids(load('tvi3.fav',[]))):mig(ids(load('tvi2.fav',[])));
 mine=arr(load('tvi3.pois',null)??load('tvi2.pois',[])).filter(m=>m&&typeof m.id==='string'&&isFinite(m.x)&&isFinite(m.y)).map(m=>({...m,n:String(m.n||'Point').slice(0,40),t:PT[m.t]?m.t:'rdv',x:+m.x,y:+m.y}));
 filt=Object.assign({v:1,b:1,r:1,n:1,f:1,l:1,resto:1,rvil:1,pique:1,vue:1,mine:1,serv:1},obj(load('tvi3.filt',{})));
 bgMode=load('tvi3.bg',load('tvi2.bg','plan'));if(bgMode!=='plan'&&bgMode!=='ortho')bgMode='plan';
 ST=Object.assign({home:'valdaille',pace:1,wait:6,link:'16:15',close:'16:45',lvl:2},obj(load('tvi3.set',{})));
 ST.home=pick(ST.home,VILLAGES.map(v=>v[0]),'valdaille');ST.pace=pick(+ST.pace,[.65,1,1.4],1);ST.wait=pick(+ST.wait,[1,3,6,10],6);ST.lvl=pick(+ST.lvl,[1,2,3],2);
 if(!isHM(ST.link))ST.link='16:15';if(!isHM(ST.close))ST.close='16:45';ST.eco=!!ST.eco;ST.glove=!!ST.glove;
 persist();
 let a=1e9,b=1e9,c=-1e9,d=-1e9;PI.forEach(p=>p.s.forEach(s=>{for(let i=0;i<s.length;i+=2){a=Math.min(a,s[i]);c=Math.max(c,s[i]);b=Math.min(b,s[i+1]);d=Math.max(d,s[i+1])}}));
 X0=a-40;Y0=b-40;VW=c-a+80;VH=d-b+80;CX=X0+VW/2;CY=Y0+VH/2;
 svg.setAttribute('viewBox',`${X0} ${Y0} ${VW} ${VH}`);
 $('#loading').remove();
 draw();drawBg();renderLayers();renderIt();renderList();renderMe();initRoute();initExtras();initExtras2();
 focusOn(720,790,svg.clientWidth<700?2.3:1.3);initToday();
}
const persist=()=>{save('tvi3.done',[...done]);save('tvi3.fav',[...fav]);save('tvi3.pois',mine)};

/* ================= Dessin 2D ================= */
const pathOf=segs=>segs.map(s=>{let d='M'+s[0]+' '+s[1];for(let i=2;i<s.length;i+=2)d+='L'+s[i]+' '+s[i+1];return d}).join('');
const segLen=s=>{let L=0;for(let i=2;i<s.length;i+=2)L+=Math.hypot(s[i]-s[i-2],s[i+1]-s[i-1]);return L};
const midOf=segs=>{const s=segs.reduce((a,b)=>segLen(b)>segLen(a)?b:a);let h=segLen(s)/2;for(let i=2;i<s.length;i+=2){const l=Math.hypot(s[i]-s[i-2],s[i+1]-s[i-1]);if(h<=l){const t=h/l;return[s[i-2]+(s[i]-s[i-2])*t,s[i-1]+(s[i+1]-s[i-1])*t]}h-=l}return[s[0],s[1]]};
const mainSeg=p=>p.s.reduce((a,b)=>segLen(b)>segLen(a)?b:a);
const centerOf=it=>it.k==='p'?midOf(it.s):it.k==='l'?midOf([it.s]):[it.x,it.y];
const ORDER={b:1,v:2,r:3,n:4,f:5};
let LABS=[];
function draw(){
 const ps=[...PI].sort((a,b)=>(a.n?1:0)-(b.n?1:0)||ORDER[a.c]-ORDER[b.c]);
 const pist=ps.map(p=>{const d=pathOf(p.s);return `<g class="piste p${p.c}" data-id="${esc(p.id)}"><path class="case" d="${d}"/><path class="pz" d="${d}"/><path class="hit" d="${d}"/></g>`}).join('');
 const lifts=LI.map(l=>{if(l.hide)return '';const d=pathOf([l.s]);return `<g class="lift" data-id="${esc(l.id)}"><path class="lf${l.ap?' ap':''}" d="${d}"/><path class="hit" d="${d}"/></g>`}).join('');
 LABS=[];
 PI.filter(p=>p.n).forEach(p=>{const[x,y]=midOf(p.s);LABS.push({x,y,t:p.n,cls:'lbl p'+p.c,id:p.id,pr:{n:55,r:50,f:44,b:42,v:38}[p.c]+Math.min(10,p.L/500),mz:p.L>1500||p.c==='n'?2.2:4,dy:'-0.5em'})});
 LI.filter(l=>l.t!=='Tapis'&&!l.hide).forEach(l=>{const[x,y]=midOf([l.s]);const big=['Télécabine','Téléphérique','Funiculaire'].includes(l.t);LABS.push({x,y,t:l.n,cls:'lbl lt lift',id:l.id,pr:big?60:35,mz:big?2.2:5,dy:'1.2em'})});
 PO.filter(o=>o.t==='pic'&&o.n&&o.x>X0&&o.x<X0+VW&&o.y>Y0&&o.y<Y0+VH).forEach(o=>LABS.push({x:o.x,y:o.y,t:o.n+(o.e?' '+o.e:''),cls:'lbl pk',pr:20,mz:4,dy:'1.4em'}));
 VIL.forEach(([t,x,y])=>LABS.push({x,y,t,cls:'lbl v',pr:100,mz:0,dy:'0.35em',big:1}));
 const lab=LABS.map((l,i)=>`<text class="${l.cls} off" data-li="${i}"${l.id?` data-for="${esc(l.id)}"`:''} x="${l.x}" y="${l.y}" dy="${l.dy}" text-anchor="middle">${esc(l.t)}</text>`).join('');
 vp.innerHTML=`<rect x="${X0-3000}" y="${Y0-3000}" width="${VW+6000}" height="${VH+6000}" fill="var(--snow)"/><g id="gBg"></g><g id="gSun"></g><g id="gP">${pist}</g><g id="gDone"></g><g id="gL">${lifts}</g><g id="gRoute"></g><g id="gLab">${lab}</g><g id="gPoi"></g><g id="gTrk"></g><g id="gMe"></g>`;
 LABS.forEach((l,i)=>l.el=vp.querySelector(`[data-li="${i}"]`));
 drawPoi();drawDone();
}
function poiG(o,cls){const[c,t]=o.t==='serv'?['#0e4a5c',o.sv.includes('wc')?'WC':o.sv.includes('sec')?'+':'i']:PT[o.t]||PT.vue;const pk=o.t==='pic';
 return `<g class="poi ${cls}" data-id="${esc(o.id)}" transform="translate(${o.x} ${o.y})"><g class="ic">${pk?`<path d="M0-7L7 5H-7Z" fill="${c}" stroke="var(--snow)" stroke-width="1.5"/><circle r="12" fill="transparent"/>`:`<circle r="${t.length>1?10:8.5}" fill="${c}"/><text text-anchor="middle" y="3.5">${t}</text>`}</g></g>`}
function drawPoi(){$('#gPoi').innerHTML=PO.filter(o=>o.t!=='pic'||(o.n&&o.x>X0&&o.x<X0+VW&&o.y>Y0&&o.y<Y0+VH)).map(o=>{
  let c='poi-'+o.t;if(o.t==='serv')c+=' z3';else if(o.t==='resto'&&o.vil)c='poi-rvil z3';else if(o.t==='banc'||o.t==='abri'||o.t==='pic')c+=' z3';else if(o.t==='pique')c+=' z3';return poiG(o,c)}).join('')+mine.map(o=>poiG(o,'poi-mine')).join('');scaleIcons()}
function drawDone(){$('#gDone').innerHTML=PI.filter(p=>done.has(p.id)).map(p=>`<path class="dn" d="${pathOf(p.s)}"/>`).join('')}

/* fond IGN */
const BB=[6.84,7.11,45.385,45.535],NT=4,HX=7,HY=6,HL0=6.86,HLA=45.515,HD=0.03,HDL=0.021;
const hLoaded=new Set();let hiDone=false;
const bgImg=(f,lo0,lo1,la0,la1)=>{const[x0,y0]=PRJ(lo0,la1),[x1,y1]=PRJ(lo1,la0);return `<image href="fond/${f}.webp" x="${x0}" y="${y0}" width="${(x1-x0).toFixed(1)}" height="${(y1-y0).toFixed(1)}" preserveAspectRatio="none"/>`};
function drawBg(){const g=$('#gBg');hiDone=false;hLoaded.clear();g.setAttribute('class','bg-'+bgMode);svg.classList.toggle('photo',bgMode==='ortho');if(typeof sizeText==='function'&&X0!==undefined)sizeText();
 g.innerHTML=bgMode==='aucun'?'':bgImg(bgMode+'_lo',BB[0],BB[1],BB[2],BB[3])+'<g id="gHi"></g><g id="gHi2"></g><g id="gWp"></g><g id="gWc"></g>';wK.clear();hiBg();
 document.querySelectorAll('#bgSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.bg===bgMode))}
function viewRect(){const r=svg.getBoundingClientRect();const a=toSvg(r.left,r.top),b=toSvg(r.right,r.bottom);return[(a.x-tx)/k,(a.y-ty)/k,(b.x-tx)/k,(b.y-ty)/k]}
function hiBg(){if(bgMode==='aucun')return;const eco=ST&&ST.eco;wmts();
 if(!hiDone&&k>=1.8){hiDone=true;const dlo=(BB[1]-BB[0])/NT,dla=(BB[3]-BB[2])/NT;let s='';for(let i=0;i<NT;i++)for(let j=0;j<NT;j++)s+=bgImg(`${bgMode}_${i}_${j}`,BB[0]+i*dlo,BB[0]+(i+1)*dlo,BB[3]-(j+1)*dla,BB[3]-j*dla);$('#gHi').innerHTML=s}
 if(k<3.2||eco)return;const[vx0,vy0,vx1,vy1]=viewRect();let s='';
 for(let i=0;i<HX;i++)for(let j=0;j<HY;j++){const id=i+'_'+j;if(hLoaded.has(id))continue;const lo0=HL0+i*HD,la1=HLA-j*HDL;const[x0,y0]=PRJ(lo0,la1),[x1,y1]=PRJ(lo0+HD,la1-HDL);
  if(x1<vx0||x0>vx1||y1<vy0||y0>vy1)continue;hLoaded.add(id);s+=bgImg(`${bgMode}_h${i}_${j}`,lo0,lo0+HD,la1-HDL,la1)}
 if(s)$('#gHi2').insertAdjacentHTML('beforeend',s)}

/* tuiles IGN détaillées (WMTS, version installée, mises en cache par le service worker) */
const wK=new Set();
const WL={plan:['GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2','image/png'],ortho:['ORTHOIMAGERY.ORTHOPHOTOS','image/jpeg'],cont:['ELEVATION.CONTOUR.LINE','image/png']};
const wURL=(L,z,x,y)=>`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${WL[L][0]}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}&FORMAT=${WL[L][1]}`;
const t2lo=(x,z)=>x/2**z*360-180,t2la=(y,z)=>Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))*180/Math.PI;
const lo2t=(lo,z)=>Math.floor((lo+180)/360*2**z),la2t=(la,z)=>{const r=la*Math.PI/180;return Math.floor((1-Math.asinh(Math.tan(r))/Math.PI)/2*2**z)};
const PRJf=(lo,la)=>[(lo-6.85)*KX,(45.53-la)*KY];
function wmts(){const gp=$('#gWp'),gc=$('#gWc');if(!gp)return;
 if(!HOSTED||(ST&&ST.eco)||k<6){if(wK.size){gp.innerHTML='';gc.innerHTML='';wK.clear()}return}
 const mc=10*unit()/k;const zo=mc<1.6?18:17;
 const lays=bgMode==='ortho'?[['ortho',17,gp],...(zo>17?[['ortho',18,gp]]:[])]:[['plan',17,gp],['cont',17,gc]];
 const[vx0,vy0,vx1,vy1]=viewRect();const lo0=vx0/KX+6.85,lo1=vx1/KX+6.85,laN=45.53-vy0/KY,laS=45.53-vy1/KY;const want=new Set();
 for(const[L,z,g]of lays){const x0=lo2t(lo0,z),x1=lo2t(lo1,z),y0=la2t(laN,z),y1=la2t(laS,z);if((x1-x0+1)*(y1-y0+1)>140)continue;let h='';
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const kk=L+z+'/'+x+'/'+y;want.add(kk);if(wK.has(kk))continue;wK.add(kk);
   const[a,b]=PRJf(t2lo(x,z),t2la(y,z)),[c,d]=PRJf(t2lo(x+1,z),t2la(y+1,z));h+=`<image data-k="${kk}" href="${wURL(L,z,x,y)}" x="${a.toFixed(2)}" y="${b.toFixed(2)}" width="${(c-a+.05).toFixed(2)}" height="${(d-b+.05).toFixed(2)}" preserveAspectRatio="none"/>`}
  if(h)g.insertAdjacentHTML('beforeend',h)}
 [gp,gc].forEach(g=>g.querySelectorAll('image').forEach(im=>{if(!want.has(im.dataset.k)){wK.delete(im.dataset.k);im.remove()}}))}
document.addEventListener('error',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.k&&t.parentNode&&/^g(Wp|Wc)$/.test(t.parentNode.id))t.style.display='none'},true);
/* détail hors ligne : plan + courbes au niveau 17 le long des pistes et remontées */
function offTiles(){const S=new Set();const add=(x,y)=>{const lo=x/KX+6.85,la=45.53-y/KY;S.add(lo2t(lo,17)+'/'+la2t(la,17))};
 PI.forEach(p=>p.s.forEach(s=>{for(let i=0;i<s.length;i+=2)add(s[i],s[i+1])}));LI.forEach(l=>{const s=l.s;for(let i=0;i<s.length;i+=2)add(s[i],s[i+1])});return[...S]}
async function renderOff(){const b=$('#layOff');if(!HOSTED||!('caches' in window)){b.hidden=true;return}b.hidden=false;
 const T=offTiles();const c=await caches.open('tvi-tiles-pack');const have=(await c.keys()).length;const tot=T.length*2;
 b.innerHTML=`<h4>Détail hors ligne</h4><p class="small" style="margin:0 0 8px">En zoomant fort, la carte charge le plan IGN détaillé et les courbes de niveau (tous les 5 m) quand il y a du réseau. Pour les avoir aussi sans réseau le long des pistes : ${tot} images, environ ${Math.round(tot*0.03)} Mo, à faire en wifi. La photo aérienne détaillée reste en ligne seulement.</p><div class="row"><button class="btn ghost" id="offDl" style="flex:1">${have>=tot*.95?'Déjà téléchargé ✓ (mettre à jour)':have?`Reprendre (${Math.round(have/tot*100)} %)`:'Télécharger'}</button>${have?'<button class="btn ghost" id="offRm">Effacer</button>':''}</div><div class="small" id="offP"></div>`;
 $('#offDl').onclick=offDl;if($('#offRm'))$('#offRm').onclick=async()=>{await caches.delete('tvi-tiles-pack');renderOff()}}
let offBusy=false;
async function offDl(){if(offBusy)return;offBusy=true;try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}
 const c=await caches.open('tvi-tiles-pack');const have=new Set((await c.keys()).map(r=>r.url));const U=[];offTiles().forEach(t=>{const[x,y]=t.split('/');['plan','cont'].forEach(L=>{const u=wURL(L,17,x,y);if(!have.has(u))U.push(u)})});
 let ok=0,ko=0;const n=U.length;const p=$('#offP');const job=async()=>{while(U.length){const u=U.shift();try{const r=await fetch(u,{mode:'cors'});if(r.ok){await c.put(u,r);ok++}else ko++}catch(e){ko++}if(p)p.textContent=`${ok+ko} / ${n}${ko?' · '+ko+' échecs':''}`}};
 await Promise.all([job(),job(),job(),job()]);offBusy=false;toast(ko?`Terminé avec ${ko} échecs : relancez plus tard`:'Détail hors ligne enregistré');renderOff()}
$('#layBtn').addEventListener('click',()=>setTimeout(()=>{if($('#lay').classList.contains('on'))renderOff()},0));

/* ================= Zoom, déplacement, étiquettes ================= */
let k=1,tx=0,ty=0,raf=0,dtm=0;
const unit=()=>Math.max(VW/(svg.clientWidth||1),VH/(svg.clientHeight||1));
function scaleIcons(){const s=`scale(${(unit()/k).toFixed(4)})`;vp.querySelectorAll('.ic').forEach(e=>e.setAttribute('transform',s))}
const style=document.createElement('style');document.head.appendChild(style);
function sizeText(){const u=unit()/k;const f=svg.classList.contains('photo')?1.6:1;style.textContent=`.lbl{font-size:${(12*u).toFixed(3)}px!important;stroke-width:${(3.5*u*f).toFixed(3)}px}.lbl.v{font-size:${(17*u).toFixed(3)}px!important;stroke-width:${(4*u*f).toFixed(3)}px}`}
function declutter(){const m=vp.getScreenCTM();if(!m)return;const r=svg.getBoundingClientRect();const hl=svg.classList.contains('hl');const placed=[];
 const order=LABS.map((l,i)=>i).sort((a,b)=>LABS[b].pr-LABS[a].pr);
 for(const i of order){const l=LABS[i];let show=k>=l.mz&&!(hl&&l.id&&!l.el.classList.contains('on'));
  if(show&&l.id){const f=l.id[0]==='l'?'l':(byId[l.id]||{}).c;if(f&&!filt[f])show=false}
  if(show){const sx=m.a*l.x+m.c*l.y+m.e,sy=m.b*l.x+m.d*l.y+m.f;const fs=l.big?17:12;const w=l.t.length*fs*.52+6,h=fs*1.25;const oy=l.dy==='-0.5em'?-fs*.9:l.dy==='0.35em'?0:fs*1.1;
   const bx=[sx-w/2,sy+oy-h/2,sx+w/2,sy+oy+h/2];
   if(bx[2]<r.left-20||bx[0]>r.right+20||bx[3]<r.top-20||bx[1]>r.bottom+20)show=false;
   else if(placed.some(p=>!(bx[2]<p[0]||bx[0]>p[2]||bx[3]<p[1]||bx[1]>p[3])))show=false;else placed.push(bx)}
  if(l.el.classList.contains('off')===show)l.el.classList.toggle('off',!show)}}
const apply=()=>{vp.setAttribute('transform',`translate(${tx} ${ty}) scale(${k})`);if(!raf)raf=requestAnimationFrame(()=>{raf=0;svg.classList.toggle('k3',k>=3.2&&k<7);svg.classList.toggle('k4',k>=7);scaleIcons();sizeText()});clearTimeout(dtm);dtm=setTimeout(()=>{declutter();hiBg();drawArrows()},120)};
const toSvg=(cx,cy)=>{const pt=svg.createSVGPoint();pt.x=cx;pt.y=cy;return pt.matrixTransform(svg.getScreenCTM().inverse())};
let userMoved=0;
const zoomAt=(px,py,f)=>{const nk=Math.min(HOSTED?40:14,Math.max(.8,k*f));tx=px-(px-tx)*nk/k;ty=py-(py-ty)*nk/k;k=nk;apply()};
const fit=()=>{k=1;tx=0;ty=0;apply()};
const focusOn=(x,y,z=4.5)=>{k=z;tx=CX-x*k;ty=CY-y*k;apply()};
function fitBox(a,b,c,d){const z=Math.min(9,.8*Math.min(VW/Math.max(c-a,30),VH/Math.max(d-b,30)));focusOn((a+c)/2,(b+d)/2,z)}
const ptrs=new Map();let start=null,downT=null,moved=0,pinch=null;
svg.addEventListener('pointerdown',e=>{ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});if(ptrs.size===1){start={x:e.clientX,y:e.clientY,tx,ty};downT=e.target;moved=0}else if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),k}}});
window.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(ptrs.size===2&&pinch){const[a,b]=[...ptrs.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);const m=toSvg((a.x+b.x)/2,(a.y+b.y)/2);zoomAt(m.x,m.y,(pinch.k*d/pinch.d)/k);moved=99;userMoved=Date.now()}
 else if(ptrs.size===1&&start){moved=Math.max(moved,Math.hypot(e.clientX-start.x,e.clientY-start.y));if(moved>6){userMoved=Date.now();const p0=toSvg(start.x,start.y),p1=toSvg(e.clientX,e.clientY);tx=start.tx+p1.x-p0.x;ty=start.ty+p1.y-p0.y;apply()}}});
const up=e=>{if(!ptrs.has(e.pointerId))return;ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;
 if(ptrs.size===0){if(moved<=6&&start)tap(e);start=null}else{const r=[...ptrs.values()][0];start={x:r.x,y:r.y,tx,ty};moved=99}};
window.addEventListener('pointerup',up);window.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);start=null;pinch=null});
svg.addEventListener('wheel',e=>{e.preventDefault();const p=toSvg(e.clientX,e.clientY);zoomAt(p.x,p.y,e.deltaY<0?1.2:1/1.2)},{passive:false});
const zc=()=>{const r=svg.getBoundingClientRect();return toSvg(r.left+r.width/2,r.top+r.height/2)};
$('#zin').onclick=()=>{const c=zc();zoomAt(c.x,c.y,1.6)};$('#zout').onclick=()=>{const c=zc();zoomAt(c.x,c.y,1/1.6)};$('#zfit').onclick=fit;
new ResizeObserver(()=>{if(X0!==undefined)apply()}).observe(svg);

let addMode=false,pending=null,pickMode=null;
function worldOf(e){const p=toSvg(e.clientX,e.clientY);return{x:+((p.x-tx)/k).toFixed(1),y:+((p.y-ty)/k).toFixed(1)}}
function tap(e){
 if(pickMode){const w=worldOf(e);pickAt(pickMode,w.x,w.y);return}
 if(addMode){pending=worldOf(e);$('#pName').value='';$('#dlgAdd').classList.add('on');$('#pName').focus();return}
 $('#lay').classList.remove('on');
 if(downT&&downT.closest&&downT.closest('#gMe')){openMe();return}
 const g=downT&&downT.closest&&downT.closest('[data-id]');
 if(g)openSheet(g.dataset.id);else closeSheet();
}
const setAdd=v=>{addMode=v;$('#addBtn').setAttribute('aria-pressed',v);$('#addBtn').textContent=v?'Touchez la carte…':'+ Mon point'};
$('#addBtn').onclick=()=>{setAdd(!addMode);closeSheet()};
$('#fAdd').addEventListener('submit',e=>{e.preventDefault();const n=$('#pName').value.trim();if(!n||!pending)return;mine.push({id:'m'+Date.now(),n,t:$('#pType').value,x:pending.x,y:pending.y,own:1,ts:new Date().toLocaleDateString('fr-FR')});persist();drawPoi();renderMe();fillPlaces();$('#dlgAdd').classList.remove('on');setAdd(false)});
$('#pCancel').onclick=()=>$('#dlgAdd').classList.remove('on');

/* ================= Calques ================= */
const FP=[['v','Vertes','var(--v)'],['b','Bleues','var(--b)'],['r','Rouges','var(--r)'],['n','Noires','#111'],['f','Naturide','#555']];
const FO=[['l','Remontées','var(--lift)'],['resto','Restos d\'altitude','#8a3ffc'],['rvil','Restos du village','#b48cff'],['pique','Pique-nique & bancs','#2e7d32'],['vue','Vues, photos & infos','#0e8a7e'],['serv','Toilettes, secours, infos','#0e4a5c'],['mine','Mes points','#c2185b']];
function renderLayers(){const ch=a=>a.map(([f,n,c])=>`<button class="chip" data-f="${f}" aria-pressed="${!!filt[f]}"><i style="background:${c}"></i>${n}</button>`).join('');
 $('#chP').innerHTML=ch(FP);$('#chO').innerHTML=ch(FO);[...FP,...FO].forEach(([f])=>svg.classList.toggle('hide-'+f,!filt[f]));
 const lbl=(a,big)=>{const off=a.some(([f])=>!filt[f]);return big?(off?'Tout afficher':'Tout masquer'):(off?'tout afficher':'tout masquer')};
 $('#layAll').textContent=lbl([...FP,...FO],1);document.querySelectorAll('#lay [data-grp]').forEach(b=>b.textContent=lbl(b.dataset.grp==='P'?FP:FO));
 if(typeof T3!=='undefined'&&T3)T3.paint();
 const off=[...FP,...FO].filter(([f])=>!filt[f]).length;$('#layBtn').textContent=off?`Calques · ${off} masqué${off>1?'s':''}`:'Calques';declutter()}
$('#layBtn').onclick=()=>{$('#lay').classList.toggle('on');closeSheet()};
$('#lay').addEventListener('click',e=>{const a=e.target.closest('#layAll,[data-grp]');if(a){const L=a.id==='layAll'?[...FP,...FO]:a.dataset.grp==='P'?FP:FO;const v=L.some(([f])=>!filt[f])?1:0;L.forEach(([f])=>filt[f]=v);save('tvi3.filt',filt);renderLayers();return}
 const b=e.target.closest('[data-f]');if(b){filt[b.dataset.f]=filt[b.dataset.f]?0:1;save('tvi3.filt',filt);renderLayers();return}
 const g=e.target.closest('[data-bg]');if(g){bgMode=g.dataset.bg;save('tvi3.bg',bgMode);drawBg()}});

/* ================= Fiche détail ================= */
let selEl=null;
const findItem=id=>byId[id]||(()=>{const m=mine.find(m=>m.id===id);return m&&{...m,k:'o',own:1}})();
function favBtn(id){return `<button class="btn ghost" data-act="fav" data-id="${esc(id)}">${fav.has(id)?'★ Favori':'☆ Favori'}</button>`}
function goBtns(id){return `<button class="btn ghost" data-act="goto" data-id="${esc(id)}">Y aller</button><button class="btn ghost" data-act="from" data-id="${esc(id)}">Partir d'ici</button><button class="btn ghost" data-tact="rdv" data-id="${esc(id)}">Envoyer à l'autre</button>`}
function profSvg(p){const z=p.pr;if(!z||z.length<2)return '';const mx=Math.max(...z),mn=Math.min(...z),W=300,H=70,pad=4;const sx=i=>pad+i*(W-2*pad)/(z.length-1),sy=v=>pad+(mx-v)/(mx-mn||1)*(H-2*pad-12);
 const pts=z.map((v,i)=>sx(i).toFixed(1)+','+sy(v).toFixed(1)).join(' ');
 return `<svg class="prof" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Profil de la piste"><polygon points="${pad},${H-12} ${pts} ${W-pad},${H-12}" fill="${p.c==='n'?'currentColor':CC[p.c]}" opacity=".18"/><polyline points="${pts}" fill="none" stroke="${p.c==='n'?'currentColor':CC[p.c]}" stroke-width="2.5" vector-effect="non-scaling-stroke"/><text x="${pad}" y="${H-1}" font-size="10" fill="currentColor" opacity=".6">${mx} m</text><text x="${W-pad}" y="${H-1}" font-size="10" text-anchor="end" fill="currentColor" opacity=".6">${mn} m · ${km(p.pL)}</text></svg>`}
const liftClose=l=>LINK.has(key(l.n))?ST.link:ST.close;
function openSheet(id){
 const it=findItem(id);if(!it)return;$('#lay').classList.remove('on');
 if(selEl)selEl.classList.remove('sel');selEl=vp.querySelector(`[data-id="${CSS.escape(id)}"]`);if(selEl&&it.k!=='o')selEl.classList.add('sel');
 let h='';
 if(it.k==='p'){const nt=NOTES[key(it.n)];
  h=`<h3><span class="badge" style="background:${CC[it.c]}">${CN[it.c]}</span>${esc(it.n||'Piste sans nom')}</h3>
  <div class="kv4"><div><b>${km(it.L)}</b>longueur</div><div><b>${it.dz} m</b>dénivelé</div><div><b>${it.avg} %</b>pente moy.</div><div><b>${it.max} %</b>pente max</div></div>
  <div class="meta">Haut ${it.top} m → bas ${it.bot} m${it.g&&GR[it.g]?' · '+GR[it.g]:''}${it.n?'':' · nom absent d\'OSM'}${it.s.length>1?' · '+it.s.length+' tronçons':''} · pentes calculées sur le relief IGN</div>
  ${profSvg(it)}${nt?`<p class="note">${esc(nt)}</p>`:it.c==='f'?'<p class="note">Itinéraire balisé non damé ou hors-piste : vérifier les conditions et l\'équipement.</p>':''}
  ${snowLine(it)}<div class="row"><button class="btn ${done.has(id)?'':'acc'}" data-act="done" data-id="${esc(id)}">${done.has(id)?'✓ Faite':'Marquer faite'}</button>${favBtn(id)}${it.n?`<button class="btn ghost" data-act="dayadd" data-id="${esc(id)}">${DAY.list.includes(id)?'✓ Dans ma journée':'+ Ma journée'}</button>`:''}${goBtns(id)}</div>`}
 else if(it.k==='l'){const tr=it.L/it.v/60;
  h=`<h3><span class="badge" style="background:var(--head)">${esc(it.t)}</span>${esc(it.n)}</h3>
  <div class="kv4"><div><b>+${it.top-it.bot} m</b>montée</div><div><b>${km(it.L)}</b>longueur</div><div><b>${Math.max(1,Math.round(tr))} min</b>trajet</div><div><b>${liftClose(it)}</b>fermeture*</div></div>
  <div class="meta">Bas ${it.bot} m → haut ${it.top} m${it.o?' · '+esc(it.o)+' places':''}</div>
  <p class="note">${it.ap?'Funiculaire souterrain : tracé approximatif. ':''}${esc(LNOTES[key(it.n)]||'')} <span class="small">*Heure indicative, réglable dans Mon séjour.</span></p>
  ${[it.hard?'Téléski difficile (bons skieurs)':'',it.last?'Dernière remontée de retour vers '+SIDE[it.last]+' : ne la ratez pas':'',it.beg?'Conseillée aux débutants pour rentrer à '+SIDE[it.beg]:''].filter(Boolean).map(t=>`<div class="warn" style="background:var(--snow);color:var(--ink)">${esc(t)}</div>`).join('')}${it.sv?`<p class="note">${it.sv.t?'<b>Au sommet</b> : '+it.sv.t.map(c=>esc(SERV_T[c])).join(', ')+'<br>':''}${it.sv.b?'<b>Au départ</b> : '+it.sv.b.map(c=>esc(SERV_T[c])).join(', '):''}</p>`:''}
  <div id="liftRet"></div><div class="row">${favBtn(id)}${goBtns(id)}</div>`;
  graphOr().then(G=>{const el=$('#liftRet');if(!G||!el||!G.lift[it.i])return;const L=retLvl(G,G.lift[it.i][1]);if(L>ST.lvl)el.innerHTML=`<div class="warn">${L>3?'Au sommet, aucune piste ne ramène à la maison : redescente en remontée.':'Au sommet, le retour vers la maison demande le niveau '+LVN[L]+' (d\'après les tracés OSM).'}</div>`})}
 else{const[c,,tn]=PT[it.t]||PT.vue;
  const info=[it.e?it.e+' m':'',it.op?'Horaires : '+it.op:'',it.cu?'Cuisine : '+it.cu.replace(/;/g,', '):'',it.ph?'Tél. '+it.ph:'',it.t==='banc'&&it.ba==='yes'?'avec dossier':'',it.ts?'Ajouté le '+it.ts:''].filter(Boolean).map(esc).join(' · ');
  h=`<h3><span class="badge" style="background:${c}">${tn}</span>${esc(it.n||tn)}</h3>${info?`<div class="meta">${info}</div>`:''}${it.nt?`<p class="note">${esc(it.nt)}</p>`:''}${it.we&&/^https?:\/\//i.test(it.we)?`<p class="note"><a href="${esc(it.we)}" target="_blank" rel="noopener">Site web</a></p>`:''}${it.sv?`<p class="note">${it.sv.map(c=>esc(SERV_T[c])).join(' · ')}</p><p class="small">D'après le plan officiel 2026-27.</p>`:''}${it.t==='pique'&&!it.own?'<p class="note">Table ou aire de pique-nique référencée dans OpenStreetMap.</p>':''}
  <div class="row">${it.own?`<button class="btn ghost" data-act="del" data-id="${esc(id)}">Supprimer</button>`:favBtn(id)}${goBtns(id)}</div>`}
 $('#sheetBody').innerHTML=h;$('#sheet').classList.add('on');
}
function closeSheet(){$('#sheet').classList.remove('on');$('#sheet').style.transform='';if(selEl)selEl.classList.remove('sel');selEl=null}
// glisser vers le bas pour fermer
{let y0=null;const g=$('#grab'),sh=$('#sheet');
 g.addEventListener('pointerdown',e=>{y0=e.clientY;g.setPointerCapture(e.pointerId);sh.style.transition='none'});
 g.addEventListener('pointermove',e=>{if(y0===null)return;const dy=Math.max(0,e.clientY-y0);sh.style.transform=`translateY(${dy}px)`});
 const end=e=>{if(y0===null)return;const dy=e.clientY-y0;y0=null;sh.style.transition='';sh.style.transform='';if(dy>50||Math.abs(dy)<4)closeSheet()};
 g.addEventListener('pointerup',end);g.addEventListener('pointercancel',end)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const id=b.dataset.id,a=b.dataset.act;if(b.tagName==='A')e.preventDefault();
 if(a==='done'){if(done.has(id)){done.delete(id);delete DONEAT[id]}else{done.add(id);DONEAT[id]=todayStr()}save('tvi3.doneAt',DONEAT)}
 else if(a==='fav'){fav.has(id)?fav.delete(id):fav.add(id)}
 else if(a==='del'){mine=mine.filter(m=>m.id!==id);closeSheet();drawPoi();fillPlaces()}
else if(a==='show'){const it=findItem(id);if(!it){toast('Élément introuvable');return}go('vMap');if(it){const[x,y]=centerOf(it);focusSheet(x,y);openSheet(id)}return}
 else if(a==='it'){showIt(id);return}
 else if(a==='dayadd'){dayToggle(id);if($('#sheet').classList.contains('on'))openSheet(id);return}
 else if(a==='dayrm'){dayToggle(id);return}
 else if(a==='share'){const it=id==='me'?(ME&&{n:'Ma position',x:ME.x,y:ME.y}):findItem(id);if(it)shareXY(it.n||'Point',it.x,it.y);return}
 else if(a==='mesave'){if(ME){mine.push({id:'m'+Date.now(),n:'Point GPS '+fmt(nowMin()),t:'rdv',x:ME.x,y:ME.y,own:1,ts:new Date().toLocaleDateString('fr-FR')});persist();drawPoi();renderMe();fillPlaces();toast('Point ajouté à vos points')}return}
 else if(a==='gpsoff'){gpsStop();closeSheet();toast('GPS arrêté');return}
 else if(a==='trkview'){showTrack(id);return}
 else if(a==='trkgpx'){gpx(id);return}
 else if(a==='trkdel'){try{localStorage.removeItem('tvi3.trk.'+id)}catch(e){}renderTrk();renderCarnet();$('#gTrk').innerHTML='';toast('Trace supprimée');return}
 else if(a==='cshow'){const it=findItem(id);if(!it)return;go('vMap');const[x,y]=centerOf(it);focusSheet(x,y);openSheet(id);return}
 else if(a==='goto'||a==='from'){setPlaceFromItem(a==='goto'?'to':'from',id);(go('vIt'),itMode('A'));routeNow();return}
 persist();drawDone();renderList();renderMe();renderIt();if($('#vMe').classList.contains('on'))renderCarnet();if(a!=='del'&&$('#sheet').classList.contains('on'))openSheet(id)});

/* ================= Itinéraire (graphe + Dijkstra) ================= */
let GR8=null,grP=null;
// Réparation du réseau : dans les tracés OSM, deux bouts de piste peuvent se toucher (moins de 8 m, même altitude à 8 m près)
// sans être reliés ; on ajoute un court passage à pied dans les deux sens pour ne pas couper des secteurs entiers.
function stitch(g){const N=g.z.length,X=g.n,Z=g.z,E=g.e,have=new Set();for(let i=0;i<E.length;i+=5)have.add(E[i]*N+E[i+1]);
 const cell=new Map(),ck=(x,y)=>Math.floor(x)+','+Math.floor(y);for(let u=0;u<N;u++){const kk=ck(X[2*u],X[2*u+1]);if(!cell.has(kk))cell.set(kk,[]);cell.get(kk).push(u)}
 const add=[];for(let u=0;u<N;u++){const cx=Math.floor(X[2*u]),cy=Math.floor(X[2*u+1]);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const L=cell.get((cx+dx)+','+(cy+dy));if(!L)continue;
  for(const v of L){if(v<=u)continue;const d=Math.hypot(X[2*u]-X[2*v],X[2*u+1]-X[2*v+1]);if(d>.8||Math.abs(Z[u]-Z[v])>8)continue;const m=Math.max(1,d*10);
   if(!have.has(u*N+v))add.push(u,v,2,0,m);if(!have.has(v*N+u))add.push(v,u,2,0,m)}}}
 // Jonctions visibles sur le plan officiel 2026-27 mais absentes des tracés OSM (haut d'une piste ↔ piste ou gare voisine)
 const nodesOf=(ty,ref)=>{const S=new Set();for(let i=0;i<E.length;i+=5)if(E[i+2]===ty&&E[i+3]===ref){S.add(E[i]);S.add(E[i+1])}return[...S]};
 const pis=(n,c)=>PI.map((p,i)=>[p,i]).filter(([p])=>p.n&&key(p.n)===n&&p.c===c).map(([,i])=>i);
 const lEnd=(n,e)=>{const i=LI.findIndex(l=>key(l.n)===n);for(let j=0;j<E.length;j+=5)if(E[j+2]===1&&E[j+3]===i)return[e==='top'?E[j+1]:E[j]];return[]};
 const endOf=(ids,e)=>{let b=-1;ids.forEach(i=>nodesOf(0,i).forEach(u=>{if(b<0||(e==='top'?Z[u]>Z[b]:Z[u]<Z[b]))b=u}));return b};
 const link=(u,cands)=>{let b=-1,bd=1e9;cands.forEach(v=>{const d=Math.hypot(X[2*u]-X[2*v],X[2*u+1]-X[2*v+1]);if(d<bd&&v!==u){bd=d;b=v}});if(b<0||bd>60)return 0;const m=Math.max(1,bd*10);add.push(u,b,2,0,m,b,u,2,0,m);return 1};
 let joins=0;for(const[a,c,e,to]of PLAN_JOIN){const u=endOf(pis(a,c),e);if(u<0)continue;const cands=to[0]==='l'?lEnd(to[1],to[2]):pis(to[1],to[2]).flatMap(i=>nodesOf(0,i));joins+=link(u,cands)}
 // Remontées conseillées aux débutants pour rentrer : la redescente en cabine doit exister dans le réseau
 LI.forEach((l,i)=>{if(!l.beg)return;let up=null,down=false;for(let j=0;j<E.length;j+=5){if(E[j+3]!==i)continue;if(E[j+2]===1)up=[E[j],E[j+1],E[j+4]];if(E[j+2]===3)down=true}if(up&&!down)add.push(up[1],up[0],3,i,up[2])});
 g.e=E.concat(add);g.stitched=add.length/5;g.joins=joins;return g}
function graph(){if(GR8)return Promise.resolve(GR8);if(!grP)grP=fetch('graph.json').then(r=>{if(!r.ok)throw new Error('graph');return r.json()}).then(stitch).then(g=>{
  const N=g.z.length,E=g.e,M=E.length/5;const cnt=new Int32Array(N+1);for(let i=0;i<M;i++)cnt[E[i*5]+1]++;for(let i=0;i<N;i++)cnt[i+1]+=cnt[i];
  const to=new Int32Array(M),ty=new Int8Array(M),rf=new Int32Array(M),ln=new Float32Array(M),fill=cnt.slice(0,N);
  for(let i=0;i<M;i++){const j=fill[E[i*5]]++;to[j]=E[i*5+1];ty[j]=E[i*5+2];rf[j]=E[i*5+3];ln[j]=E[i*5+4]}
  const fr=new Int32Array(M);for(let u=0;u<N;u++)for(let j=cnt[u];j<cnt[u+1];j++)fr[j]=u;
  const lift=[];for(let j=0;j<M;j++)if(ty[j]===1)lift[rf[j]]=[fr[j],to[j]];
  GR8={N,X:g.n,Z:g.z,off:cnt,to,ty,rf,ln,fr,lift,stitched:g.stitched,joins:g.joins};return GR8}).catch(e=>{grP=null;throw e});return grP}
const graphOr=()=>graph().catch(()=>null);
// Points d'où un retour à la maison existe à ce niveau (remontées et navettes comprises, sans tenir compte des horaires)
function retSet(G,lvl){G.ret=G.ret||{};const kk=lvl+'|'+ST.home;if(G.ret[kk])return G.ret[kk];
 if(!G.rin){const cnt=new Int32Array(G.N+1);for(let j=0;j<G.to.length;j++)cnt[G.to[j]+1]++;for(let i=0;i<G.N;i++)cnt[i+1]+=cnt[i];const ix=new Int32Array(G.to.length),f=cnt.slice(0,G.N);for(let j=0;j<G.to.length;j++)ix[f[G.to[j]]++]=j;G.rin={cnt,ix}}
 const ok=new Uint8Array(G.N),q=placeNodes(G,'home:');q.forEach(n=>ok[n]=1);
 while(q.length){const v=q.pop();for(let a=G.rin.cnt[v];a<G.rin.cnt[v+1];a++){const j=G.rin.ix[a],t=G.ty[j];if((t===0||t===5)&&rkP(PI[G.rf[j]])>lvl)continue;if((t===1||t===3)&&LI[G.rf[j]].hide)continue;const u=G.fr[j];if(!ok[u]){ok[u]=1;q.push(u)}}}
 return G.ret[kk]=ok}
// Niveau minimal pour rentrer depuis un point (4 = impossible même en noir)
const retLvl=(G,n)=>{for(const l of[1,2,3])if(retSet(G,l)[n])return l;return 4};
const LVN=['','bleu','rouge','noir'];
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
const findMy=(cls='btn ghost')=>IOS?`<a class="${cls}" href="findmy://" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none">Où est l'autre ? (Localiser)</a>`:'';
function pisteBot(G,pi){G.bot=G.bot||{};if(G.bot[pi]===undefined){const s=mainSeg(PI[pi]);G.bot[pi]=nearOn(G,pi,s[s.length-2],s[s.length-1])}return G.bot[pi]}const NOGR='<div class="warn">Le calcul de trajet n\'a pas pu se charger. Reconnectez-vous une fois au réseau puis réessayez.</div>';
const near=(G,x,y)=>{let b=0,bd=1e18;for(let i=0;i<G.N;i++){const d=(G.X[2*i]-x)**2+(G.X[2*i+1]-y)**2;if(d<bd){bd=d;b=i}}return b};
// Plusieurs nœuds proches (≈300 m) : la position GPS ou un point libre peut tomber sur une piste d'un autre niveau ou un bout isolé du réseau
const nearK=(G,x,y)=>{const c=[];for(let i=0;i<G.N;i++)c.push([(G.X[2*i]-x)**2+(G.X[2*i+1]-y)**2,i]);c.sort((a,b)=>a[0]-b[0]);const lim=Math.max(c[0][0]*4,900);return c.filter(v=>v[0]<=lim).slice(0,10).map(v=>v[1])};
const SPD={v:15,b:20,r:20,n:14,f:10};
const TRAIN=[[495,525,660,870,995,1055,1110],[485,515,650,860,985,1045,1100]];
function nearOn(G,pi,x,y){if(!G.pn){G.pn=new Map();for(let j=0;j<G.ty.length;j++)if(G.ty[j]===0){const r=G.rf[j];if(!G.pn.has(r))G.pn.set(r,new Set());G.pn.get(r).add(G.fr[j]).add(G.to[j])}}
 const S=G.pn.get(pi);if(!S)return near(G,x,y);let b=-1,bd=1e18;for(const n of S){const d=(G.X[2*n]-x)**2+(G.X[2*n+1]-y)**2;if(d<bd){bd=d;b=n}}return b}
function dijkstra(G,src,dst,dep,maxr,full,noTrain){
 const N=G.N,dist=new Float64Array(N).fill(Infinity),pe=new Int32Array(N).fill(-1),T=new Set(dst);
 const h=[];const push=(d,u)=>{h.push([d,u]);let i=h.length-1;while(i){const p=(i-1)>>1;if(h[p][0]<=h[i][0])break;[h[p],h[i]]=[h[i],h[p]];i=p}};
 const pop=()=>{const t=h[0],l=h.pop();if(h.length){h[0]=l;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<h.length&&h[a][0]<h[m][0])m=a;if(b<h.length&&h[b][0]<h[m][0])m=b;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m}}return t};
 src.forEach(s=>{dist[s]=0;push(0,s)});const pace=ST.pace,wait=ST.wait*60,cls=toMin(ST.close),lk=toMin(ST.link);let hit=-1;
 while(h.length){const[d,u]=pop();if(d>dist[u])continue;if(T.has(u)){hit=u;break}const clock=dep+d/60;
  for(let j=G.off[u];j<G.off[u+1];j++){const t=G.ty[j],r=G.rf[j],L=G.ln[j];let c;
   if(t===0||t===5){const p=PI[r];if(rkP(p)>maxr)continue;c=t===0?L/(SPD[p.c]*pace/3.6):L/(8*pace/3.6)}
   else if(t===1||t===3){const l=LI[r];if(l.hide)continue;const cl=LINK.has(key(l.n))?lk:cls;let w=l.t==='Tapis'?0:l.t==='Téléski'?Math.min(wait,120):wait;if(clock<525)w+=(525-clock)*60;if(clock+w/60>cl)continue;c=L/l.v+w}
   else if(t===4){if(clock>19*60)continue;c=r*60+300}
   else if(t===6){if(noTrain)continue;const nx=TRAIN[r].find(x=>x>=clock+1);if(nx===undefined)continue;c=(nx-clock)*60+600}
   else c=L/1.2;
   const nd=d+c,v=G.to[j];if(nd<dist[v]){dist[v]=nd;pe[v]=j;push(nd,v)}}}
 if(full)return dist;
 if(hit<0)return null;
 const path=[];let u=hit;while(pe[u]>=0){path.push(pe[u]);u=G.fr[pe[u]]}path.reverse();
 return{t:dist[hit],path,dep,dist}}
const STOPS=[['Daille','La Daille'],['Funival','La Daille'],['Olympique',"Val d'Isère"],['Solaise',"Val d'Isère"],['Fornet','Le Fornet'],['Tufs','Val Claret'],['Tovière','Tignes Le Lac'],['TSD6 Chaudannes','Le Lavachet'],['TCD10 des Boisses','Tignes 1800'],['TCD8 des Brévières','Les Brévières']];
function stopName(G,n){for(const[l,v]of STOPS){const i=liftByName(l);if(i>=0&&G.lift[i]&&G.lift[i][0]===n)return v}return ''}
function summarize(G,R){const st=[];let ski=0,desc=0,lifts=0;const pace=ST.pace;
 for(const j of R.path){const t=G.ty[j],r=G.rf[j],L=G.ln[j],a=G.fr[j],b=G.to[j];
  let kind,ref,lab,sec;
  if(t===0||t===5){const p=PI[r];kind='p';ref=p.c+'|'+(p.n||'');lab=p.n||('Piste '+CN[p.c].toLowerCase());sec=t===0?L/(SPD[p.c]*pace/3.6):L/(8*pace/3.6);ski+=L;desc+=Math.max(0,G.Z[a]-G.Z[b]);st.c=p.c}
  else if(t===1||t===3){const l=LI[r];kind='l';ref=l.id+t;lab=(t===3?'Descente en ':'')+l.t.toLowerCase()+' '+l.n+(t===3?' (si autorisée ce jour-là)':'');sec=L/l.v;lifts++}
  else if(t===4){kind='bus';ref='bus';const A=stopName(G,a),B=stopName(G,b);lab=`Navette gratuite${A&&B?' '+A+' → '+B:''}`;sec=r*60}
  else if(t===6){kind='bus';ref='tr'+j;const dp=R.dep+R.dist[b]/60-10;lab=`Train violet ${r===0?'Tignes 1800 → Val d\'Isère':'Val d\'Isère → Tignes 1800'}, départ ${fmt(dp)}`;sec=600}
  else{if(st.length){st[st.length-1].L+=L;st[st.length-1].pts.push(G.X[2*b],G.X[2*b+1])}continue}
  if(R.dist)sec=Math.max(sec,R.dist[b]-R.dist[a]);
  const last=st[st.length-1];
  if(last&&last.kind===kind&&last.ref===ref){last.sec+=sec;last.L+=L;last.pts.push(G.X[2*b],G.X[2*b+1]);if(kind==='bus'&&ref==='bus'){const B=stopName(G,b);if(B)last.lab=last.lab.replace(/→ .*$/,'→ '+B)}}
  else st.push({kind,ref,lab,sec,L,c:kind==='p'?PI[r].c:null,id:kind==='p'?PI[r].id:kind==='l'?LI[r].id:null,up:t===1,t,pts:[G.X[2*a],G.X[2*a+1],G.X[2*b],G.X[2*b+1]]})}
 // fusionner les petits tronçons de piste sans nom dans le précédent de même couleur
 const out=[];for(const s of st){const l=out[out.length-1];if(l&&s.kind==='p'&&l.kind==='p'&&(!s.ref.split('|')[1]||s.L<80)&&l.c===s.c){l.sec+=s.sec;l.L+=s.L;l.pts.push(...s.pts)}else out.push(s)}
 return{steps:out,ski,desc,lifts}}

/* lieux */
let PLACES=[];
function liftByName(n){return LI.findIndex(l=>l.n===n)}
function placeNodes(G,v){if(!v)return[];const[t,a]=[v.slice(0,v.indexOf(':')),v.slice(v.indexOf(':')+1)];
 if(t==='home')return placeNodes(G,'v:'+ST.home);
 if(t==='gps')return ME?nearK(G,ME.x,ME.y):[];
 if(t==='v'){const vv=VILLAGES.find(x=>x[0]===a);return vv?vv[2].map(liftByName).filter(i=>i>=0&&G.lift[i]).map(i=>G.lift[i][0]):[]}
 if(t==='lt'||t==='lb'){const L=G.lift[+a];return L?[L[t==='lt'?1:0]]:[]}
 if(t==='xy'){const[x,y]=a.split(',').map(Number);return nearK(G,x,y)}
 if(t==='pt'||t==='pb'){const p=byId[a];if(!p||p.k!=='p')return[];const s=mainSeg(p);return[t==='pt'?near(G,s[0],s[1]):near(G,s[s.length-2],s[s.length-1])]}
 if(t==='o'||t==='m'){const o=findItem(a);return o?[near(G,o.x,o.y)]:[]}
 return[]}
let extraOpt={from:null,to:null};
function fillPlaces(){const og=(l,a)=>`<optgroup label="${esc(l)}">${a.map(([v,n])=>`<option value="${esc(v)}">${esc(n)}</option>`).join('')}</optgroup>`;
 const home=VILLAGES.find(v=>v[0]===ST.home)||VILLAGES[0];
 const vil=VILLAGES.filter(v=>v[0]!=='valdaille').map(v=>['v:'+v[0],v[1]]);
 const rest=PO.filter(o=>o.t==='resto'&&!o.vil&&o.n).sort((a,b)=>a.n.localeCompare(b.n,'fr')).map(o=>['o:'+o.id,o.n]);
 const tops=LI.map((l,i)=>[l,i]).filter(([l])=>l.t!=='Tapis'&&!l.hide&&l.t!=='Fil neige'&&!/^(Téléski|Télésiège|Télécabine)$/.test(l.n)).sort((a,b)=>a[0].n.localeCompare(b[0].n,'fr'));
 const my=mine.map(m=>['m:'+m.id,m.n]);
 const gpsO=GEO?og('Position',[['gps:','Ma position (GPS)']]):'';
 for(const w of['from','to','day']){const sel=$(w==='from'?'#rFrom':w==='to'?'#rTo':'#dFrom');const cur=sel.value;const ex=w==='day'?null:extraOpt[w];
  sel.innerHTML=(ex?og('Point choisi',[ex]):'')+gpsO+og('Maison',[['home:','Maison · '+home[1]]])+og('Villages',vil)+og('Restaurants d\'altitude',rest)+og('Haut des remontées',tops.map(([l,i])=>['lt:'+i,l.n+' (haut, '+l.top+' m)']))+og('Bas des remontées',tops.map(([l,i])=>['lb:'+i,l.n+' (bas, '+l.bot+' m)']))+(my.length?og('Mes points',my):'');
  if(cur&&[...sel.options].some(o=>o.value===cur))sel.value=cur}
}
function setPlaceFromItem(w,id){const it=findItem(id);if(!it)return;let v,n;
 if(it.k==='p'){v=(w==='to'?'pt:':'pt:')+id;n='Départ de '+(it.n||'la piste')}
 else if(it.k==='l'){v=(w==='to'?'lb:':'lt:')+it.i;n=it.n+(w==='to'?' (bas)':' (haut)')}
 else{v=(it.own?'m:':'o:')+id;n=it.n||'Point'}
 extraOpt[w]=[v,n];fillPlaces();$(w==='from'?'#rFrom':'#rTo').value=v}
function pickAt(w,x,y){pickMode=null;$('#pickhint').classList.remove('on');extraOpt[w]=['xy:'+x+','+y,'Point touché sur la carte'];fillPlaces();$(w==='from'?'#rFrom':'#rTo').value='xy:'+x+','+y;(go('vIt'),itMode('A'));routeNow()}
document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{pickMode=b.dataset.pick;go('vMap');$('#pickhint').textContent=pickMode==='from'?'Touchez la carte pour choisir le départ':'Touchez la carte pour choisir l\'arrivée';$('#pickhint').classList.add('on')});
function initRoute(){fillPlaces();$('#rFrom').value='home:';$('#rTo').value='v:lac';$('#rDep').value=fmt(depDefault());setLvl(ST.lvl);
 $('#rLvl').onclick=e=>{const b=e.target.closest('[data-l]');if(b){setLvl(+b.dataset.l);ST.lvl=+b.dataset.l;save('tvi3.set',ST)}};
 $('#rSwap').onclick=()=>{const a=$('#rFrom').value,b=$('#rTo').value;[extraOpt.from,extraOpt.to]=[extraOpt.to,extraOpt.from];fillPlaces();$('#rFrom').value=b;$('#rTo').value=a};
 $('#rNow').onclick=()=>{$('#rDep').value=fmt(depDefault())};$('#rGo').onclick=routeNow;$('#rFrom').onchange=()=>homeDeadline()}
function setLvl(l){document.querySelectorAll('#rLvl button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.l===l))}
let lastRoute=null;
async function routeNow(){const out=$('#rOut');out.innerHTML='<p class="small">Calcul…</p>';const G=await graphOr();if(!G){out.innerHTML=NOGR;return}
 const fv=$('#rFrom').value,tv=$('#rTo').value;if(!ME&&(fv==='gps:'||tv==='gps:')){out.innerHTML='<div class="warn">Position GPS pas encore trouvée : touchez le bouton de localisation sur la carte, puis réessayez.</div>';if(GEO)gpsStart();return}
 const src=placeNodes(G,fv),dst=placeNodes(G,tv);if(!src.length||!dst.length){out.innerHTML='<div class="warn">Choisissez un départ et une arrivée.</div>';return}
 if(src.some(s=>dst.includes(s))){out.innerHTML='<div class="warn">Vous y êtes déjà.</div>';return}
 const dep=toMin($('#rDep').value)??depDefault(),lvl=ST.lvl;const R=dijkstra(G,src,dst,dep,lvl);
 if(!R){const r2=dijkstra(G,src,dst,525,lvl);out.innerHTML=`<div class="warn">${r2?'Aucun trajet possible en partant à '+fmt(dep)+' : les remontées nécessaires seront fermées. Essayez plus tôt.':'Pas de trajet trouvé à ce niveau. Essayez un niveau supérieur ou un autre point.'}</div>`;clearRoute();homeDeadline();return}
 const S=summarize(G,R);lastRoute={G,R,S,dst,maxr:lvl};const rl=$('#rTo').value==='home:'?1:Math.min(...dst.map(n=>retLvl(G,n)));const rwarn=rl>lvl?`<div class="warn">${rl>3?'Depuis l\'arrivée, aucune piste ne ramène à la maison : prévoyez de redescendre en remontée.':'Attention : depuis l\'arrivée, le retour vers la maison demande le niveau '+LVN[rl]+'.'}</div>`:'';
 const ico=s=>s.kind==='l'?`<span class="ic2" style="background:var(--head)">${s.up?'↑':'↓'}</span>`:s.kind==='bus'?'<span class="ic2" style="background:#6d8b74">Bus</span>':`<span class="ic2" style="background:${CC[s.c]}">${CN[s.c][0]}</span>`;
 out.innerHTML=`<div class="res"><div class="big">${dur(R.t)} · arrivée ${fmt(dep+R.t/60)}</div>${S.ski||S.lifts?`<div class="kv"><div><b>${km(S.ski)}</b>de pistes</div><div><b>${Math.round(S.desc)} m</b>descendus</div><div><b>${S.lifts}</b>remontée${S.lifts>1?'s':''}</div></div>`:'<div class="small" style="color:#fff;opacity:.9;margin-top:6px">Sans piste ni remontée : trajet en navette et à pied.</div>'}</div>
${rwarn} <ol class="steps">${S.steps.map(s=>`<li>${ico(s)}<span>${s.id?`<a href="#" data-act="show" data-id="${esc(s.id)}" style="color:inherit">${esc(s.lab)}</a>`:esc(s.lab)}</span><span class="t">${Math.max(1,Math.round(s.sec/60))} min</span></li>`).join('')}</ol>
 <p class="small">Rythme ${ST.pace<1?'calme':ST.pace>1?'rapide':'moyen'}, ${ST.wait} min d'attente par remontée. Suggestion calculée sur les tracés OSM : vérifiez les panneaux et les ouvertures.</p>
 <div class="row"><button class="btn" id="rShow" style="flex:1">Voir sur la carte</button>${GEO?'<button class="btn acc" id="rGuide" style="flex:1">Guider</button>':''}</div>`;
 $('#rShow').onclick=()=>showRoute();if(GEO)$('#rGuide').onclick=()=>{showRoute();startGuide(S.steps,{dst,maxr:lvl,eta:dep+R.t/60})};homeDeadline()}
function routeCoords(L){const{G,R}=L;const segs=[];let cur=[];for(const j of R.path){if(G.ty[j]===4){if(cur.length)segs.push(cur);cur=[];continue}const a=G.fr[j],b=G.to[j];if(!cur.length)cur.push(G.X[2*a],G.X[2*a+1]);cur.push(G.X[2*b],G.X[2*b+1])}if(cur.length)segs.push(cur);return segs}
let ROUTE=null;
function drawRoute(segs,marks){ROUTE={segs,marks:marks||[]};const d=pathOf(segs);$('#gRoute').innerHTML=`<path class="rt0" d="${d}"/><path class="rt1" d="${d}"/><g id="gArr"></g><g id="gStep"></g>`+(marks||[]).map(m=>`<g transform="translate(${m.x} ${m.y})"><g class="ic"><circle r="10" fill="${m.c||'#fff'}" stroke="#ff8a00" stroke-width="3"/><text class="num" text-anchor="middle" y="4" style="fill:${m.tc||'#111'}">${esc(m.t)}</text></g></g>`).join('');scaleIcons();drawArrows()}
function drawArrows(){const g=$('#gArr');if(!g||!ROUTE||!svg.clientWidth)return;const sp=Math.max(1,70*unit()/k);let h='',na=0;
 for(const s of ROUTE.segs){let acc=sp*.5;for(let i=2;i<s.length;i+=2){const x0=s[i-2],y0=s[i-1],x1=s[i],y1=s[i+1];const L=Math.hypot(x1-x0,y1-y0);if(!L)continue;let t=acc;while(t<L){const x=x0+(x1-x0)*t/L,y=y0+(y1-y0)*t/L;if(++na>1500)break;h+=`<g class="arr" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.atan2(y1-y0,x1-x0)*180/Math.PI).toFixed(0)})"><g class="ic"><path d="M-3.5-4.5L1.5 0L-3.5 4.5"/></g></g>`;t+=sp}acc=t-L}}
 g.innerHTML=h;scaleIcons()}
let ROUTEV=null;
const stepKm=s=>{const p=s.pts||[];let L=0;for(let i=2;i<p.length;i+=2)L+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]);return L*10};
const stepIco=s=>s.kind==='l'?['var(--head)',s.up?'↑':'↓']:s.kind==='bus'?['#6d8b74','Bus']:s.kind==='R'?['#8a3ffc','R']:s.kind==='H'?['var(--head)','⌂']:[CC[s.c]||'#888',''];
function routeView(o){ROUTEV=o;const marks=[...(o.marks||[])];
 if(o.num){o.steps.forEach((s,i)=>{if(!s.pts||s.pts.length<2)return;const[c]=stepIco(s);marks.push({x:s.pts[0],y:s.pts[1],t:String(i+1),c:c.startsWith('var')?'#0e4a5c':c,tc:'#fff'})})}
 drawRoute(o.segs,marks);svg.classList.remove('hl');sunOff&&sunOff();
 $('#bannerTxt').textContent=o.title;$('#bannerSub').textContent=o.sub||'';$('#banner').classList.add('on');$('#bannerSt').hidden=!o.steps.length;
 $('#rSteps').innerHTML='<ol>'+o.steps.map((s,i)=>{const[c,t]=stepIco(s);const kmv=s.kind==='p'||s.kind==='l'?stepKm(s):0;const sec=s.sec||0;
  return `<li data-st="${i}"><span class="n" style="background:${c}">${o.num?i+1:t||''}</span><span>${esc(s.lab)}${s.kind==='p'&&s.c?`<small>${CN[s.c]}${kmv?' · '+km(kmv):''}</small>`:s.kind==='l'&&kmv?`<small>${km(kmv)}</small>`:s.sub?`<small>${esc(s.sub)}</small>`:''}</span><span class="t">${s.h?s.h:sec?Math.max(1,Math.round(sec/60))+' min':''}</span></li>`}).join('')+'</ol>';
 $('#rSteps').classList.remove('on');$('#bannerSt').textContent='Étapes';go('vMap');
 let a=1e9,b=1e9,c=-1e9,e=-1e9;o.segs.forEach(s=>{for(let i=0;i<s.length;i+=2){a=Math.min(a,s[i]);c=Math.max(c,s[i]);b=Math.min(b,s[i+1]);e=Math.max(e,s[i+1])}});fitBox(a,b,c,e);if(T3)T3.paint()}
$('#bannerSt').onclick=()=>{const on=$('#rSteps').classList.toggle('on');$('#bannerSt').textContent=on?'Masquer':'Étapes'};
$('#rSteps').addEventListener('click',e=>{const li=e.target.closest('[data-st]');if(!li||!ROUTEV)return;const s=ROUTEV.steps[+li.dataset.st];if(!s.pts||s.pts.length<2)return;
 $('#gStep').innerHTML=`<path class="rtS" d="${pathOf([s.pts])}"/>`;let a=1e9,b=1e9,c=-1e9,d=-1e9;for(let i=0;i<s.pts.length;i+=2){a=Math.min(a,s.pts[i]);c=Math.max(c,s.pts[i]);b=Math.min(b,s.pts[i+1]);d=Math.max(d,s.pts[i+1])}const m=Math.max(c-a,d-b)*.25+15;fitBox(a-m,b-m,c+m,d+m);$('#rSteps').classList.remove('on');$('#bannerSt').textContent='Étapes'});
function showRoute(){if(!lastRoute)return;const{R,S}=lastRoute;const liftL=S.steps.filter(s=>s.kind==='l').reduce((a,s)=>a+stepKm(s),0);
 routeView({title:`${$('#rFrom').selectedOptions[0]?.text||''} → ${$('#rTo').selectedOptions[0]?.text||''}`,sub:`${dur(R.t)} · arrivée ${fmt(R.dep+R.t/60)} · ${km(S.ski)} de pistes${liftL?' + '+km(liftL)+' en remontée':''} · ${Math.round(S.desc)} m D-`,segs:routeCoords(lastRoute),steps:S.steps,num:true})}
function clearRoute(){$('#gRoute').innerHTML='';ROUTE=null;ROUTEV=null;$('#rSteps').classList.remove('on');if(T3)T3.paint()}
async function homeDeadline(){const out=$('#tdDeadR'),sel=$('#tdFrom');if(!out||!sel||ME)return;const G=await graphOr();if(!G||!$('#tdDeadR'))return;const src=placeNodes(G,sel.value),dst=placeNodes(G,'home:');
 if(!src.length){out.innerHTML='';return}if(src.some(s=>dst.includes(s))){out.innerHTML='<p class="small">Le départ choisi est déjà à la maison.</p>';return}
 const lvl=ST.lvl;const D=latestDep(G,src,dst,lvl);if(!D){out.innerHTML='<div class="warn">Pas de trajet vers la maison à ce niveau depuis ce point.</div>';return}
 const now=nowMin(),left=D.ski!==null?D.ski-now:-1;
 out.innerHTML=D.free?`<div class="res"><div class="big">Retour à skis, sans remontée</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">Environ ${dur(D.skiT)} : aucune remontée à prendre, donc pas d'heure limite (rentrez avant la fermeture des pistes).</div></div>`:(D.ski!==null?`<div class="res" style="background:${left<30&&left>-600?'var(--r)':'var(--head)'}"><div class="big">Partir avant ${fmt(D.ski)}</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">À skis et en remontées, trajet ${dur(D.skiT)} au niveau ${['','bleu','rouge','noir'][lvl]}, marge de 5 min comprise${left>0&&left<600?' · il reste '+dur(left*60):''}.</div></div>`:'')+(D.bus!==null&&(D.ski===null||D.bus>D.ski+10)?`<div class="warn">Plan B si vous ratez la liaison : train violet gratuit, partir au plus tard à ${fmt(D.bus)} pour l'attraper.</div>`:'')}
function latestDep(G,src,dst,lvl){const H0=toMin(ST.close)+(150);const f=(nt)=>{let lo=525,hi=H0;if(!dijkstra(G,src,dst,lo,lvl,false,nt))return null;if(dijkstra(G,src,dst,hi,lvl,false,nt))return hi;while(hi-lo>2){const m=(lo+hi)>>1;dijkstra(G,src,dst,m,lvl,false,nt)?lo=m:hi=m}return lo};
 const a=f(true),b=f(false);if(a===null&&b===null)return null;const R=dijkstra(G,src,dst,a!==null?Math.min(a,nowMin()):525,lvl,false,true);const free=a===H0;return{ski:a!==null&&!free?a-5:null,free,skiT:R?R.t:0,bus:b!==null&&b!==H0&&!free?b-5:null}}

/* ================= Idées de journées ================= */
const itP=t=>t.p.map(([n,c])=>PI.filter(p=>p.n&&key(p.n)===key(n)&&p.c===c).sort((a,b)=>b.pL-a.pL)[0]).filter(Boolean);
function renderIt(){$('#itList').innerHTML=IT.map(t=>{const L=itP(t);return `<div class="card"><h3><span class="lvl ${t.lvl}">${t.lvl==='r'?'Rouge':'Noir'}</span>${esc(t.n)}</h3><p>${esc(t.d)}</p><ul class="itp">${L.map(p=>`<li><span class="dot" style="background:${CC[p.c]}"></span><a href="#" data-act="show" data-id="${esc(p.id)}" style="color:inherit"><b>${esc(p.n)}</b></a> <small>${CN[p.c]} · ${p.dz} m D-</small> ${done.has(p.id)?'✓':''}</li>`).join('')}</ul><button class="btn acc" data-act="it" data-id="${t.id}" style="width:100%">Calculer cette journée</button></div>`}).join('')}
function showIt(id){const t=IT.find(x=>x.id===id);if(!t)return;if(WIDE.matches)PANEL='vIt';DAY.list=itP(t).map(p=>p.id);save('tvi3.day',DAY);itMode('J');optimizeDay().then(()=>{const b=$('#dShow');if(b)b.click()});$('#itIdeas').open=false;toast('Journée chargée dans « Ma journée »')}
function itMode(m){document.querySelectorAll('#itMode button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===m));if(m==='I')m='J';document.querySelectorAll('#itMode button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===m));['A','J'].forEach(x=>$('#it'+x).hidden=x!==m);if(m==='J'&&PI.length)renderDay();if(m==='J'&&PI.length)renderIt()}
$('#itMode').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(b)itMode(b.dataset.m)});
$('#bannerX').onclick=()=>{svg.classList.remove('hl');$('#banner').classList.remove('on');$('#rSteps').classList.remove('on');$('#gRoute').innerHTML='';ROUTE=null;ROUTEV=null;declutter();if(T3)T3.paint()};

/* ================= Chercher ================= */
function renderList(){const q=key($('#q').value||'');const m=s=>key(s||'').includes(q);const so=$('#sort').value;
 const prow=p=>`<div class="item"><div class="nm" data-act="show" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${CN[p.c]} · ${km(p.L)} · ${p.dz} m D- · max ${p.max} %${p.g&&GR[p.g]?' · '+GR[p.g]:''}</small></div><button class="tg f" aria-label="Favori" aria-pressed="${fav.has(p.id)}" data-act="fav" data-id="${esc(p.id)}">${fav.has(p.id)?'★':'☆'}</button><button class="tg d" aria-label="Faite" aria-pressed="${done.has(p.id)}" data-act="done" data-id="${esc(p.id)}">✓</button></div>`;
 const orow=(x,sub)=>`<div class="item"><div class="nm" data-act="show" data-id="${esc(x.id)}"><b>${esc(x.n)}</b><small>${esc(sub)}</small></div><button class="tg f" aria-label="Favori" aria-pressed="${fav.has(x.id)}" data-act="fav" data-id="${esc(x.id)}">${fav.has(x.id)?'★':'☆'}</button></div>`;
 const srt=so==='n'?(a,b)=>a.n.localeCompare(b.n,'fr'):(a,b)=>b[so]-a[so];let h='';
 if(so==='n'){for(const c of ['n','r','f','b','v']){const ps=PI.filter(p=>p.n&&p.c===c&&m(p.n)).sort(srt);if(ps.length)h+=`<div class="grp"><h3><span class="dot" style="background:${CC[c]}"></span>${CN[c]}${c==='f'?'':'s'} (${ps.length})</h3>${ps.map(prow).join('')}</div>`}}
 else{const ps=PI.filter(p=>p.n&&m(p.n)).sort(srt).slice(0,80);h+=`<div class="grp"><h3>Pistes par ${$('#sort').selectedOptions[0].text.toLowerCase()}</h3>${ps.map(prow).join('')}</div>`}
 const ls=LI.filter(l=>l.t!=='Tapis'&&!l.hide&&m(l.n)).sort((a,b)=>a.n.localeCompare(b.n,'fr'));if(ls.length&&(q||so==='n'))h+=`<div class="grp"><h3>Remontées (${ls.length})</h3>${ls.map(l=>orow(l,l.t+' · +'+(l.top-l.bot)+' m · '+km(l.L))).join('')}</div>`;
 const rs=PO.filter(o=>o.t==='resto'&&o.n&&m(o.n)).sort((a,b)=>a.n.localeCompare(b.n,'fr'));if(rs.length&&q)h+=`<div class="grp"><h3>Restaurants (${rs.length})</h3>${rs.map(o=>orow(o,o.vil?'Restaurant du village':'Restaurant d\'altitude')).join('')}</div>`;
 $('#list').innerHTML=h||'<p class="lead">Aucun résultat.</p>'}
$('#q').addEventListener('input',()=>{const e=!$('#q').value.trim();$('.nearbox').hidden=!e;renderList()});$('#sort').addEventListener('change',renderList);

/* ================= Mon séjour ================= */
let lieuxF='all';$('#lieuxF').onclick=e=>{const b=e.target.closest('button[data-lf]');if(!b)return;lieuxF=b.dataset.lf;applyLieux()};
function applyLieux(){document.querySelectorAll('#lieuxF button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lf===lieuxF));$('#favBox').hidden=lieuxF==='pts';$('#ptsBox').hidden=lieuxF==='fav'}
function renderMe(){applyLieux();const dp=PI.filter(p=>done.has(p.id));const L=dp.reduce((s,p)=>s+p.L,0),Z=dp.reduce((s,p)=>s+p.dz,0);
 $('#stats').innerHTML=`<div class="stat"><b>${dp.filter(p=>p.n).length}</b><span>pistes faites</span></div><div class="stat" style="background:var(--r)"><b>${km(L)}</b><span>de pistes</span></div><div class="stat" style="background:#111"><b>${(Z/1000).toFixed(1).replace('.',',')} km</b><span>de dénivelé</span></div>`;
 $('#bars').innerHTML=['n','r','b','f'].map(c=>{const all=PI.filter(p=>p.c===c&&p.n),t=all.length,d=all.filter(p=>done.has(p.id)).length;return `<div class="bar"><span class="lab">${c==='f'?'Naturide':CN[c]+'s'}</span><span class="t"><i style="width:${t?d/t*100:0}%;background:${CC[c]}"></i></span><span class="num">${d}/${t}</span></div>`}).join('');
 const fv=[...fav].map(findItem).filter(Boolean);
 $('#favs').innerHTML=fv.length?fv.map(x=>`<div class="item"><div class="nm" data-act="show" data-id="${esc(x.id)}"><b>${esc(x.n||'Sans nom')}</b><small>${x.k==='p'?CN[x.c]:x.k==='l'?esc(x.t):(PT[x.t]||PT.vue)[2]}</small></div><button class="tg f" aria-pressed="true" aria-label="Retirer" data-act="fav" data-id="${esc(x.id)}">★</button></div>`).join(''):'<p class="lead">Touchez ☆ sur une piste, une remontée ou un resto.</p>';
 $('#mypts').innerHTML=mine.length?mine.map(x=>`<div class="item"><div class="nm" data-act="show" data-id="${esc(x.id)}"><b>${esc(x.n)}</b><small>${(PT[x.t]||PT.vue)[2]} · ${esc(x.ts||'')}</small></div><button class="tg" aria-label="Supprimer" data-act="del" data-id="${esc(x.id)}">✕</button></div>`).join(''):'<p class="lead">Sur la carte, touchez « + Mon point » puis l\'endroit voulu : coin pique-nique, belle vue, lieu de rendez-vous…</p>';
 $('#sHome').innerHTML=VILLAGES.map(v=>`<option value="${v[0]}">${esc(v[1])}</option>`).join('');$('#sHome').value=ST.home;
 document.querySelectorAll('#sPace button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.p===ST.pace));$('#sWait').value=String(ST.wait);$('#sLink').value=ST.link;$('#sClose').value=ST.close}
const setSave=()=>{save('tvi3.set',ST);fillPlaces();homeDeadline()};
$('#sHome').onchange=e=>{ST.home=e.target.value;setSave()};$('#sWait').onchange=e=>{ST.wait=pick(+e.target.value,[1,3,6,10],6);setSave()};
$('#sLink').onchange=e=>{if(isHM(e.target.value)){ST.link=e.target.value;setSave()}else e.target.value=ST.link};$('#sClose').onchange=e=>{if(isHM(e.target.value)){ST.close=e.target.value;setSave()}else e.target.value=ST.close};
$('#sPace').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;ST.pace=+b.dataset.p;setSave();renderMe()};
$('#reset').onclick=()=>$('#dlgReset').classList.add('on');$('#rCancel').onclick=()=>$('#dlgReset').classList.remove('on');
$('#fReset').addEventListener('submit',e=>{e.preventDefault();done.clear();fav.clear();mine=[];persist();drawPoi();drawDone();renderList();renderMe();renderIt();fillPlaces();$('#dlgReset').classList.remove('on')});

/* ================= Vue 3D ================= */
const loadScript=u=>new Promise((ok,ko)=>{const e=document.createElement('script');e.src=u;e.onload=ok;e.onerror=()=>ko(new Error(u));document.head.appendChild(e)});
const loadImg=u=>new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko(new Error(u));i.src=u});
const GW=512,GH=408,EX=1.25;const[XW,ZN]=PRJ(BB[0],BB[3]),[XE,ZS]=PRJ(BB[1],BB[2]);
let T3=null,mode3=null;
const msg3=t=>{const m=$('#msg3d');m.textContent=t||'';m.style.display=t?'flex':'none'};
const PEAKS3=['Grande Motte','Rocher de Bellevarde','La Tovière',"L'Aiguille Percée",'Pointe du Montet','Tsanteleina','Aiguille de la Grande Sassière','Mont Pourri','Dôme de la Sache','Pointe de Fresse'];
async function loadHeights(){const im=await loadImg('relief.png');const c=document.createElement('canvas');c.width=GW;c.height=GH;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const d=x.getImageData(0,0,GW,GH).data;const H=new Uint16Array(GW*GH);for(let i=0;i<H.length;i++)H[i]=d[i*4]<<8|d[i*4+1];return H}
async function open3d(){$('#v3d').classList.add('on');closeSheet();$('#lay').classList.remove('on');if(!mode3)mode3=bgMode==='ortho'?'ortho':'plan';$('#bg3d').textContent=mode3==='plan'?'Fond : Plan IGN':'Fond : Photo';
 if(T3){T3.paint();T3.size();return}
 try{msg3('Chargement de la 3D…');await loadScript('vendor/three.min.js');await loadScript('vendor/OrbitControls.js');
  msg3('Chargement du relief IGN…');const[H,img]=await Promise.all([loadHeights(),loadImg(`fond/${mode3}_3d.webp`)]);init3d(H,img);msg3('')}
 catch(e){msg3('La 3D n\'a pas pu se charger sur cet appareil.')}}
function init3d(H,img){
 const T=THREE,cv=$('#c3d');const R=new T.WebGLRenderer({canvas:cv,antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));
 const sc=new T.Scene();const dark=matchMedia('(prefers-color-scheme: dark)').matches&&document.documentElement.dataset.theme!=='light';
 sc.background=new T.Color(dark?0x0c171f:0xcfe2ee);sc.fog=new T.Fog(sc.background,2600,5200);
 const cam=new T.PerspectiveCamera(45,1,2,20000);
 const geo=new T.PlaneGeometry(XE-XW,ZS-ZN,GW-1,GH-1);geo.rotateX(-Math.PI/2);geo.translate((XW+XE)/2,0,(ZN+ZS)/2);
 const pos=geo.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,H[i]/100*EX);geo.computeVertexNormals();
 const maxT=Math.min(4096,R.capabilities.maxTextureSize);const TW=maxT,TH=Math.round(maxT*(ZS-ZN)/(XE-XW));
 const tc=document.createElement('canvas');tc.width=TW;tc.height=TH;const cx=tc.getContext('2d');
 const tex=new T.CanvasTexture(tc);tex.anisotropy=R.capabilities.getMaxAnisotropy();
 sc.add(new T.Mesh(geo,new T.MeshLambertMaterial({map:tex})));
 sc.add(new T.HemisphereLight(0xffffff,0x8899aa,.75));const sun=new T.DirectionalLight(0xffffff,.55);sun.position.set(-1,1.2,-.6);sc.add(sun);
 const hAt=(x,z)=>{const c=Math.max(0,Math.min(GW-1.001,(x-XW)/(XE-XW)*(GW-1))),r=Math.max(0,Math.min(GH-1.001,(z-ZN)/(ZS-ZN)*(GH-1)));const c0=c|0,r0=r|0,fc=c-c0,fr=r-r0,g=(a,b)=>H[b*GW+a]/100*EX;return g(c0,r0)*(1-fc)*(1-fr)+g(c0+1,r0)*fc*(1-fr)+g(c0,r0+1)*(1-fc)*fr+g(c0+1,r0+1)*fc*fr};
 const lg=new T.Group();LI.forEach(l=>{if(l.t==='Tapis'||l.hide)return;const s=l.s,n=s.length;const g=new T.BufferGeometry().setFromPoints([new T.Vector3(s[0],hAt(s[0],s[1])+2,s[1]),new T.Vector3(s[n-2],hAt(s[n-2],s[n-1])+3,s[n-1])]);const ln=new T.Line(g,new T.LineBasicMaterial({color:0x222222}));ln.userData.id=l.id;lg.add(ln)});sc.add(lg);
 const px=x=>(x-XW)/(XE-XW)*TW,pz=z=>(z-ZN)/(ZS-ZN)*TH,sw=TW/2400;const COL={v:'#169b48',b:'#1f6fd1',r:'#d62828',n:'#111',f:'#333'};
 const stroke=segs=>{cx.beginPath();segs.forEach(s=>{cx.moveTo(px(s[0]),pz(s[1]));for(let i=2;i<s.length;i+=2)cx.lineTo(px(s[i]),pz(s[i+1]))})};
 function paint(){cx.globalAlpha=1;cx.drawImage(T3?T3.img:img,0,0,TW,TH);const hl=svg.classList.contains('hl');const on=new Set([...vp.querySelectorAll('.piste.on,.lift.on')].map(g=>g.dataset.id));const rt=!!ROUTE;
  cx.lineCap='round';cx.lineJoin='round';
  for(const pass of[0,1])for(const p of[...PI].sort((a,b)=>ORDER[a.c]-ORDER[b.c])){if(!filt[p.c])continue;cx.globalAlpha=(hl&&!on.has(p.id))||rt?.3:1;stroke(p.s);
   if(pass===0){cx.setLineDash([]);cx.strokeStyle=SUNM!==null?snowCol(snowOf(p,SUNM)):'#fff';cx.lineWidth=(SUNM!==null?10:7)*sw;cx.stroke()}else{cx.setLineDash(p.c==='f'?[6*sw,5*sw]:[]);cx.strokeStyle=COL[p.c];cx.lineWidth=(p.c==='n'?4.5:4)*sw;cx.stroke()}}
  cx.setLineDash([]);cx.globalAlpha=1;
  if(SUNM!==null&&sunImg3&&sunImg3.complete){cx.globalAlpha=1;cx.drawImage(sunImg3,0,0,TW,TH)}
  if(rt){const segs=ROUTE.segs;stroke(segs);cx.strokeStyle='#fff';cx.lineWidth=11*sw;cx.stroke();stroke(segs);cx.strokeStyle='#ff8a00';cx.lineWidth=7*sw;cx.stroke()}
  tex.needsUpdate=true;lg.visible=!!filt.l;lg.children.forEach(o=>o.material.color.set(hl&&!on.has(o.userData.id)?0xbbbbbb:(mode3==='ortho'?0xffffff:0x222222)));draw3()}
 const LB=[...VIL.map(([n,x,z])=>({n,x,z,c:''})),...PO.filter(o=>o.t==='pic'&&PEAKS3.includes(o.n)).map(o=>({n:o.n+(o.e?' '+o.e:''),x:o.x,z:o.y,c:'pk'}))];
 const pf=o=>o.t==='resto'?(o.vil?'rvil':'resto'):o.t==='photo'||o.t==='info'||o.t==='vue'?'vue':null;
 PO.filter(o=>o.n&&pf(o)).sort((a,b)=>(a.vil?1:0)-(b.vil?1:0)).forEach(o=>{const[c,t]=PT[o.t]||PT.vue;LB.push({n:o.n,x:o.x,z:o.y,c:'poi3',f:pf(o),col:o.vil?'#b48cff':c,ic:t,id:o.id})});
 mine.forEach(o=>LB.push({n:o.n,x:o.x,z:o.y,c:'poi3',f:'mine',col:'#c2185b',ic:'★',id:o.id}));
 LB.forEach(l=>{l.v=new T.Vector3(l.x,hAt(l.x,l.z)+(l.c==='poi3'?4:8),l.z);l.el=document.createElement('span');l.el.className=l.c;
  if(l.c==='poi3'){l.el.style.background=l.col;l.el.textContent=l.ic;l.el.title=l.n;l.el.onclick=ev=>{ev.stopPropagation();const o=l.el.classList.toggle('open');l.el.textContent=o?l.ic+' '+l.n:l.ic;draw3()}}else l.el.textContent=l.n;$('#lab3d').appendChild(l.el)});
 const ctl=new T.OrbitControls(cam,cv);ctl.target.set(680,hAt(680,760),760);cam.position.set(860,980,2020);ctl.maxPolarAngle=Math.PI*.47;ctl.minDistance=80;ctl.maxDistance=4500;ctl.screenSpacePanning=false;ctl.update();
 const v=new T.Vector3();let qd=0;
 function draw3(){if(qd)return;qd=requestAnimationFrame(()=>{qd=0;R.render(sc,cam);const w=cv.clientWidth,h=cv.clientHeight;const placed=[];
  const lbp=T3&&T3.lbP&&T3.lbP();if(lbp){lbp.forEach(l=>{v.copy(l.v).project(cam);let ok=v.z<1&&Math.abs(v.x)<1.05&&v.y<1.05&&v.y>-1;const sx=(v.x+1)/2*w,sy=(1-v.y)/2*h;if(ok){const bw=l.el.textContent.length*6.5+12,bx=[sx-bw/2,sy-20,sx+bw/2,sy];if(placed.some(p=>!(bx[2]<p[0]||bx[0]>p[2]||bx[3]<p[1]||bx[1]>p[3])))ok=false;else placed.push(bx)}l.el.style.display=ok?'':'none';if(ok){l.el.style.left=sx.toFixed(1)+'px';l.el.style.top=sy.toFixed(1)+'px'}});return}
  LB.forEach(l=>{v.copy(l.v).project(cam);const d=cam.position.distanceTo(l.v);const isP=l.c==='poi3';const op=isP&&l.el.classList.contains('open');let ok=v.z<1&&Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1&&(l.c===''||(isP?(op||d<2800)&&filt[l.f]&&!(svg.classList.contains('hl')):d<2300));
   const sx=(v.x+1)/2*w,sy=(1-v.y)/2*h;if(ok){const bw=isP&&!op?24:l.el.textContent.length*7+12,bx=isP?[sx-bw/2,sy-12,sx+bw/2,sy+12,1]:[sx-bw/2,sy-20,sx+bw/2,sy,0];if((isP&&!op?placed.filter(p=>p[4]):placed).some(p=>!(bx[2]<p[0]||bx[0]>p[2]||bx[3]<p[1]||bx[1]>p[3])))ok=false;else placed.push(bx)}
   l.el.style.display=ok?'':'none';if(ok){l.el.style.left=sx.toFixed(1)+'px';l.el.style.top=sy.toFixed(1)+'px'}})})}
 function size(){const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();draw3()}
 ctl.addEventListener('change',draw3);new ResizeObserver(size).observe(cv);
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();msg3('3D en pause : revenez dans quelques secondes')});cv.addEventListener('webglcontextrestored',()=>{msg3('');paint();size()});
 const meM=new T.Mesh(new T.SphereGeometry(7,16,12),new T.MeshBasicMaterial({color:0x1a73e8}));meM.visible=false;sc.add(meM);
 // ----- panorama « Quel est ce sommet ? »
 let PANO=null;const FAR=[['Mont Blanc',6.8652,45.8326,4808],['Grande Casse',6.8274,45.4047,3855]].map(([n,lo,la,e])=>{const[x,y]=PRJ(lo,la);return{n,x,y,e,far:1}});
 function panoSet(){const d=new T.Vector3(Math.sin(PANO.yaw)*Math.cos(PANO.pit),Math.sin(PANO.pit),-Math.cos(PANO.yaw)*Math.cos(PANO.pit));cam.position.copy(PANO.eye);cam.lookAt(PANO.eye.clone().add(d));const deg=(PANO.yaw*180/Math.PI+360)%360;$('#panoTxt').textContent=`${PANO.lbl} · regard vers ${ASP(deg)} (${Math.round(deg)}°)`;draw3()}
 function pano(x,y,lbl){const z0=hAt(x,y);PANO={eye:new T.Vector3(x,z0+.25+3*EX/10,y),yaw:PANO?PANO.yaw:0,pit:0,lbl};ctl.enabled=false;cam.fov=55;cam.updateProjectionMatrix();
  // sommets visibles (ligne de vue sur le relief IGN)
  const pk=[...PO.filter(o=>o.t==='pic'&&o.n&&o.e).map(o=>({n:o.n,x:o.x,y:o.y,e:+o.e})),...FAR];const ez=PANO.eye.y;
  PANO.lb=pk.map(p=>{const d=Math.hypot(p.x-x,p.y-y);if(d<20)return null;const pz=p.e/10*EX;let vis=true;if(!p.far){const n=Math.ceil(d/4);for(let i=1;i<n-2;i++){const f=i/n;if(hAt(x+(p.x-x)*f,y+(p.y-y)*f)>ez+(pz-ez)*f+1.5){vis=false;break}}}
   else{const drop=(d*10)**2/(2*6371000)/10*EX;const ang=(pz-drop-ez)/d;const ux=(p.x-x)/d,uy=(p.y-y)/d;for(let t=8;;t+=4){const qx=x+ux*t,qy=y+uy*t;if(qx<XW||qx>XE||qy<ZN||qy>ZS)break;if((hAt(qx,qy)-ez)/t>ang){vis=false;break}}}
   if(!vis)return null;const el=document.createElement('span');el.className=p.far?'pk far':'pk';el.textContent=`${p.n} ${p.e} m · ${(d/100).toFixed(1).replace('.',',')} km`;$('#lab3d').appendChild(el);return{v:new T.Vector3(p.x,p.far?ez+(pz-ez)*.02+20:pz,p.y),el,d}}).filter(Boolean).sort((a,b)=>a.d-b.d);
  LB.forEach(l=>l.el.style.display='none');$('#panobar').classList.add('on');panoSet()}
 function panoOff(){if(!PANO)return;PANO.lb.forEach(l=>l.el.remove());PANO=null;ctl.enabled=true;cam.fov=45;cam.updateProjectionMatrix();ctl.target.set(680,hAt(680,760),760);cam.position.set(860,980,2020);ctl.update();$('#panobar').classList.remove('on');window.removeEventListener('deviceorientation',onOri);draw3()}
 let pd=null;cv.addEventListener('pointerdown',e=>{if(PANO){pd={x:e.clientX,y:e.clientY,yaw:PANO.yaw,pit:PANO.pit};cv.setPointerCapture(e.pointerId)}});
 cv.addEventListener('pointermove',e=>{if(PANO&&pd){PANO.yaw=pd.yaw-(e.clientX-pd.x)*.004;PANO.pit=Math.max(-.5,Math.min(.5,pd.pit+(e.clientY-pd.y)*.003));panoSet()}});cv.addEventListener('pointerup',()=>pd=null);
 function onOri(e){if(!PANO)return;const h=e.webkitCompassHeading!==undefined?e.webkitCompassHeading:(e.absolute&&e.alpha!==null?360-e.alpha:null);if(h===null)return;PANO.yaw=h*Math.PI/180;if(e.beta!==null)PANO.pit=Math.max(-.5,Math.min(.5,(e.beta-90)*Math.PI/180));panoSet()}
 async function compass(){try{if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission){const r=await DeviceOrientationEvent.requestPermission();if(r!=='granted'){toast('Boussole refusée');return}}window.addEventListener('deviceorientation',onOri);toast('Tenez le téléphone face aux montagnes')}catch(e){toast('Boussole indisponible : faites glisser pour tourner')}}
 const draw3old=draw3;
 T3={img,paint,size,setImg(i){this.img=i;paint()},me(x,y){meM.position.set(x,hAt(x,y)+6,y);meM.visible=true;draw3()},pano,panoOff,compass,get pano_on(){return!!PANO},lbP:()=>PANO?PANO.lb:null};paint();size();if(ME)T3.me(ME.x,ME.y)}
$('#b3d').onclick=open3d;$('#x3d').onclick=()=>{if(T3&&T3.pano_on)T3.panoOff();$('#v3d').classList.remove('on')};
$('#pano3d').onclick=()=>{if(!T3)return;if(ME)T3.pano(ME.x,ME.y,'Vue depuis ma position');else{const c=zc();const x=(c.x-tx)/k,y=(c.y-ty)/k;T3.pano(x,y,'Vue depuis le centre de la carte 2D')}};
$('#panoX').onclick=()=>T3&&T3.panoOff();$('#panoC').onclick=()=>T3&&T3.compass();
$('#bg3d').onclick=async()=>{if(!T3)return;mode3=mode3==='plan'?'ortho':'plan';$('#bg3d').textContent=mode3==='plan'?'Fond : Plan IGN':'Fond : Photo';msg3('Chargement…');try{T3.setImg(await loadImg(`fond/${mode3}_3d.webp`))}catch(e){}msg3('')};

/* ================= Utilitaires communs ================= */
const unPRJ=(x,y)=>[x/KX+6.85,45.53-y/KY];
const todayStr=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
let toastT=0;function toast(t){let el=$('#toast');if(!el){el=document.createElement('div');el.id='toast';el.style.cssText='position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#10212c;color:#fff;padding:10px 16px;border-radius:12px;font-weight:600;z-index:30;max-width:90%;text-align:center;box-shadow:0 4px 16px #0005';document.body.appendChild(el)}el.textContent=t;el.style.display='block';clearTimeout(toastT);toastT=setTimeout(()=>el.style.display='none',2600)}
const ASP=a=>a<0?'—':['N','NE','E','SE','S','SO','O','NO'][Math.round(a/45)%8];
let HM=null;async function heights(){if(!HM)HM=await loadHeights();return HM}
const zAt=(x,y)=>{if(!HM)return 0;const c=Math.max(0,Math.min(GW-1.001,(x-XW)/(XE-XW)*(GW-1))),r=Math.max(0,Math.min(GH-1.001,(y-ZN)/(ZS-ZN)*(GH-1)));const c0=c|0,r0=r|0,fc=c-c0,fr=r-r0,g=(a,b)=>HM[b*GW+a]/10;return g(c0,r0)*(1-fc)*(1-fr)+g(c0+1,r0)*fc*(1-fr)+g(c0,r0+1)*(1-fc)*fr+g(c0+1,r0+1)*fc*fr};

/* ================= Météo (Open-Meteo, version installée) ================= */
const WXP=[['Village · 1850 m',45.4486,6.9790,1850],['Bellevarde · 2830 m',45.4452,6.9511,2827],['Grande Motte · 3450 m',45.4136,6.8746,3456]];
const wxOK=w=>!!w&&isFinite(w.t)&&Array.isArray(w.d)&&w.d.length===3&&w.d.every(h=>h&&Array.isArray(h.time)&&['temperature_2m','wind_speed_10m','wind_gusts_10m','cloud_cover','visibility','freezing_level_height','snowfall','weather_code'].every(k2=>Array.isArray(h[k2])));
let WX=load('tvi3.wx',null),wxBusy=false;if(!wxOK(WX))WX=null;
const WMO=c=>c===null||c===undefined?'':c===0?'Grand soleil':c<=1?'Peu nuageux':c===2?'Nuageux':c===3?'Couvert':c<=48?'Brouillard':c<=57?'Bruine':c<=67?'Pluie':c<=77?'Neige':c<=82?'Averses':c<=86?'Averses de neige':'Orage';
async function fetchWx(manual){if(!HOSTED||wxBusy)return;wxBusy=true;$('#wxR').textContent='…';
 try{const res=await Promise.all(WXP.map(p=>fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p[1]}&longitude=${p[2]}&elevation=${p[3]}&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,cloud_cover,visibility,freezing_level_height,snowfall,weather_code&timezone=Europe%2FParis&forecast_days=7`).then(r=>{if(!r.ok)throw 0;return r.json()})));
  const nw={t:Date.now(),d:res.map(r=>r&&r.hourly)};if(!wxOK(nw))throw 0;WX=nw;save('tvi3.wx',WX)}catch(e){if(manual===true)toast(navigator.onLine?'Météo indisponible pour le moment':'Pas de réseau : météo en cache')}
 wxBusy=false;$('#wxR').textContent='Actualiser';renderWx();if($('#tdMore').open)renderCond();if($('#vToday').classList.contains('on'))renderToday()}
const wxIdx=(h,day,hour)=>{if(!h._ix){h._ix=new Map();h.time.forEach((t,i)=>h._ix.set(t,i))}const i=h._ix.get(day+'T'+String(hour).padStart(2,'0')+':00');return i===undefined?-1:i};
function wxVal(i,v,m,day){if(!WX)return null;const h=WX.d[i];if(!h)return null;const k=wxIdx(h,day||todayStr(),Math.floor(m/60));const r=k<0?null:h[v][k];return typeof r==='number'&&isFinite(r)?r:null}
function renderWx(){const o=$('#wxOut');
 if(!HOSTED){o.innerHTML='<p class="small">La météo en direct fonctionne dans la version installée sur votre site (GitHub Pages). Ici, la page n\'a pas le droit d\'interroger un service extérieur.</p>';$('#wxR').hidden=true;return}
 if(!WX){o.innerHTML='<p class="small">Pas encore de météo : connectez-vous au réseau puis touchez Actualiser.</p>';return}
 if(!wxCovers()){o.innerHTML=wxTooOld();return}
 const age=Math.round((Date.now()-WX.t)/60000),m=nowMin(),day=todayStr();
 const cards=WXP.map((p,i)=>{const T=wxVal(i,'temperature_2m',m),W=wxVal(i,'wind_speed_10m',m),G=wxVal(i,'wind_gusts_10m',m),C=wxVal(i,'weather_code',m),V=wxVal(i,'visibility',m);
  return T===null?`<div><small>${esc(p[0])}</small><b>—</b><small>pas de données pour aujourd'hui</small></div>`:`<div><small>${esc(p[0])}</small><b>${Math.round(T)}°</b><small>${WMO(C)}</small><small>Vent ${Math.round(W)} km/h, rafales ${Math.round(G)}</small><small>Visibilité ${V>=10000?'> 10 km':(V/1000).toFixed(1).replace('.',',')+' km'}</small></div>`}).join('');
 const fl=[...Array(24).keys()].map(hh=>wxVal(1,'freezing_level_height',hh*60)).filter(v=>v!==null);
 let sn=0;for(let hh=0;hh<24;hh++){const v=wxVal(1,'snowfall',hh*60);if(v)sn+=v}
 const hrs=[8,9,10,11,12,13,14,15,16,17].map(hh=>{const T=wxVal(1,'temperature_2m',hh*60),W=wxVal(1,'wind_gusts_10m',hh*60),C=wxVal(1,'cloud_cover',hh*60);return T===null?'':`<div><b>${hh} h</b>${Math.round(T)}°<br>${C<25?'soleil':C<70?'nuages':'couvert'}<br>${Math.round(W)} km/h</div>`}).join('');
 const al=wxAlerts();
 o.innerHTML=`<div class="wx">${cards}</div>${fl.length?`<p class="small">Isotherme 0 °C aujourd'hui : ${Math.round(Math.min(...fl))} à ${Math.round(Math.max(...fl))} m · neige sur 24 h : ${sn.toFixed(0)} cm</p>`:''}<h4 class="sub">Bellevarde heure par heure</h4><div class="hr">${hrs||'<p class="small">Pas de prévision pour aujourd\'hui.</p>'}</div>${al.map(a=>`<div class="warn">${esc(a)}</div>`).join('')}${freshLine(WX.t,180,'Prévision Open-Meteo')}`}

function wxAlerts(){if(!WX)return[];let sn=0;for(let hh=0;hh<24;hh++){const v=wxVal(1,'snowfall',hh*60);if(v)sn+=v}
 const gmax=Math.max(0,...[9,10,11,12,13,14,15,16].map(hh=>wxVal(2,'wind_gusts_10m',hh*60)||0)),vmin=Math.min(1e5,...[9,10,11,12,13,14,15,16].map(hh=>wxVal(1,'visibility',hh*60)??1e5));
 const al=[];if(gmax>=70)al.push(`Rafales jusqu'à ${Math.round(gmax)} km/h en altitude : les remontées exposées (Grande Motte, Pissaillas, Aiguille Percée) risquent de fermer.`);
 if(vmin<1500)al.push('Visibilité faible : privilégiez les pistes en forêt (Forêt au Fornet, La Daille, Les Brévières).');
 if(sn>=10)al.push(`${Math.round(sn)} cm de neige prévus sur 24 h à Bellevarde : poudreuse demain matin, prudence hors-piste.`);return al}

/* ================= Soleil & neige ================= */
const sunF=(p,m)=>{const i=(m-480)/30;if(i<0||i>20||!p.sun)return 0;const a=Math.floor(i),b=Math.min(20,a+1),f=i-a;return((+p.sun[a])*(1-f)+(+p.sun[b])*f)/9};
const cloudAt=m=>{const v=wxVal(1,'cloud_cover',m);return v===null?.15:v/100};
const flAt=m=>{const v=wxVal(1,'freezing_level_height',m);return v===null?null:v};
function snowOf(p,m){if(!isFinite(m))m=1440;m=Math.min(m,1440);
 const a=(p.alt-2000)/1000,groomed=p.c!=='f'&&p.g!=='backcountry'&&p.g!=='mogul';
 let S=0;for(let t=480;t<m;t+=30)S+=sunF(p,t)*Math.min(30,m-t)*(1-.75*cloudAt(t));
 let sn=0;for(let hh=0;hh<24;hh++){const v=wxVal(1,'snowfall',hh*60);if(v)sn+=v}
 const night=[0,2,4,6].map(h=>flAt(h*60)).filter(v=>v!==null),flN=night.length?Math.min(...night):2200,fl=flAt(m)??2400;
 const soft=70+50*a,rot=soft+160+100*a;
 if(sn>=8)return S<soft?{k:'poudre',s:3}:{k:'humide',s:2};
 if(flN>p.alt+300)return m<660?{k:'nonregel',s:2}:{k:'lourde',s:1};
 if(fl<p.alt-400)return{k:'froide',s:groomed?3:2};
 if(m>=930&&sunF(p,m)<.3&&S>soft)return{k:'regel',s:1};
 if(S<soft*.5)return p.alt>2800&&(p.asp<60||p.asp>300)?{k:'froide',s:2}:{k:'dure',s:groomed?2:1};
 if(S<soft)return{k:'decaille',s:2};if(S<rot)return{k:'moquette',s:3};return{k:'lourde',s:1}}
const SNL={poudre:'Poudreuse',humide:'Fraîche humide',nonregel:'Pas regelée',lourde:'Lourde / soupe',froide:'Neige froide',regel:'Se regèle',dure:'Dure le matin',decaille:'Ça décaille',moquette:'Moquette idéale'};
const snowCol=o=>o.s>=3?'#2ecc71':o.s>=2?'#f1c40f':'#e74c3c';
const snowBadge=o=>`<span class="snow" style="background:${snowCol(o)}">${SNL[o.k]}</span>`;
function snowLine(p){if(!p.sun)return '';const m=Math.min(Math.max(nowMin(),540),1020);const o=snowOf(p,m);const s=sunF(p,m);
 const first=[...p.sun].findIndex(c=>+c>=5),last=20-[...p.sun].reverse().findIndex(c=>+c>=5);
 return `<p class="note">${snowBadge(o)} <small>(estimation)</small> à ${fmt(m)} · exposition ${ASP(p.asp)} · ${s>.5?'au soleil':'à l\'ombre'}${first>=0?` · soleil de ${fmt(480+first*30)} à ${fmt(480+last*30)}`:' · à l\'ombre presque toute la journée'}</p>`}
const lvlOK=p=>p.n&&(RK[p.c]<=ST.lvl||(p.c==='f'&&ST.lvl>=3))&&p.L>400;
function bestAt(m,n,excl){const G=GR8,rs=G?retSet(G,ST.lvl):null;return PI.filter(p=>lvlOK(p)&&!(excl&&excl.has(p.id))&&(!rs||rs[pisteBot(G,byId[p.id].i)])).map(p=>({p,o:snowOf(p,m),s:sunF(p,m)})).sort((a,b)=>b.o.s-a.o.s||b.s-a.s||b.p.dz-a.p.dz).slice(0,n)}
function renderCond(){renderWx();if(!$('#cT').value)$('#cT').value=fmt(Math.min(Math.max(nowMin(),540),1020));const m=toMin($('#cT').value)||600;
 $('#cOut').innerHTML=bestAt(m,12).map(({p,o,s})=>`<div class="item"><div class="nm" data-act="cshow" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${snowBadge(o)} · ${s>.5?'soleil':'ombre'} · ${ASP(p.asp)} · ${p.alt} m · ${p.dz} m D-</small></div></div>`).join('');
 const used=new Set();$('#cPlan').innerHTML=[[570,'Début de matinée','Versants est : ils prennent le soleil en premier et décaillent vers 10 h.'],[690,'Fin de matinée','Plein sud et altitude moyenne : la neige est à point.'],[810,'Début d\'après-midi','Montez en altitude et visez les versants ouest et nord.'],[900,'Fin de journée','Évitez le bas des pistes exposées : neige lourde. Les versants à l\'ombre regèlent vite.']].map(([m,t,d])=>{const b=bestAt(m,4,used);b.forEach(x=>used.add(x.p.id));return `<h4 class="sub">${fmt(m)} · ${t}</h4><p class="small" style="margin:0 0 4px">${d}</p>${b.map(({p,o})=>`<div class="item"><div class="nm" data-act="cshow" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${snowBadge(o)} · ${ASP(p.asp)} · ${p.alt} m</small></div><button class="tg" aria-label="Ajouter à ma journée" data-act="dayrm" data-id="${esc(p.id)}">${DAY.list.includes(p.id)?'✓':'+'}</button></div>`).join('')}`}).join('')}
$('#cT').addEventListener('change',renderCond);
function openMore(){go('vToday');const d=$('#tdMore');d.open=true;if(PI.length)renderCond();setTimeout(()=>d.scrollIntoView({block:'start',behavior:'smooth'}),60)}
$('#tdMore').addEventListener('toggle',()=>{if($('#tdMore').open&&PI.length)renderCond()});$('#cMap').onclick=()=>{go('vMap');sunOn(toMin($('#cT').value)||600)};
function sunOn(m){m=Math.round((Math.min(Math.max(m,480),1080)-480)/30)*30+480;SUNM=m;const i=(m-480)/30;$('#sunR').value=i;$('#sunT').textContent=fmt(m);
 const f=`sun/o${fmt(m).replace(':','')}.png`;const[x0,y0]=PRJ(BB[0],BB[3]),[x1,y1]=PRJ(BB[1],BB[2]);
 $('#gSun').innerHTML=`<image href="${f}" x="${x0}" y="${y0}" width="${(x1-x0).toFixed(1)}" height="${(y1-y0).toFixed(1)}" preserveAspectRatio="none" style="pointer-events:none"/>`;
 svg.classList.add('sunmode');$('#sunbar').classList.add('on');$('#banner').classList.remove('on');
 vp.querySelectorAll('.piste').forEach(g=>{const p=byId[g.dataset.id];const c=g.querySelector('.case');if(p&&p.n&&p.sun){c.style.stroke=snowCol(snowOf(p,m));c.style.strokeWidth='10px'}else{c.style.stroke='';c.style.strokeWidth=''}});
 const sl=SUNINFO[i];$('#sunTxt').textContent=sl?`soleil à ${Math.round(sl[2])}° au-dessus de l'horizon`:'';
 sunImg3=new Image();sunImg3.onload=()=>{if(T3)T3.paint()};sunImg3.src=f}
function sunOff(){SUNM=null;$('#gSun').innerHTML='';svg.classList.remove('sunmode');$('#sunbar').classList.remove('on');vp.querySelectorAll('.piste .case').forEach(c=>{c.style.stroke='';c.style.strokeWidth=''});if(T3)T3.paint()}
const SUNINFO=[[480,104.1,14.8],[510,109.9,19.8],[540,116.1,24.7],[570,122.8,29.3],[600,130,33.5],[630,138,37.3],[660,146.7,40.5],[690,156.1,43.1],[720,166.3,44.8],[750,176.9,45.5],[780,187.6,45.4],[810,198,44.2],[840,207.9,42.1],[870,217.1,39.3],[900,225.5,35.9],[930,233.2,31.9],[960,240.2,27.5],[990,246.6,22.8],[1020,252.7,17.9],[1050,258.4,12.8],[1080,263.9,7.6]];
$('#sunR').addEventListener('input',e=>sunOn(480+30*+e.target.value));$('#sunX').onclick=sunOff;

/* ================= Journée optimisée ================= */
function dayToggle(id){const i=DAY.list.indexOf(id);if(i>=0)DAY.list.splice(i,1);else{if(DAY.list.length>=14){toast('14 pistes maximum');return}DAY.list.push(id)}save('tvi3.day',DAY);renderDayList();if($('#tdMore').open)renderCond();toast(i>=0?'Retirée de ma journée':'Ajoutée à ma journée')}
function renderDayList(){const L=DAY.list.map(id=>byId[id]).filter(Boolean);$('#dCount').textContent=L.length?`(${L.length})`:'';
 $('#dList').innerHTML=L.length?L.map(p=>`<div class="item"><div class="nm" data-act="show" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${CN[p.c]} · ${p.dz} m D- · ${ASP(p.asp)}</small></div><button class="tg" aria-label="Retirer" data-act="dayrm" data-id="${esc(p.id)}">✕</button></div>`).join(''):'<p class="small">Ajoutez des pistes ci-dessous, depuis la fiche d\'une piste (« + Ma journée ») ou avec « Suggérer ».</p>'}
function renderDay(){fillPlaces();$('#dFrom').value=DAY.from;if(!$('#dFrom').value)$('#dFrom').value='home:';$('#dDep').value=DAY.dep;
 $('#dAdd').innerHTML='<option value="">Ajouter une piste…</option>'+['n','r','b','f','v'].map(c=>`<optgroup label="${CN[c]}${c==='f'?'':'s'}">${PI.filter(p=>p.n&&p.c===c&&p.L>300).sort((a,b)=>a.n.localeCompare(b.n,'fr')).map(p=>`<option value="${esc(p.id)}">${esc(p.n)} · ${p.dz} m D-</option>`).join('')}</optgroup>`).join('');
 const rest=PO.filter(o=>o.t==='resto'&&o.n&&(!o.vil||o.cur)).sort((a,b)=>a.n.localeCompare(b.n,'fr'));
 $('#dLunch').innerHTML='<option value="">Pas de pause déjeuner</option>'+rest.map(o=>`<option value="${esc(o.id)}">${esc(o.n)}</option>`).join('');$('#dLunch').value=DAY.lunch;$('#dLunchT').value=DAY.lt;$('#dLunchD').value=String(DAY.ld);$('#dSnow').checked=DAY.snow;renderDayList()}
const daySave=()=>{DAY.from=$('#dFrom').value;DAY.dep=$('#dDep').value||'09:00';DAY.lunch=$('#dLunch').value;DAY.lt=$('#dLunchT').value||'12:30';DAY.ld=+$('#dLunchD').value;DAY.snow=$('#dSnow').checked;save('tvi3.day',DAY)};
['#dFrom','#dDep','#dLunch','#dLunchT','#dLunchD','#dSnow'].forEach(s=>$(s).addEventListener('change',daySave));
$('#dAddB').onclick=()=>{const v=$('#dAdd').value;if(v&&!DAY.list.includes(v))dayToggle(v)};
$('#dClear').onclick=()=>{DAY.list=[];save('tvi3.day',DAY);renderDayList()};
$('#dSugg').onclick=()=>{const used=new Set(DAY.list);[570,630,690,840,900,960].forEach(m=>{const b=bestAt(m,1,used)[0];if(b){used.add(b.p.id);DAY.list.push(b.p.id)}});DAY.list=[...new Set(DAY.list)].slice(0,14);save('tvi3.day',DAY);renderDayList();toast('Pistes suggérées ajoutées')};
$('#dGo').onclick=optimizeDay;
async function optimizeDay(){daySave();const out=$('#dOut');const L=DAY.list.map(id=>byId[id]).filter(Boolean);if(!L.length){out.innerHTML='<div class="warn">Ajoutez au moins une piste.</div>';return}
 out.innerHTML='<p class="small">Optimisation…</p>';await new Promise(r=>setTimeout(r,30));const G=await graphOr();if(!G){out.innerHTML=NOGR;return}
 const S=placeNodes(G,DAY.from);const H=placeNodes(G,'home:');if(!S.length){out.innerHTML='<div class="warn">Départ introuvable'+(DAY.from==='gps:'?' : activez la localisation.':'.')+'</div>';return}
 const maxr=Math.max(ST.lvl,...L.map(p=>Math.min(3,RK[p.c])));const dep=toMin(DAY.dep)||540;
 const T=L.map(p=>{const s=mainSeg(p);const pi=PI.indexOf(p);return{p,top:nearOn(G,pi,s[0],s[1]),bot:nearOn(G,pi,s[s.length-2],s[s.length-1]),ski:p.pL/(SPD[p.c]*ST.pace/3.6)}});
 const lunch=DAY.lunch?findItem(DAY.lunch):null;const LN=lunch?near(G,lunch.x,lunch.y):null;const LT=toMin(DAY.lt)||750,LD=DAY.ld;
 const tree=src=>dijkstra(G,src,[],660,maxr,true);
 const tS=tree(S),tB=T.map(t=>tree([t.bot])),tL=LN!==null?tree([LN]):null;
 const from=o=>o==='S'?tS:o==='L'?tL:tB[o];const dTo=(o,nodes)=>Math.min(...nodes.map(n=>from(o)[n]));
 const close=toMin(ST.close);
 function sim(order){let t=dep,cur='S',pen=0;for(const it of order){if(!isFinite(t))return{t,pen:1e9,f:1e12};if(it==='L'){t+=dTo(cur,[LN])/60;if(t<LT-30)t=LT-30;if(t>LT+45)pen+=(t-LT-45)*2;t+=LD;cur='L'}else{const x=T[it];t+=dTo(cur,[x.top])/60;if(DAY.snow)pen+=(3-snowOf(x.p,t).s)*10;t+=x.ski/60;cur=it}}
  if(!isFinite(t))return{t,pen:1e9,f:1e12};const back=dTo(cur,H)/60;if(!isFinite(back)){pen+=1e4;return{t,pen,f:t+pen+1e6}}t+=back;if(t>close)pen+=(t-close)*20;return{t,pen,f:t+pen}}
 const idx=T.map((_,i)=>i);let best=null;
 const tryO=o=>{const r=sim(o);if(!best||r.f<best.r.f)best={o:[...o],r}};
 const withL=o=>{if(LN===null){tryO(o);return}for(let k=0;k<=o.length;k++){const a=[...o];a.splice(k,0,'L');tryO(a)}};
 if(idx.length<=7){const perm=(a,l)=>{if(!a.length){withL(l);return}for(let i=0;i<a.length;i++)perm(a.filter((_,j)=>j!==i),[...l,a[i]])};perm(idx,[])}
 else{let cur='S',rest=[...idx],o=[];while(rest.length){rest.sort((a,b)=>dTo(cur,[T[a].top])-dTo(cur,[T[b].top]));const n=rest.shift();o.push(n);cur=n}
  let imp=true;withL(o);let base=best.o.filter(x=>x!=='L');while(imp){imp=false;for(let i=0;i<base.length-1;i++)for(let j=i+1;j<base.length;j++){const c=[...base.slice(0,i),...base.slice(i,j+1).reverse(),...base.slice(j+1)];const b0=best.r.f;withL(c);if(best.r.f<b0-.01){base=best.o.filter(x=>x!=='L');imp=true}}}}
 // réalisation avec horaires réels
 let t=dep,curN=S,segs=[],marks=[],VST=[{kind:'H',lab:'Départ · '+($('#dFrom').selectedOptions[0]?.text||''),h:fmt(dep),pts:null}],rows=[`<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:var(--head)">⌂</span><span>Départ · ${esc($('#dFrom').selectedOptions[0]?.text||'')}</span></li>`],ski=0,desc=0,nl=0,warn='';
 const GST=[];const leg=(dst)=>{const R=dijkstra(G,curN,dst,t,maxr);if(!R)return null;const Sm=summarize(G,R);GST.push(...Sm.steps);VST.push(...Sm.steps);segs.push(...routeCoords({G,R}));t+=R.t/60;nl+=Sm.lifts;ski+=Sm.ski;desc+=Sm.desc;return Sm};
 const via=Sm=>{const l=Sm.steps.filter(s=>s.kind==='l'||s.kind==='bus').map(s=>s.kind==='bus'?'navette':s.lab.replace(/^(descente en )?(télésiège|télécabine|téléphérique|funiculaire|téléski|tapis) /i,''));return l.length?'via '+l.join(', '):'à skis'};
 let n=0;for(const it of best.o){if(it==='L'){const t0=t;const Sm=leg([LN]);if(!Sm){warn='Le restaurant n\'est plus accessible à cette heure.';break}if(t<LT-30)t=LT-30;rows.push(`<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:#8a3ffc">R</span><span>Déjeuner · ${esc(lunch.n)}<small>${via(Sm)} · jusqu'à ${fmt(t+LD)}</small></span></li>`);marks.push({x:lunch.x,y:lunch.y,t:'R',c:'#e9dcff'});VST.push({kind:'R',lab:'Déjeuner · '+lunch.n,h:fmt(t),sub:'jusqu\'à '+fmt(t+LD),pts:[lunch.x,lunch.y]});t+=LD;curN=[LN]}
  else{const x=T[it];const Sm=leg([x.top]);if(!Sm){warn=`${x.p.n} n'est plus accessible à cette heure : remontées fermées.`;break}n++;const o=snowOf(x.p,t);const s=mainSeg(x.p);
   rows.push(`<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:${CC[x.p.c]}">${n}</span><span><a href="#" data-act="show" data-id="${esc(x.p.id)}" style="color:inherit;font-weight:600">${esc(x.p.n)}</a> ${snowBadge(o)}<small>${via(Sm)} · descente ${Math.round(x.ski/60)} min, ${x.p.dz} m D-</small></span></li>`);
   marks.push({x:s[0],y:s[1],t:String(n)});segs.push(s);GST.push({kind:'p',lab:x.p.n,c:x.p.c,sec:x.ski,pts:[...s],id:x.p.id});VST.push({kind:'p',lab:`${n}. ${x.p.n}`,c:x.p.c,sec:x.ski,pts:[...s],id:x.p.id,h:fmt(t)});t+=x.ski/60;ski+=x.p.pL;desc+=x.p.dz;curN=[x.bot]}}
 if(!warn){const Sm=leg(H);if(!Sm)warn='Retour à la maison impossible avant la fermeture : retirez une piste ou partez plus tôt.';else rows.push(`<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:var(--head)">⌂</span><span>Arrivée à la maison<small>${via(Sm)}</small></span></li>`)}
 if(!warn)VST.push({kind:'H',lab:'Arrivée à la maison',h:fmt(t),pts:null});DAYR={segs,marks,steps:VST,t,n,ski,desc,nl};
 out.innerHTML=`<div class="res"><div class="big">Fin vers ${fmt(t)}</div><div class="kv"><div><b>${n}</b>pistes</div><div><b>${km(ski)}</b>de ski</div><div><b>${(desc/1000).toFixed(1).replace('.',',')} km</b>de dénivelé</div></div></div>${warn?`<div class="warn">${esc(warn)}</div>`:''}<ol class="tl">${rows.join('')}</ol><p class="small">Ordre calculé pour finir au plus tôt${DAY.snow?' en skiant chaque piste au meilleur moment pour la neige':''}, déjeuner vers ${DAY.lt}. Rythme ${ST.pace<1?'calme':ST.pace>1?'rapide':'moyen'}, ${ST.wait} min d'attente par remontée.</p><div class="row"><button class="btn" id="dShow" style="flex:1">Voir sur la carte</button>${GEO?'<button class="btn acc" id="dGuide" style="flex:1">Guider</button>':''}</div>`;
 if(GEO)$('#dGuide').onclick=()=>{$('#dShow').click();startGuide(GST,{eta:t})};
 $('#dShow').onclick=()=>routeView({title:'Ma journée',sub:`${fmt(dep)} → ${fmt(t)} · ${n} piste${n>1?'s':''} choisie${n>1?'s':''} · ${km(ski)} de ski · ${(desc/1000).toFixed(1).replace('.',',')} km D- · ${nl} remontée${nl>1?'s':''}`,segs:DAYR.segs,marks:DAYR.marks,steps:DAYR.steps})}
let DAYR=null;

/* ================= GPS ================= */
let watchId=null,REC=false,wakeL=null,lastPt=null,firstFix=true,GPS_DENIED=false,gpsErrT=0;
function drawMe(){const g=$('#gMe');if(!ME){g.innerHTML='';return}g.innerHTML=`<circle class="me0" cx="${ME.x}" cy="${ME.y}" r="${Math.max(1,ME.acc/10)}"/><g transform="translate(${ME.x} ${ME.y})" style="cursor:pointer"><g class="ic"><circle class="me1" r="8"/></g></g>`;scaleIcons();if(T3&&T3.me)T3.me(ME.x,ME.y)}
function gpsStart(){if(watchId!==null)return;$('#bGps').style.color='#1a73e8';firstFix=true;
 watchId=navigator.geolocation.watchPosition(onPos,e=>{if(e.code===1){GPS_DENIED=true;toast('Localisation refusée : autorisez-la dans Réglages › Safari › Position');REC=false;gpsStop();return}if(Date.now()-gpsErrT>120000){gpsErrT=Date.now();toast('Position indisponible pour le moment')}},{enableHighAccuracy:!ST.eco,maximumAge:ST.eco?30000:3000,timeout:30000})}
function gpsStop(){if(REC)return;stopGuide();if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;$('#bGps').style.color='';ME=null;drawMe()}
function onPos(pos){GPS_DENIED=false;const c=pos.coords;if(!isFinite(c.latitude)||!isFinite(c.longitude))return;const[x,y]=PRJ(c.longitude,c.latitude);ME={x,y,acc:c.accuracy,t:pos.timestamp};drawMe();
 if(firstFix){firstFix=false;if(x<X0||x>X0+VW||y<Y0||y>Y0+VH)toast('Vous êtes en dehors du domaine skiable');else if($('#vMap').classList.contains('on'))focusOn(x,y,Math.max(k,5))}
 if(REC)recPoint(pos);if(GUIDE)guideTick();retTick()}
function openMe(){if(!ME)return;$('#sheetBody').innerHTML=`<h3><span class="badge" style="background:#1a73e8">GPS</span>Ma position</h3><div class="meta">Précision ± ${Math.round(ME.acc)} m${HM?' · altitude ≈ '+Math.round(zAt(ME.x,ME.y))+' m':''}</div><div class="row"><button class="btn ghost" data-tact="rdv" data-id="me">Envoyer ma position à l'autre</button><button class="btn ghost" data-act="mesave">Enregistrer ce point</button>${REC?'':'<button class="btn ghost" data-act="gpsoff">Arrêter le GPS</button>'}</div>`;$('#sheet').classList.add('on')}
$('#bGps').onclick=()=>{if(watchId===null)gpsStart();else if(ME)focusOn(ME.x,ME.y,Math.max(k,5));else toast('Recherche de la position…')};
const trkKey=d=>'tvi3.trk.'+d;
const trkLoad=d=>arr(load(trkKey(d),[])).filter(p=>Array.isArray(p)&&p.length>=3&&p.every(v=>typeof v==='number'&&isFinite(v)));
function recPoint(pos){const c=pos.coords;if(c.accuracy>40)return;const[x,y]=PRJ(c.longitude,c.latitude);const d=new Date(pos.timestamp);const sec=d.getHours()*3600+d.getMinutes()*60+d.getSeconds();
 if(lastPt&&((ST.eco&&sec-lastPt[0]<30)||(Math.hypot(x-lastPt[1],y-lastPt[2])*10<6&&sec-lastPt[0]<20)))return;const p=[sec,+x.toFixed(1),+y.toFixed(1),Math.round(c.accuracy)];lastPt=p;
 const key=trkKey(todayStr());const a=arr(load(key,[]));a.push(p);if(!save(key,a)){if(!recPoint.warned){recPoint.warned=1;toast('Mémoire du téléphone pleine : supprimez une ancienne journée GPS dans Séjour')}return}if(a.length%5===0)renderTrkLive()}
async function recStart(){gpsStart();REC=true;lastPt=null;$('#trkB').textContent='Arrêter';$('#trkB').classList.remove('acc');try{if('wakeLock' in navigator){wakeL=await navigator.wakeLock.request('screen');document.addEventListener('visibilitychange',reWake)}}catch(e){}toast('Enregistrement démarré : gardez l\'écran allumé');renderTrkLive()}
async function reWake(){if(REC&&document.visibilityState==='visible'){try{wakeL=await navigator.wakeLock.request('screen')}catch(e){}}}
async function recStop(){REC=false;$('#trkB').textContent='Démarrer';$('#trkB').classList.add('acc');try{wakeL&&wakeL.release()}catch(e){}wakeL=null;const n=await detectPistes(todayStr());toast(n?`${n} piste${n>1?'s':''} cochée${n>1?'s':''} automatiquement`:'Enregistrement arrêté');renderTrk();renderCarnet()}
$('#trkB').onclick=()=>REC?recStop():recStart();
async function trkStats(pts){await heights();let dist=0,desc=0,asc=0,vmax=0,sk=0;
 for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];const d=Math.hypot(b[1]-a[1],b[2]-a[2])*10,dt=b[0]-a[0];if(dt<=0||dt>600)continue;dist+=d;const dz=zAt(b[1],b[2])-zAt(a[1],a[2]);if(dz<0){desc-=dz;sk+=dt}else asc+=dz}
 const win=new Array(pts.length).fill(null);
 for(let i=0,j=0;i<pts.length;i++){while(j<i&&pts[i][0]-pts[j][0]>12)j++;const dt=pts[i][0]-pts[j][0];if(dt>=6){const v=Math.hypot(pts[i][1]-pts[j][1],pts[i][2]-pts[j][2])*10/dt*3.6;if(v<130&&zAt(pts[i][1],pts[i][2])<zAt(pts[j][1],pts[j][2]))win[i]=v}}
 for(let i=0,k=0;i<pts.length;i++){if(win[i]===null)continue;if(k<=i)k=i+1;while(k<pts.length&&pts[k][0]-pts[i][0]<6)k++;if(k<pts.length&&pts[k][0]-pts[i][0]<=14&&win[k]!==null)vmax=Math.max(vmax,Math.min(win[i],win[k]))}
 return{dist,desc,asc,vmax,dur:pts.length?pts[pts.length-1][0]-pts[0][0]:0}}
async function detectPistes(day){const all=trkLoad(day);if(all.length<10)return 0;try{await heights()}catch(e){}const pts=all.filter((p,i)=>!HM||i===0||zAt(p[1],p[2])<=zAt(all[i-1][1],all[i-1][2])+1);const cell=new Set();pts.forEach(p=>{for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)cell.add(Math.floor(p[1]/2.5+dx)+','+Math.floor(p[2]/2.5+dy))});
 const nms=new Set();let n=0;PI.forEach(p=>{if(!p.n||done.has(p.id))return;let tot=0,hit=0;p.s.forEach(s=>{for(let i=2;i<s.length;i+=2){const L=Math.hypot(s[i]-s[i-2],s[i+1]-s[i-1]);const m=Math.max(1,Math.round(L/3));for(let k2=0;k2<m;k2++){const x=s[i-2]+(s[i]-s[i-2])*k2/m,y=s[i-1]+(s[i+1]-s[i-1])*k2/m;tot++;if(cell.has(Math.floor(x/2.5)+','+Math.floor(y/2.5)))hit++}}});if(tot>5&&hit/tot>=.6){done.add(p.id);DONEAT[p.id]=day;n++;nms.add((p.n||p.id)+'|'+p.c)}});
 if(n){save('tvi3.doneAt',DONEAT);persist();drawDone();renderMe();renderList()}return nms.size}
async function renderTrkLive(){const a=trkLoad(todayStr());const s=await trkStats(a);$('#trkStats').innerHTML=`<div class="stat"><b>${km(s.dist)}</b><span>parcourus</span></div><div class="stat" style="background:#111"><b>${Math.round(s.desc)} m</b><span>de descente</span></div><div class="stat" style="background:var(--r)"><b>${Math.round(s.vmax)}</b><span>km/h max</span></div>`;if(REC)showTrack(todayStr(),true)}
function trkDays(){const out=[];try{for(let i=0;i<localStorage.length;i++){const k2=localStorage.key(i);if(k2&&k2.startsWith('tvi3.trk.')&&isDay(k2.slice(9)))out.push(k2.slice(9))}}catch(e){}return out.sort().reverse()}
async function renderTrk(){if(!GEO)return;renderTrkLive()}
function showTrack(d,quiet){const a=trkLoad(d);if(!a.length)return;const seg=[];a.forEach(p=>seg.push(p[1],p[2]));$('#gTrk').innerHTML=`<path class="trk" d="${pathOf([seg])}"/>`;if(!quiet){go('vMap');let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;a.forEach(p=>{x0=Math.min(x0,p[1]);x1=Math.max(x1,p[1]);y0=Math.min(y0,p[2]);y1=Math.max(y1,p[2])});fitBox(x0,y0,x1,y1)}}
async function gpx(d){await heights();const a=trkLoad(d);const pts=a.map(p=>{const[lo,la]=unPRJ(p[1],p[2]);const hh=Math.floor(p[0]/3600),mm=Math.floor(p[0]%3600/60),ss=p[0]%60;const t=new Date(`${d}T${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}:${String(ss).padStart(2,'0')}`).toISOString();return `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}"><ele>${Math.round(zAt(p[1],p[2]))}</ele><time>${t}</time></trkpt>`}).join('\n');
 const x=`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Carte Tignes – Val d'Isère" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Ski ${d}</name><trkseg>\n${pts}\n</trkseg></trk></gpx>`;
 const f=new File([x],`ski-${d}.gpx`,{type:'application/gpx+xml'});try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Ma journée de ski'});return}}catch(e){if(e.name==='AbortError')return}
 const u=URL.createObjectURL(f);const l=document.createElement('a');l.href=u;l.download=f.name;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),5000)}

/* ================= Partage d'un point ================= */
async function shareXY(n,x,y){const[lo,la]=unPRJ(x,y);const ll=la.toFixed(5)+','+lo.toFixed(5);const apple=`https://maps.apple.com/?ll=${ll}&q=${encodeURIComponent(n)}`;
 const url=HOSTED?`${location.origin}${location.pathname}?pt=${ll}&n=${encodeURIComponent(n)}`:apple;const text=`${n} : ${ll}`;
 try{if(navigator.share){await navigator.share({title:n,text,url});return}}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(text+' '+url);toast('Lien copié')}catch(e){toast(text)}}
function readShared(){try{const q=new URLSearchParams(location.search);const pt=q.get('pt');if(!pt)return;const[la,lo]=pt.split(',').map(Number);if(!isFinite(la)||!isFinite(lo))return;const n=(q.get('n')||'Point partagé').slice(0,40);const[x,y]=PRJ(lo,la);if(x<-3000||x>5000||y<-3000||y>5000){history.replaceState(null,'',location.pathname);toast('Point reçu hors du domaine skiable');return}
 const id='sh'+Math.round(la*1e5)+'_'+Math.round(lo*1e5);if(!mine.some(m=>m.id===id)){mine.push({id,n,t:'rdv',x,y,own:1,ts:'reçu le '+new Date().toLocaleDateString('fr-FR')});persist();drawPoi();renderMe();fillPlaces()}
 history.replaceState(null,'',location.pathname);setTimeout(()=>{if(RDV_IN)return;focusOn(x,y,5);openSheet(id)},300)}catch(e){}}

/* ================= Démarrage des extras ================= */
function initExtras(){DAY=Object.assign({list:[],lunch:'',lt:'12:30',ld:60,from:'home:',dep:'09:00',snow:true},obj(load('tvi3.day',{})));
 DAY.list=arr(DAY.list).filter(id=>byId[id]).slice(0,14);if(typeof DAY.from!=='string')DAY.from='home:';if(typeof DAY.lunch!=='string')DAY.lunch='';if(!isHM(DAY.dep))DAY.dep='09:00';if(!isHM(DAY.lt))DAY.lt='12:30';DAY.ld=pick(+DAY.ld,[45,60,90],60);DAY.snow=DAY.snow!==false;
 if(GEO){$('#bGps').hidden=false;$('#gpsCard').hidden=false}

 heights().catch(()=>{});renderWx();if(HOSTED&&navigator.onLine&&(!WX||Date.now()-WX.t>3600e3))fetchWx();
 $('#wxR').onclick=()=>fetchWx(true);window.addEventListener('online',()=>{if(!WX||Date.now()-WX.t>3600e3)fetchWx()});
 rdvRead();readShared();
 if(HOSTED&&'serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').then(r=>{r.addEventListener('updatefound',()=>{const w=r.installing;w&&w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)toast('Mise à jour prête : fermez et rouvrez la carte')})})}).catch(()=>{})}}

/* ================= Guidage GPS ================= */
function startGuide(steps,opt){if(!GEO)return;gpsStart();const P=[],cum=[],sIdx=[];let L=0;
 steps.forEach((st,i)=>{for(let j=0;j<st.pts.length;j+=2){const x=st.pts[j],y=st.pts[j+1];if(P.length){const lx=P[P.length-2],ly=P[P.length-1];L+=Math.hypot(x-lx,y-ly)*10}P.push(x,y);cum.push(L);sIdx.push(i)}});
 GUIDE={steps,P,cum,sIdx,i:0,off:0,opt:opt||{},total:steps.reduce((a,s)=>a+s.sec,0)};$('#guide').classList.add('on');$('#banner').classList.remove('on');sunOff();
 if(ME)guideTick();else{$('#gTxt').textContent='Recherche de votre position…';$('#gSub').textContent='';$('#gNext').textContent=''}}
function stopGuide(){GUIDE=null;$('#guide').classList.remove('on','off')}
$('#gX').onclick=stopGuide;
const verb=s=>s.kind==='l'?(s.up?'Prenez ↑ ':'Descendez en ')+s.lab.replace(/^descente en /i,''):s.kind==='bus'?s.lab:'Skiez '+s.lab;
async function guideTick(){const g=GUIDE;if(!g||!ME)return;const P=g.P,n=P.length/2;
 // distance au SEGMENT i→i+1 du tracé (et non à ses points : une remontée de 1,5 km n'a que deux points)
 const D=i=>{const ax=P[2*i],ay=P[2*i+1];if(i>=n-1)return Math.hypot(ax-ME.x,ay-ME.y);const bx=P[2*i+2],by=P[2*i+3],vx=bx-ax,vy=by-ay,l2=vx*vx+vy*vy;const u=l2?Math.max(0,Math.min(1,((ME.x-ax)*vx+(ME.y-ay)*vy)/l2)):0;return Math.hypot(ax+u*vx-ME.x,ay+u*vy-ME.y)},tol=(70+Math.min(60,ME.acc))/10;
 // Fenêtre devant soi ; on retient le PREMIER point aussi proche que le meilleur (à 30 m près) :
 // sur une journée en boucle, le trajet repasse au même endroit et il ne faut pas sauter au passage suivant.
 let bd=1e9;const a=Math.max(0,g.i-30),b=g.off>1?n:Math.min(n,g.i+400);for(let i=a;i<b;i++)bd=Math.min(bd,D(i));
 let best=g.i;for(let i=a;i<b;i++)if(D(i)<=bd+3){best=i;break}
 // Perdu depuis plusieurs positions : on se recale sur tout le trajet, même en arrière.
 if(bd>tol&&g.off>=2){let b2=1e9,i2=-1;for(let i=0;i<n;i++){const d=D(i);if(d<b2){b2=d;i2=i}}if(b2<=tol){bd=b2;best=i2;for(let i=0;i<n;i++)if(D(i)<=b2+3){best=i;break};g.i=best}}
 const dm=bd*10;if(bd>tol){g.off++}else{g.off=0;g.i=Math.max(g.i,best)}
 if(g.off>=1){$('#guide').classList.add('off');if(g.off<2){$('#gTxt').textContent=`Hors trajet (${Math.round(dm)} m)`;$('#gSub').textContent='Rejoignez le trait orange';return}
  if(g.opt.dst&&!g.busy){g.busy=true;$('#gTxt').textContent='Hors trajet · recalcul…';const G=await graphOr();const R=G&&ME?dijkstra(G,nearK(G,ME.x,ME.y),g.opt.dst,nowMin(),g.opt.maxr||ST.lvl):null;g.busy=false;
   if(R&&GUIDE===g){const S=summarize(G,R);lastRoute={G,R,S,dst:g.opt.dst,maxr:g.opt.maxr};drawRoute(routeCoords(lastRoute));startGuide(S.steps,{...g.opt,eta:nowMin()+R.t/60});toast('Nouveau trajet calculé');return}}
  $('#gTxt').textContent=`Hors trajet (${Math.round(dm)} m)`;$('#gSub').textContent='Rejoignez le trait orange';return}
 $('#guide').classList.remove('off');const si=g.sIdx[g.i],st=g.steps[si];let endI=g.i;while(endI<n-1&&g.sIdx[endI+1]===si)endI++;
 const rem=Math.max(0,g.cum[endI]-g.cum[g.i]),toEnd=g.cum[n-1]-g.cum[g.i];
 if(toEnd<40||(g.i>=n*.7&&Math.hypot(P[2*n-2]-ME.x,P[2*n-1]-ME.y)*10<50)){$('#gTxt').textContent='Vous êtes arrivé';$('#gSub').textContent='';$('#gNext').textContent='';setTimeout(stopGuide,6000);return}
 const remSec=g.steps.slice(si+1).reduce((a,s)=>a+s.sec,0)+st.sec*Math.min(1,rem/Math.max(1,st.L||rem||1));
 $('#gIco').style.background=st.kind==='p'?CC[st.c]:st.kind==='bus'?'#6d8b74':'var(--head)';$('#gIco').textContent=st.kind==='p'?CN[st.c][0]:st.kind==='bus'?'Bus':st.up?'↑':'↓';
 $('#gTxt').textContent=verb(st);$('#gSub').textContent=`${rem<1000?Math.round(rem/10)*10+' m':km(rem)} sur cette étape · arrivée vers ${fmt(nowMin()+remSec/60)}`;
 const nx=g.steps[si+1];$('#gNext').textContent=nx?'Ensuite : '+verb(nx):'Ensuite : arrivée';
 if($('#vMap').classList.contains('on')&&Date.now()-userMoved>15000)focusOn(ME.x,ME.y,Math.max(k,5))}

/* ================= Alerte retour automatique ================= */
let retLast=0,retWarned={};
async function retTick(force){if(!GEO||!ME)return;const now=nowMin();if(!force&&Date.now()-retLast<55000)return;retLast=Date.now();
 const p=$('#retPill');if(now<11*60||now>19*60||ME.x<X0||ME.x>X0+VW||ME.y<Y0||ME.y>Y0+VH){p.hidden=true;return}
 const G=await graphOr();if(!G||!ME)return;const src=nearK(G,ME.x,ME.y),dst=placeNodes(G,'home:');if(dst.some(d=>Math.hypot(G.X[2*d]-ME.x,G.X[2*d+1]-ME.y)<30)){p.hidden=true;return}
 const D=latestDep(G,src,dst,ST.lvl);if(!D){p.hidden=true;return}
 let txt,cls='',left;
 if(D.free){txt=`Retour : ${dur(D.skiT)} à skis, sans remontée`;left=999}
 else if(D.ski!==null&&D.ski>=now){left=D.ski-now;txt=left<=1?`Retour : partez maintenant (avant ${fmt(D.ski)})`:`Retour : partir avant ${fmt(D.ski)} · ${dur(left*60)}`;cls=left<=15?'late':left<=30?'warn':''}
 else if(D.bus!==null&&D.bus>=now){left=D.bus-now;txt=`Liaison ratée : train violet, partir avant ${fmt(D.bus)}`;cls='late'}
 else{txt='Retour difficile : appelez une navette ou un taxi';cls='late';left=-1}
 p.textContent=txt;p.className='retpill '+cls;p.hidden=false;
 const day=todayStr();for(const th of[30,15]){const kk=day+th;if(left>=0&&left<=th&&!retWarned[kk]){retWarned[kk]=1;toast(`Plus que ${left} min pour repartir vers la maison`);try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}}}}
$('#retPill').onclick=()=>{extraOpt.from=null;fillPlaces();$('#rFrom').value='gps:';$('#rTo').value='home:';$('#rDep').value=fmt(nowMin());(go('vIt'),itMode('A'));routeNow()};
setInterval(()=>retTick(),60000);

/* ================= SOS ================= */
function nearestPiste(x,y){let b=null,bd=1e9;PI.forEach(p=>p.s.forEach(s=>{for(let i=0;i<s.length;i+=2){const d=Math.hypot(s[i]-x,s[i+1]-y);if(d<bd){bd=d;b=p}}}));return{p:b,d:bd*10}}
function nearestLift(x,y){let b=null,bd=1e9;LI.forEach(l=>{if(l.t==='Tapis'||l.hide)return;for(let i=0;i<l.s.length;i+=2){const d=Math.hypot(l.s[i]-x,l.s[i+1]-y);if(d<bd){bd=d;b=l}}});return{l:b,d:bd*10}}
const dms=(v,p,n)=>{const a=Math.abs(v),d=Math.floor(a),m=Math.floor((a-d)*60),s=((a-d)*60-m)*60;return `${d}°${String(m).padStart(2,'0')}′${s.toFixed(1).padStart(4,'0')}″ ${v>=0?p:n}`};
async function renderSos(){const o=$('#sosPos');
 if(!GEO){o.innerHTML='<p>Dans la version installée sur votre site, votre position GPS, la piste la plus proche et un bouton SMS s\'affichent ici. Sinon, repérez le nom de la piste et le numéro de la balise la plus proche.</p>';return}
 if(!ME&&GPS_DENIED){o.innerHTML='<p>La localisation est refusée pour ce site. Donnez aux secours le nom de la piste et le numéro de la balise la plus proche, ou autorisez la position (Réglages › Safari › Position) puis touchez Réessayer.</p><button class="btn ghost" id="sosRetry">Réessayer</button>';$('#sosRetry').onclick=()=>{GPS_DENIED=false;renderSos()};return}
 if(!ME){gpsStart();o.innerHTML='<p>Recherche de votre position… Si rien ne s\'affiche, vérifiez que la localisation est autorisée pour Safari.</p>';setTimeout(()=>{if($('#vSos').classList.contains('on'))renderSos()},4000);return}
 await heights();const[lo,la]=unPRJ(ME.x,ME.y);const np=nearestPiste(ME.x,ME.y),nl=nearestLift(ME.x,ME.y);const z=Math.round(zAt(ME.x,ME.y));
 const secs=PO.filter(o=>o.t==='serv'&&o.sv.includes('sec')).map(o=>({o,d:Math.hypot(o.x-ME.x,o.y-ME.y)*10})).sort((a,b)=>a.d-b.d);const ps=secs[0];
 const pz=np.p&&np.d<150?`${np.p.n||'piste '+CN[np.p.c].toLowerCase()+' sans nom'} (${CN[np.p.c].toLowerCase()}) à ${Math.round(np.d)} m`:'hors piste';
 const msg=`URGENCE ski. Position : ${la.toFixed(5)}, ${lo.toFixed(5)} (±${Math.round(ME.acc)} m), altitude ≈ ${z} m. Près de : ${pz}${nl.l?', remontée '+nl.l.n+' à '+Math.round(nl.d)+' m':''}. Domaine Tignes – Val d'Isère. https://maps.apple.com/?ll=${la.toFixed(5)},${lo.toFixed(5)}`;
 o.innerHTML=`<p style="font-size:18px;margin:4px 0"><b>${la.toFixed(5)}, ${lo.toFixed(5)}</b><br><span class="small">${dms(la,'N','S')} · ${dms(lo,'E','O')} · précision ± ${Math.round(ME.acc)} m</span></p>
 <p>Altitude ≈ <b>${z} m</b><br>Piste : <b>${esc(pz)}</b>${nl.l?`<br>Remontée la plus proche : <b>${esc(nl.l.n)}</b> à ${Math.round(nl.d)} m`:''}${ps?`<br>Poste de secours le plus proche : <b>${esc(ps.o.n)}</b> à ${km(ps.d)}`:''}</p>
 <div class="row"><a class="btn acc" href="sms:${/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)?'&':'?'}body=${encodeURIComponent(msg)}" style="display:inline-flex;align-items:center;text-decoration:none">Envoyer par SMS</a><button class="btn ghost" id="sosShare">Partager</button><button class="btn ghost" id="sosRef">Actualiser</button></div>
 <p class="small">Regardez aussi le numéro sur la balise de piste la plus proche : c'est ce que les secours demandent en premier.</p>`;
 $('#sosShare').onclick=async()=>{try{if(navigator.share){await navigator.share({text:msg});return}}catch(e){if(e.name==='AbortError')return}try{await navigator.clipboard.writeText(msg);toast('Message copié')}catch(e){}};$('#sosRef').onclick=renderSos}

/* ================= Carnet & défis ================= */
const sideOf=p=>{const[x]=midOf(p.s);return x>770?'val':'tig'};
async function dayStats(){const days={};Object.entries(DONEAT).forEach(([id,d])=>{const p=byId[id];if(!p)return;(days[d]=days[d]||{p:[],trk:null}).p.push(p)});
 for(const d of trkDays()){(days[d]=days[d]||{p:[],trk:null}).trk=await trkStats(trkLoad(d));days[d].first=(trkLoad(d)[0]||[0])[0];days[d].last=(trkLoad(d).slice(-1)[0]||[0])[0]}
 // une piste découpée en tronçons de même nom compte une fois (après les journées GPS, qui peuvent n'avoir aucune piste cochée)
 Object.values(days).forEach(D=>{const seen=new Set();D.u=D.p.filter(p=>{const k2=(p.n||p.id)+'|'+p.c;if(seen.has(k2))return false;seen.add(k2);return true})});
 return days}
async function renderCarnet(){const days=await dayStats();const ks=Object.keys(days).sort();
 const tot={n:0,dz:0,km:0,vmax:0};let best=null;
 const rows=ks.map(d=>{const D=days[d];const dz=D.p.reduce((a,p)=>a+p.dz,0);const dd=Math.max(dz,D.trk?D.trk.desc:0);tot.n+=D.u.length;tot.dz+=dd;tot.km+=D.trk?D.trk.dist:D.p.reduce((a,p)=>a+p.L,0);if(D.trk)tot.vmax=Math.max(tot.vmax,D.trk.vmax);if(!best||dd>best.dd)best={d,dd};
  return `<div class="card" style="padding:10px 12px"><b>${new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'})}</b><div class="small">${D.u.length} piste${D.u.length>1?'s':''} · ${(dd/1000).toFixed(1).replace('.',',')} km de dénivelé${D.trk?` · ${km(D.trk.dist)} parcourus · max ${Math.round(D.trk.vmax)} km/h${D.trk.dur?' · '+dur(D.trk.dur):''}`:''}</div><div class="chips" style="margin-top:6px">${D.u.slice(0,14).map(p=>`<span class="chip" style="height:28px;font-size:13px" data-act="show" data-id="${esc(p.id)}"><i style="background:${CC[p.c]}"></i>${esc(p.n||'sans nom')}</span>`).join('')}${D.u.length>14?`<span class="small">+${D.u.length-14}</span>`:''}</div>${D.trk&&D.trk.dist>0||trkHas(d)?`<div class="row" style="margin-top:8px"><button class="btn ghost" style="min-height:40px;padding:0 12px" data-act="trkview" data-id="${d}">Voir la trace</button><button class="btn ghost" style="min-height:40px;padding:0 12px" data-act="trkgpx" data-id="${d}">GPX</button><button class="btn ghost" style="min-height:40px;padding:0 12px" data-act="trkdel" data-id="${d}" aria-label="Supprimer la trace">Supprimer la trace</button></div>`:''}</div>`}).reverse();
 $('#carnet').innerHTML=ks.length?`<div class="stats"><div class="stat"><b>${ks.length}</b><span>jour${ks.length>1?'s':''} de ski</span></div><div class="stat" style="background:#111"><b>${(tot.dz/1000).toFixed(1).replace('.',',')} km</b><span>de dénivelé</span></div><div class="stat" style="background:var(--r)"><b>${tot.vmax?Math.round(tot.vmax):'—'}</b><span>km/h record</span></div></div>${best?`<p class="small">Meilleure journée : ${new Date(best.d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric'})}, ${(best.dd/1000).toFixed(1).replace('.',',')} km de dénivelé.</p>`:''}${rows.join('')}<button class="btn acc" id="shareOpen" style="width:100%;margin-top:4px">Partager mon séjour</button>`:'<p class="small">Cochez vos pistes ou enregistrez vos journées au GPS : le carnet se remplit tout seul.</p>';
 BILAN=()=>`Mon ski à Tignes – Val d'Isère : ${ks.length} jours, ${done.size} pistes, ${(tot.dz/1000).toFixed(1).replace('.',',')} km de dénivelé${tot.vmax?', record '+Math.round(tot.vmax)+' km/h':''}. Badges : ${BADGES_OK.join(', ')||'aucun'}.`;
 renderBadges(days)}
let BADGES_OK=[],BILAN=null;
const trkHas=d=>{try{return localStorage.getItem('tvi3.trk.'+d)!==null}catch(e){return false}};
document.addEventListener('click',e=>{if(e.target.closest('#shareOpen')){$('#dlgShare').classList.add('on');return}if(e.target.closest('#dlgShare button'))$('#dlgShare').classList.remove('on')});
$('#shareBilan').onclick=async()=>{if(!BILAN)return;const t=BILAN();try{if(navigator.share){await navigator.share({text:t});return}}catch(e){if(e.name==='AbortError')return}try{await navigator.clipboard.writeText(t);toast('Bilan copié')}catch(e){toast(t)}};
function renderBadges(days){const has=n=>PI.some(p=>key(p.n)===n&&done.has(p.id));const named=PI.filter(p=>p.n);const dn=named.filter(p=>done.has(p.id));
 const bl=s=>named.filter(p=>p.c==='n'&&sideOf(p)===s);const cnt=a=>a.filter(p=>done.has(p.id)).length;
 const dv=Object.values(days);const maxD=Math.max(0,...dv.map(D=>Math.max(D.p.reduce((a,p)=>a+p.dz,0),D.trk?D.trk.desc:0)));const vmax=Math.max(0,...dv.map(D=>D.trk?D.trk.vmax:0));
 const both=dv.some(D=>D.p.some(p=>sideOf(p)==='val')&&D.p.some(p=>sideOf(p)==='tig'));const early=dv.some(D=>D.trk&&D.first&&D.first<9*3600);const late=dv.some(D=>D.trk&&D.last>=16.5*3600);
 const B=[['La Face','Face de Bellevarde, piste olympique',has('face de bellevarde')],['La Sache','La plus longue noire du domaine',has('sache')],['La Leisse','Naturide du glacier',has('leisse')],['La Forêt','Les bosses dans les arbres du Fornet',has('foret')],
  ['Glacier','Une piste qui part au-dessus de 3300 m',dn.some(p=>p.top>=3300)],['Deux stations','Tignes et Val d\'Isère le même jour',both],
  ['Noires de Val','Toutes les noires côté Val d\'Isère',cnt(bl('val')),bl('val').length],['Noires de Tignes','Toutes les noires côté Tignes',cnt(bl('tig')),bl('tig').length],
  ['20 rouges','20 rouges différentes',Math.min(20,dn.filter(p=>p.c==='r').length),20],['50 pistes','50 pistes différentes',Math.min(50,dn.length),50],
  ['5 000 m','5 000 m de dénivelé en une journée',Math.min(5000,Math.round(maxD)),5000],['80 km/h','Une pointe à 80 km/h (GPS)',Math.min(80,Math.round(vmax)),80],
  ['Lève-tôt','Sur les skis avant 9 h (GPS)',early],['Dernière benne','Encore sur les pistes à 16 h 30 (GPS)',late]];
 BADGES_OK=[];$('#badges').innerHTML=B.map(([n,d,v,max])=>{const ok=max?v>=max:!!v;if(ok)BADGES_OK.push(n);return `<div class="bdg ${ok?'ok':''}"><b>${ok?'★ ':''}${esc(n)}</b><small>${esc(d)}</small>${max?`<div class="t"><i style="width:${Math.min(100,v/max*100)}%"></i></div><small>${v} / ${max}</small>`:''}</div>`}).join('');
 $('#bdgN').textContent=`(${BADGES_OK.length}/${B.length})`}

/* ================= Liste d'affaires, mode éco ================= */
const PACK=['Casque','Masque et lunettes de soleil','Crème solaire indice 50 et stick lèvres','Gants + sous-gants','Sous-couches et polaire','Tour de cou / cagoule','Forfaits','Batterie externe et câble','Carte vitale et assurance ski (secours sur piste payants)','Petit sac à dos, gourde, en-cas','Pièce d\'identité, carte bancaire','DVA, pelle, sonde (hors-piste uniquement)'];
function renderPack(){const P=obj(load('tvi3.pack',{}));$('#pack').innerHTML=PACK.map((t,i)=>`<label class="chk" style="margin:4px 0;font-weight:500"><input type="checkbox" data-pk="${i}" ${P[i]?'checked':''}> ${esc(t)}</label>`).join('')+'<button class="btn ghost" id="packR" style="margin-top:6px">Tout décocher</button>';
 $('#pack').onchange=e=>{const i=e.target.dataset.pk;if(i===undefined)return;const P2=obj(load('tvi3.pack',{}));P2[i]=e.target.checked;save('tvi3.pack',P2)};$('#packR').onclick=()=>{save('tvi3.pack',{});renderPack()}}
function applyEco(){const on=!!ST.eco;if(on)document.documentElement.dataset.theme='dark';else if(document.documentElement.dataset.theme==='dark'&&ECO_SET)delete document.documentElement.dataset.theme;ECO_SET=on;$('#b3d').hidden=on;$('#sEco').checked=on;if(on&&bgMode!=='aucun'){$('#gHi2')&&($('#gHi2').innerHTML='');hLoaded.clear()}
 if(watchId!==null){navigator.geolocation.clearWatch(watchId);watchId=null;gpsStart()}}
let ECO_SET=false;
$('#sGlove').onchange=e=>{ST.glove=e.target.checked;save('tvi3.set',ST);applyGlove()};
$('#sEco').onchange=e=>{ST.eco=e.target.checked;save('tvi3.set',ST);applyEco();toast(ST.eco?'Mode économie activé':'Mode économie désactivé')};
function initExtras2(){DONEAT=obj(load('tvi3.doneAt',{}));for(const k2 in DONEAT)if(!isDay(DONEAT[k2]))delete DONEAT[k2];renderPack();applyEco()}

/* ================= Onglets ================= */
function go(v){const wide=WIDE.matches;if(PANELS.includes(v))PANEL=v;const pv=wide&&v==='vMap'?PANEL:v;
 document.querySelectorAll('.view').forEach(s=>s.classList.toggle('on',s.id===pv||(wide&&s.id==='vMap')));document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===pv));if(!wide||v==='vMap')closeSheet();$('#lay').classList.remove('on');
 if(v!=='vMap'&&!wide){pickMode=null;$('#pickhint').classList.remove('on')}if((v==='vMap'||wide)&&X0!==undefined)apply();if(pv==='vToday'&&PI.length)renderToday();if(pv==='vMe'&&PI.length){renderTrk();renderCarnet();renderPack()}if(pv==='vSos'&&PI.length)renderSos();if(pv==='vList'&&PI.length&&nearCat)renderNear();if(pv==='vMe'&&PI.length)renderPlan();if(pv!=='vMap'&&v!=='vMap'){const el=$('#'+pv);if(el)el.scrollTop=0}}
document.querySelector('#tabs').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(b)go(b.dataset.v)});
$('#sosBtn').onclick=()=>go('vSos');
document.querySelector('.secnav').addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;e.preventDefault();const t=document.querySelector(a.getAttribute('href'));if(t)t.scrollIntoView({behavior:'smooth',block:'start'})});$('#sosBack').onclick=()=>go('vMap');
$('#srchBtn').onclick=()=>{go('vList');$('.nearbox').hidden=!!$('#q').value.trim()};$('#srchBack').onclick=()=>go('vMap');

/* ================= Aujourd'hui + grand écran ================= */
function focusSheet(x,y){focusOn(x,y);if(!WIDE.matches){ty-=svg.clientHeight*.24*unit();apply()}}
const tdCard=(t,b,id,fold)=>fold?`<details class="card fold"${id?` id="${id}"`:''}><summary><h3>${t}</h3></summary>${b}</details>`:`<div class="card"${id?` id="${id}"`:''}><h3>${t}</h3>${b}</div>`;
const dDiff=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
function tdHead(){const t=todayStr();const lbl=new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
 const before=dDiff(t,STAY.from),day=dDiff(STAY.from,t)+1,len=dDiff(STAY.from,STAY.to)+1;
 const sub=before>1?`J-${before} avant le séjour. La veille du départ, ouvrez la carte une fois en wifi pour la dernière version.`:before===1?'Départ demain : ouvrez la carte en wifi ce soir pour tout mettre à jour.':day<=len?`Jour ${day} sur ${len} du séjour.`:'Séjour terminé : le carnet reste dans « Séjour ».';
 return `<p class="tdate">${esc(lbl)}</p><h2>Aujourd'hui</h2><p class="lead">${sub}</p>`}
function tdWx(fold){if(!HOSTED)return '';
 if(!WX)return tdCard('Météo','<p class="small">Pas encore de météo : connectez-vous au réseau.</p><button class="btn ghost" data-tact="wx">Actualiser</button>','',fold);
 if(!wxCovers())return tdCard('Météo',wxTooOld()+'<button class="btn ghost" data-tact="wx">Actualiser</button>','',fold);
 const m=Math.min(Math.max(nowMin(),480),1080),age=Math.round((Date.now()-WX.t)/60000);
 const rows=WXP.map((p,i)=>{const T=wxVal(i,'temperature_2m',m),C=wxVal(i,'weather_code',m),G=wxVal(i,'wind_gusts_10m',m);
  return `<div class="tdwx"><span>${esc(p[0])}</span><b>${T===null?'—':Math.round(T)+'°'}</b><small>${T===null?'pas de données':WMO(C)+' · rafales '+Math.round(G)+' km/h'}</small></div>`}).join('');
 const al=wxAlerts().map(a=>`<div class="warn">${esc(a)}</div>`).join('');
 return tdCard(`Météo à ${fmt(m)}`,rows+al+`${freshLine(WX.t,180,'Prévision Open-Meteo')}<p class="small" style="margin:2px 0 0"><a href="#" data-tact="cond" style="color:inherit">Détail par altitude, heure par heure</a></p>`,'',fold)}
function tdBest(fold){const m=Math.min(Math.max(nowMin(),540),1020);
 const L=bestAt(m,3).map(({p,o,s})=>`<div class="item"><div class="nm" data-act="cshow" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${snowBadge(o)} · ${s>.5?'soleil':'ombre'} · ${ASP(p.asp)} · ${p.alt} m</small></div><button class="tg" aria-label="Ajouter à ma journée" data-act="dayrm" data-id="${esc(p.id)}">${DAY.list.includes(p.id)?'✓':'+'}</button></div>`).join('');
 return tdCard(`Où skier à ${fmt(m)} ?`,`<p>Les meilleures pistes de votre niveau selon le soleil et la neige (estimation).</p>${L}<div class="row" style="margin-top:10px"><button class="btn" data-tact="sun">Voir le soleil sur la carte</button><button class="btn ghost" data-tact="cond">Plan soleil du jour</button></div>`,'',fold)}
function tdDead(fold){const home=(VILLAGES.find(v=>v[0]===ST.home)||VILLAGES[0])[1],m=nowMin(),last=m>=840&&m<=toMin(ST.close)+10;
 let from='';if(!ME){const o=[...$('#rFrom').options].filter(x=>x.value&&x.value!=='gps:'&&x.value!=='home:');const cur=o.some(x=>x.value===tdFromV)?tdFromV:(o.find(x=>x.value.startsWith('lt:'))||o.find(x=>!x.value.startsWith('v:'))||o[0]||{}).value;tdFromV=cur;
  from=`<label for="tdFrom">Depuis</label><select id="tdFrom">${o.map(x=>`<option value="${esc(x.value)}"${x.value===cur?' selected':''}>${esc(x.textContent)}</option>`).join('')}</select>${GEO?'<button class="btn ghost" data-tact="gps" style="margin-top:8px">Utiliser ma position</button>':''}`}
 return tdCard('Rentrer à la maison',`<p class="small" style="margin-top:0">Vers <b>${esc(home)}</b> : dernières liaisons vers ${esc(ST.link)}, autres remontées vers ${esc(ST.close)} (à vérifier sur place, réglables dans « Séjour »).</p>${from}<div id="tdDead"><div id="tdDeadR">${ME?'<p class="small">Calcul…</p>':''}</div></div>${last?`<h4 class="sub">Dernière descente idéale</h4><div id="tdLast">${ME?'<p class="small">Calcul…</p>':'<p class="small">La plus belle descente qui finit à la maison : elle se calcule depuis votre position GPS.</p>'}</div>`:''}`,'tdHome',fold)}
let tdFromV='';
document.addEventListener('change',e=>{if(e.target&&e.target.id==='tdFrom'){tdFromV=e.target.value;homeDeadline()}});
async function tdDeadCalc(){if(!ME){homeDeadline();return}const o=$('#tdDeadR');if(!o)return;const f=$('#tdFrom');if(f){f.previousElementSibling.remove();if(f.nextElementSibling&&f.nextElementSibling.dataset.tact==='gps')f.nextElementSibling.remove();f.remove()}const G=await graphOr();if(!G||!ME||!$('#tdDeadR'))return;const src=placeNodes(G,'gps:'),dst=placeNodes(G,'home:');if(!src.length)return;
 if(src.some(s=>dst.includes(s))){o.innerHTML='<p>Vous êtes déjà à la maison.</p>';return}
 const D=latestDep(G,src,dst,ST.lvl);if(!D){o.innerHTML='<div class="warn">Pas de trajet vers la maison à votre niveau depuis votre position.</div>';return}
 const left=D.ski!==null?D.ski-nowMin():null;
 o.innerHTML=D.free?`<div class="res"><div class="big">Retour à skis</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">Environ ${dur(D.skiT)}, sans remontée à prendre.</div></div>`:D.ski!==null?`<div class="res" style="background:${left!==null&&left<30?'var(--r)':'var(--head)'}"><div class="big">Partir avant ${fmt(D.ski)}</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">Depuis votre position, trajet ${dur(D.skiT)}${left>0&&left<600?' · il reste '+dur(left*60):left!==null&&left<=0?' · liaison probablement ratée':''}.</div></div>`+(D.bus!==null&&D.bus>D.ski+10?`<div class="warn">Plan B : train violet gratuit, partir au plus tard à ${fmt(D.bus)}.</div>`:''):D.bus!==null?`<div class="warn">Liaison à skis fermée : train violet gratuit, partir au plus tard à ${fmt(D.bus)}.</div>`:''}
function tdIdeaPick(){const ok=IT.filter(t=>t.lvl==='r'||ST.lvl>=3);const windy=WX&&wxAlerts().some(a=>a.startsWith('Rafales'));
 let pool=windy?ok.filter(t=>!/Glacier|Iseran/.test(t.n)):ok;if(!pool.length)pool=ok;return{t:pool[((dDiff('2026-01-01',todayStr())%pool.length)+pool.length)%pool.length],windy}}
const itUl=t=>`<ul class="itp">${itP(t).map(p=>`<li><span class="dot" style="background:${CC[p.c]}"></span><b>${esc(p.n)}</b> <small>${CN[p.c]} · ${p.dz} m D-</small> ${done.has(p.id)?'✓':''}</li>`).join('')}</ul>`;
function tdProg(fold){const d=todayStr(),P=stayDays().includes(d)&&makePlan()[d];
 if(P){const t=P.S.it&&IT.find(x=>x.id===P.S.it),ok=t&&ST.lvl>=2&&(t.lvl==='r'||ST.lvl>=3);
  return tdCard('Programme du jour',`<p style="color:var(--ink);font-weight:600;margin-bottom:4px">${esc(P.S.n)}</p><p class="small" style="margin-top:0">${P.manual?'Votre choix.':esc(secWhy(P.S,P.w))}</p>${ok?`<p class="small" style="margin:6px 0 0">Idée : ${esc(t.n)}</p>${itUl(t)}`:''}<div class="row"><button class="btn acc" data-tact="planday" data-id="${P.S.id}">${ok?'Calculer cette journée':'Préparer la journée'}</button><button class="btn ghost" data-tact="plansee">Toute la semaine</button></div>`,'tdProg',fold)}
 if(ST.lvl<2)return tdCard('Programme du jour','<p>Laissez l\'appli choisir des pistes de votre niveau selon le soleil et la neige.</p><button class="btn acc" data-tact="sugg" style="width:100%">Me proposer une journée</button>','tdProg',fold);
 const{t,windy}=tdIdeaPick();
 return tdCard('Programme du jour',`<p style="color:var(--ink);font-weight:600;margin-bottom:4px">Idée : ${esc(t.n)}</p><p class="small" style="margin-top:0">${esc(t.d)}${windy?' Choisie à l\'abri du vent.':''}</p>${itUl(t)}<div class="row"><button class="btn acc" data-act="it" data-id="${t.id}">Calculer cette journée</button><button class="btn ghost" data-tact="sugg">Autre chose</button></div>`,'tdProg',fold)}
function tdResume(){const t=todayStr(),last=dDiff(STAY.to,t);if(last<0||last===0&&nowMin()<900)return '';if(!Object.keys(DONEAT).length&&!trkDays().length)return '';
 return tdCard(last===0?'Dernier jour : votre résumé':'Votre résumé du séjour','<p>Une image avec la carte de vos traces, le dénivelé de chaque jour, vos records et vos défis, prête à envoyer.</p><button class="btn acc" data-tact="resume" style="width:100%">Créer l\'image du séjour</button>')}
function tdMine(fold){const t=todayStr(),nd=Object.values(DONEAT).filter(d=>d===t).length,nl=DAY.list.length;
 return tdCard('Ma journée',`<div class="stats" style="margin:4px 0 10px"><div class="stat"><b>${nd}</b><span>piste${nd>1?'s':''} faite${nd>1?'s':''} aujourd'hui</span></div><div class="stat" style="background:var(--acc);color:#111"><b>${nl}</b><span>piste${nl>1?'s':''} prévue${nl>1?'s':''}</span></div><button class="stat" style="background:#c0392b;border:0;text-align:left" data-tact="sos"><b>SOS</b><span>urgence</span></button></div><div class="row"><button class="btn ghost" data-tact="near">Le plus proche</button><button class="btn ghost" data-tact="day" style="flex:1">${nl?'Optimiser ma journée':'Préparer ma journée'}</button>${findMy()}</div>`,'',fold)}
// Les cartes du moment d'abord et ouvertes ; les autres repliées en dessous
function tdSlot(m=nowMin()){const cl=toMin(ST.close)||1020;return m<660?'am':m<840?'day':m<=cl+10?'pm':'eve'}
const TD_ORDER={am:[['prog','wx','mine'],['best','home','tom']],day:[['best','wx','mine'],['prog','home','tom']],pm:[['home','best','mine'],['wx','prog','tom']],eve:[['tom','mine'],['wx','prog','home','best']]};
function renderToday(){const F={prog:tdProg,wx:tdWx,best:tdBest,home:tdDead,mine:tdMine,tom:tdTomorrow},[op,fo]=TD_ORDER[tdSlot()];
 $('#tdOut').innerHTML=tdHead()+tdRdv()+tdInstall()+tdResume()+op.map(k=>F[k](false)).join('')+(fo.length?'<p class="small tdlater">Plus tard ou plus tôt dans la journée</p>':'')+fo.map(k=>F[k](true)).join('');tdDeadCalc();rdvCalc();tdLastCalc()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-tact]');if(!b)return;e.preventDefault();const a=b.dataset.tact;
 if(a==='rdv'){rdvOpen(b.dataset.id);return}if(a.startsWith('rdv')){rdvAct(a);return}if(a==='neargo'){nearGo(b.dataset.id);return}if(a==='near'){nearCat='wc';$('#q').value='';go('vList');renderList();return}if(a==='lastshow'){lastShow();return}if(a==='planday'){planDay(b.dataset.id);return}if(a==='plansee'){go('vMe');setTimeout(()=>{const g=$('#sPlan');if(g)g.scrollIntoView({block:'start'})},60);return}
 if(a==='instok'){save('tvi3.instOk',true);renderToday();return}
 if(a==='wx')fetchWx(true);else if(a==='cond')openMore();else if(a==='sos')go('vSos');
 else if(a==='sun'){go('vMap');sunOn(Math.min(Math.max(nowMin(),540),1020))}
 else if(a==='day'){go('vIt');itMode('J')}
 else if(a==='sugg'){go('vIt');itMode('J');$('#dSugg').click();optimizeDay()}
 else if(a==='gps'){if(watchId===null)gpsStart();b.disabled=true;b.textContent='Recherche de votre position…';let n=0;const iv=setInterval(()=>{if(ME||++n>30){clearInterval(iv);if(ME){tdDeadCalc();rdvCalc();tdLastCalc()}else{b.disabled=false;b.textContent='Position introuvable, réessayer'}}},1000)}});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const d=document.querySelector('.dlg.on');if(d){d.classList.remove('on');return}if($('#lay').classList.contains('on')){$('#lay').classList.remove('on');return}if($('#sheet').classList.contains('on'))closeSheet()});
function initToday(){applyGlove();$('#nearTabs').onclick=e=>{const b=e.target.closest('button[data-c]');if(!b)return;nearCat=nearCat===b.dataset.c?null:b.dataset.c;renderNear()};graphOr().then(G=>{if(G&&$('#vToday').classList.contains('on'))renderToday()});WIDE.addEventListener('change',()=>go(WIDE.matches?'vMap':PANEL));
 const t=todayStr(),first=load('tvi3.todaySeen','')!==t;save('tvi3.todaySeen',t);
 netBadge();if(RDV_IN&&rdvLive())toast(`Rendez-vous reçu : ${RDV.n}, ${dayLbl(RDV.d)} à ${RDV.t}`);
 if(WIDE.matches)go('vMap');else if(first||RDV_IN)go('vToday')}

/* ================= Rendez-vous à deux ================= */
const rdvOK=r=>!!r&&typeof r.id==='string'&&isFinite(r.x)&&isFinite(r.y)&&isHM(r.t)&&isDay(r.d)&&typeof r.n==='string';
let RDV=load('tvi3.rdv',null),rdvPend=null;if(!rdvOK(RDV))RDV=null;
const tomorrowStr=()=>{const d=new Date(Date.now()+864e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const rdvLive=()=>RDV&&(RDV.d>todayStr()||RDV.d===todayStr()&&toMin(RDV.t)+60>nowMin());
const dayLbl=d=>d===todayStr()?'aujourd\'hui':d===tomorrowStr()?'demain':new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
function rdvOpen(id){const it=id==='me'?(ME&&{n:'Ma position',x:ME.x,y:ME.y}):findItem(id);if(!it)return;const[x,y]=id==='me'?[it.x,it.y]:centerOf(it);rdvPend={id:id==='me'?'sh'+Math.round(x)+'_'+Math.round(y):id,x,y};$('#rdvOn').checked=false;rdvWhenUI();
 const m=nowMin();const t=m<600?750:Math.min(Math.ceil((m+40)/15)*15,1020);
 $('#rdvName').value=(it.n||'Point de rendez-vous').slice(0,40);$('#rdvT').value=fmt(t);$('#rdvD').value=todayStr();$('#dlgRdv').classList.add('on')}
function rdvWhenUI(){const on=$('#rdvOn').checked;$('#rdvWhen').hidden=!on;$('#rdvGo').textContent=on?'Enregistrer et envoyer':'Envoyer le lieu'}
$('#rdvOn').onchange=()=>{rdvWhenUI();if($('#rdvOn').checked)$('#rdvT').focus()};
function rdvLink(r){const[lo,la]=unPRJ(r.x,r.y);return `${location.origin}${location.pathname}?pt=${la.toFixed(5)},${lo.toFixed(5)}&n=${encodeURIComponent(r.n)}&rdv=${r.t}&d=${r.d}`}
async function rdvShare(r){const text=`Rendez-vous ${dayLbl(r.d)} à ${r.t.replace(':','h')} : ${r.n}`,url=rdvLink(r);
 try{if(navigator.share){await navigator.share({title:'Rendez-vous ski',text,url});return}}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(text+'\n'+url);toast('Lien du rendez-vous copié')}catch(e){toast(text)}}
$('#fRdv').addEventListener('submit',e=>{e.preventDefault();if(!rdvPend)return;if(!$('#rdvOn').checked){const n=$('#rdvName').value.trim()||'Point';$('#dlgRdv').classList.remove('on');shareXY(n,rdvPend.x,rdvPend.y);return}const t=$('#rdvT').value,d=isDay($('#rdvD').value)?$('#rdvD').value:todayStr();if(!isHM(t)){toast('Choisissez une heure');return}
 RDV={id:rdvPend.id,n:$('#rdvName').value.trim()||'Rendez-vous',x:rdvPend.x,y:rdvPend.y,t,d};save('tvi3.rdv',RDV);$('#dlgRdv').classList.remove('on');closeSheet();
 toast(`Rendez-vous ${dayLbl(d)} à ${t}`);rdvShare(RDV);if($('#vToday').classList.contains('on'))renderToday()});
$('#rdvCancel').onclick=()=>$('#dlgRdv').classList.remove('on');
function rdvRead(){try{const q=new URLSearchParams(location.search);const pt=q.get('pt'),t=q.get('rdv'),d=q.get('d');if(!pt||!isHM(t)||!isDay(d))return;
 const[la,lo]=pt.split(',').map(Number);if(!isFinite(la)||!isFinite(lo))return;const[x,y]=PRJ(lo,la);
 if(x<-3000||x>5000||y<-3000||y>5000)return;RDV={id:'sh'+Math.round(la*1e5)+'_'+Math.round(lo*1e5),n:(q.get('n')||'Rendez-vous').slice(0,40),x,y,t,d};save('tvi3.rdv',RDV);RDV_IN=true}catch(e){}}
let RDV_IN=false;
async function rdvCalc(){const o=$('#tdRdv');if(!o||!rdvLive()||RDV.d!==todayStr())return;const T=toMin(RDV.t);
 if(!ME){o.innerHTML=GEO?'<button class="btn ghost" data-tact="gps">Quand partir ? (ma position)</button>':'';return}
 const G=await graphOr();if(!G||!ME||!RDV)return;const src=placeNodes(G,'gps:'),dst=placeNodes(G,'xy:'+RDV.x+','+RDV.y);if(!src.length||!dst.length)return;
 if(src.some(s=>dst.includes(s))||Math.hypot(ME.x-RDV.x,ME.y-RDV.y)<15){o.innerHTML='<p><b>Vous y êtes.</b></p>';return}
 const ok=m=>{const R=dijkstra(G,src,dst,m,ST.lvl);return R&&m+R.t/60<=T};const now=nowMin();
 if(!ok(now)){const R=dijkstra(G,src,dst,now,ST.lvl);o.innerHTML=`<div class="warn">${R?`En partant maintenant, arrivée vers ${fmt(now+R.t/60)} : prévenez l'autre.`:'Pas de trajet à votre niveau depuis votre position.'}</div>`;return}
 let lo=now,hi=T;while(hi-lo>2){const m=(lo+hi)>>1;ok(m)?lo=m:hi=m}const R=dijkstra(G,src,dst,lo,ST.lvl),left=lo-5-now;
 o.innerHTML=`<div class="res" style="background:${left<10?'var(--r)':'var(--head)'}"><div class="big">${left<=0?'Partez maintenant':'Partir avant '+fmt(lo-5)}</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">Trajet ${dur(R.t)} depuis votre position, marge de 5 min comprise${left>0?' · il reste '+dur(left*60):''}.</div></div>`}
function tdRdv(){if(!rdvLive())return '';const today=RDV.d===todayStr(),left=toMin(RDV.t)-nowMin();
 return `<div class="card rdvc"><h3>Rendez-vous ${dayLbl(RDV.d)} à ${esc(RDV.t)}</h3><p style="color:var(--ink);font-weight:600;margin-bottom:4px">${esc(RDV.n)}</p>${today&&left>0?`<p class="small" style="margin-top:0">dans ${dur(left*60)}</p>`:''}<div id="tdRdv"></div><div class="row" style="margin-top:8px"><button class="btn acc" data-tact="rdvgo">Itinéraire</button><button class="btn ghost" data-tact="rdvmap">Sur la carte</button><button class="btn ghost" data-tact="rdvsh">Renvoyer</button>${findMy()}</div><button class="rdvx" data-tact="rdvdel" aria-label="Supprimer le rendez-vous">✕</button></div>`}
function rdvAct(a){if(!RDV)return;
 if(a==='rdvsh')rdvShare(RDV);
 else if(a==='rdvdel'){RDV=null;save('tvi3.rdv',null);renderToday()}
 else if(a==='rdvmap'){go('vMap');focusOn(RDV.x,RDV.y,5);if(findItem(RDV.id))openSheet(RDV.id)}
 else if(a==='rdvgo'){const it=findItem(RDV.id);if(it)setPlaceFromItem('to',RDV.id);else{extraOpt.to=['xy:'+RDV.x+','+RDV.y,RDV.n];fillPlaces();$('#rTo').value='xy:'+RDV.x+','+RDV.y}if(ME)$('#rFrom').value='gps:';$('#rDep').value=fmt(depDefault());go('vIt');itMode('A');routeNow()}}

/* ================= Demain ================= */
function tdTomorrow(fold){if(!WX)return '';const d=tomorrowStr(),v=(k,h)=>wxVal(1,k,h*60,d);if(v('temperature_2m',9)===null)return '';
 let sn=0,night=0;for(let h=0;h<24;h++){const s=v('snowfall',h)||0;sn+=s;if(h<8)night+=s}for(let h=18;h<24;h++)night+=wxVal(1,'snowfall',h*60)||0;
 const cl=[9,10,11,12,13,14,15,16].map(h=>v('cloud_cover',h)).filter(x=>x!==null),cm=cl.reduce((a,b)=>a+b,0)/(cl.length||1);
 const gm=Math.max(0,...[9,11,13,15].map(h=>wxVal(2,'wind_gusts_10m',h*60,d)||0)),c13=v('weather_code',13);
 const sky=cm<25?'Grand beau':cm<55?'Soleil et nuages':cm<85?'Plutôt nuageux':'Couvert';
 const tips=[];if(night>=10)tips.push(`${Math.round(night)} cm de fraîche cette nuit : premières bennes pour la poudreuse, et les pistes damées seront parfaites.`);
 else if(cm<25&&sn<2)tips.push('Grand beau : commencez par les versants est, la neige de printemps décaille vers 10 h.');
 if(gm>=70)tips.push('Vent fort en altitude : le glacier risque de fermer, prévoyez une journée plus basse.');
 if(cm>=85)tips.push('Jour blanc probable : restez près des arbres (La Daille, Le Fornet, Les Brévières).');
 const oldW=(Date.now()-WX.t)/60000>180;return tdCard(`Demain · ${esc(new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long'}))}`,`<div class="wx" style="margin-top:4px"><div><small>Ciel</small><b style="font-size:20px">${sky}</b><small>${c13===null?'':WMO(c13)}</small></div><div><small>Bellevarde</small><b>${Math.round(v('temperature_2m',9))}° / ${Math.round(v('temperature_2m',13))}°</b><small>9 h / 13 h</small></div><div><small>Neige 24 h</small><b>${Math.round(sn)} cm</b><small>rafales ${Math.round(gm)} km/h</small></div></div>${tips.map(t=>`<p class="small" style="color:var(--ink);margin:6px 0 0">${esc(t)}</p>`).join('')}${oldW?freshLine(WX.t,180,'Prévision Open-Meteo'):''}`,'',fold)}

/* ================= Installation ================= */
function tdInstall(){if(!HOSTED||navigator.standalone||matchMedia('(display-mode: standalone)').matches||load('tvi3.instOk',false))return '';
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 return tdCard('Installer la carte',`<p>${ios?'Dans Safari, touchez <b>Partager</b> puis <b>Sur l\'écran d\'accueil</b>.':'Dans le menu du navigateur, choisissez <b>Installer l\'application</b> ou <b>Ajouter à l\'écran d\'accueil</b>.'} La carte marche alors sans réseau sur les pistes. Ouvrez-la toujours depuis l'icône : le navigateur et l'icône gardent des données séparées.</p><button class="btn ghost" data-tact="instok">C'est fait</button>`)}

/* ================= Hors ligne ================= */
function netBadge(){$('#offB').hidden=navigator.onLine}
window.addEventListener('online',netBadge);window.addEventListener('offline',netBadge);

/* ================= Résumé du séjour (image à partager) ================= */
const HEX={v:'#169b48',b:'#1f6fd1',r:'#d62828',n:'#111111',f:'#555555'};
const DAYCOL=['#ff8a00','#8a3ffc','#00a3a3','#e6197a','#2e7d32','#1f6fd1','#c0392b','#795548'];
async function makeResume(){
 const days=await dayStats(),ks=Object.keys(days).sort();if(!ks.length){toast('Rien à résumer pour l\'instant');return null}
 try{await document.fonts.ready}catch(e){}
 const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');
 const F=(w,s,f)=>`${w} ${s}px ${f==='c'?'"Barlow Condensed"':'Barlow'},sans-serif`;
 // fond et en-tête
 c.fillStyle='#f3f6f8';c.fillRect(0,0,W,H);c.fillStyle='#0e4a5c';c.fillRect(0,0,W,190);
 const dl=d=>new Date(d+'T12:00').toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
 c.fillStyle='#fff';c.font=F(700,64,'c');c.fillText('Tignes – Val d\'Isère',56,92);
 c.font=F(500,32);c.globalAlpha=.85;c.fillText(ks.length>1?`Du ${dl(ks[0])} au ${dl(ks[ks.length-1])}`:dl(ks[0]),56,146);c.globalAlpha=1;
 // chiffres
 let dz=0,dist=0,vmax=0;const uniq=new Set(),per=[];
 ks.forEach(d=>{const D=days[d];const d1=Math.max(D.p.reduce((a,p)=>a+p.dz,0),D.trk?D.trk.desc:0);dz+=d1;dist+=D.trk?D.trk.dist:D.p.reduce((a,p)=>a+p.L,0);if(D.trk)vmax=Math.max(vmax,D.trk.vmax);D.u.forEach(p=>uniq.add((p.n||p.id)+'|'+p.c));per.push([d,d1])});
 const tiles=[[String(ks.length),ks.length>1?'jours de ski':'jour de ski'],[(dz/1000).toFixed(1).replace('.',',')+' km','de dénivelé'],[String(uniq.size),'pistes différentes'],[vmax?Math.round(vmax)+' km/h':'—','record de vitesse']];
 const tw=(W-56*2-3*20)/4;tiles.forEach(([v,l],i)=>{const x=56+i*(tw+20),y=220;c.fillStyle=['#0e4a5c','#111','#169b48','#d62828'][i];rr(c,x,y,tw,150,22);c.fill();c.fillStyle='#fff';c.font=F(700,v.length>7?52:62,'c');c.fillText(v,x+20,y+78);c.font=F(500,24);c.globalAlpha=.9;c.fillText(l,x+20,y+122);c.globalAlpha=1});
 // carte : pistes en fond, pistes faites en couleur, traces GPS par jour
 const mx=56,my=400,mw=W-112,mh=560;c.fillStyle='#fff';rr(c,mx,my,mw,mh,24);c.fill();
 const allDone=new Set();ks.forEach(d=>days[d].p.forEach(p=>allDone.add(p.id)));
 const trks=ks.map(d=>trkLoad(d));let bx0=1e9,by0=1e9,bx1=-1e9,by1=-1e9;
 const grow=(x,y)=>{bx0=Math.min(bx0,x);by0=Math.min(by0,y);bx1=Math.max(bx1,x);by1=Math.max(by1,y)};
 trks.forEach(a=>a.forEach(p=>grow(p[1],p[2])));PI.forEach(p=>{if(allDone.has(p.id))p.s.forEach(s=>{for(let i=0;i<s.length;i+=2)grow(s[i],s[i+1])})});
 if(bx0>bx1){bx0=X0;by0=Y0;bx1=X0+VW;by1=Y0+VH}
 const pad=60;bx0-=pad;by0-=pad;bx1+=pad;by1+=pad;const sc=Math.min((mw-40)/(bx1-bx0),(mh-40)/(by1-by0)),ox=mx+(mw-(bx1-bx0)*sc)/2,oy=my+(mh-(by1-by0)*sc)/2;
 const P=(x,y)=>[ox+(x-bx0)*sc,oy+(y-by0)*sc];
 c.save();rr(c,mx,my,mw,mh,24);c.clip();c.lineCap=c.lineJoin='round';
 const line=(s)=>{c.beginPath();for(let i=0;i<s.length;i+=2){const[x,y]=P(s[i],s[i+1]);i?c.lineTo(x,y):c.moveTo(x,y)}c.stroke()};
 c.strokeStyle='#d9e1e6';c.lineWidth=2;PI.forEach(p=>p.s.forEach(line));LI.forEach(l=>{if(l.t!=='Tapis'&&!l.hide){c.setLineDash([6,5]);c.strokeStyle='#b8c3ca';line(l.s);c.setLineDash([]);c.strokeStyle='#d9e1e6'}});
 c.lineWidth=5;PI.forEach(p=>{if(!allDone.has(p.id))return;c.strokeStyle=HEX[p.c]||'#111';p.s.forEach(line)});
 c.lineWidth=3;c.globalAlpha=.85;trks.forEach((a,i)=>{if(a.length<2)return;c.strokeStyle=DAYCOL[i%DAYCOL.length];c.beginPath();a.forEach((p,j)=>{const[x,y]=P(p[1],p[2]);const q=a[j-1];(j&&p[0]-q[0]<180&&Math.hypot(p[1]-q[1],p[2]-q[2])<50)?c.lineTo(x,y):c.moveTo(x,y)});c.stroke()});c.globalAlpha=1;
 VIL.forEach(([n,x,y])=>{const[px,py]=P(x,y);if(px<mx||px>mx+mw||py<my||py>my+mh)return;c.font=F(700,24,'c');c.lineWidth=6;c.strokeStyle='#fff';c.strokeText(n,px+8,py+6);c.fillStyle='#10212c';c.fillText(n,px+8,py+6);c.beginPath();c.arc(px,py,5,0,7);c.fill()});
 c.restore();
 // dénivelé par jour
 const by=1000,bh=170,max=Math.max(1,...per.map(p=>p[1]));c.fillStyle='#10212c';c.font=F(700,30,'c');c.fillText('Dénivelé par jour',56,by);
 const n=per.length,gap=14,bw=Math.min(110,(W-112-gap*(n-1))/n);
 per.forEach(([d,v],i)=>{const h=Math.max(4,v/max*bh),x=56+i*(bw+gap),y=by+20+bh-h;c.fillStyle=DAYCOL[i%DAYCOL.length];rr(c,x,y,bw,h,8);c.fill();c.fillStyle='#10212c';c.font=F(600,22);c.textAlign='center';c.fillText((v/1000).toFixed(1).replace('.',','),x+bw/2,y-8);c.fillStyle='#5b6b76';c.fillText(new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'short'}).replace('.',''),x+bw/2,by+20+bh+30);c.textAlign='left'});
 // défis et pied
 const ok=BADGES_OK.slice(0,6);c.fillStyle='#10212c';c.font=F(700,30,'c');c.fillText(ok.length?`Défis réussis (${BADGES_OK.length})`:'Défis',56,1280);
 c.font=F(500,24);c.fillStyle='#5b6b76';c.fillText(ok.length?ok.join(' · ').slice(0,80):'À vous de jouer la prochaine fois !',56,1318);
 c.textAlign='right';c.font=F(500,20);c.fillText(`${km(dist)} parcourus · carte ski`,W-56,1318);c.textAlign='left';
 return cv}
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
async function shareResume(btn){const t0=btn&&btn.textContent;if(btn){btn.disabled=true;btn.textContent='Préparation de l\'image…'}
 try{await renderCarnet();const cv=await makeResume();if(!cv)return;const blob=await new Promise(r=>cv.toBlob(r,'image/png'));const f=new File([blob],'resume-ski-tignes-val-disere.png',{type:'image/png'});
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Mon séjour au ski'});return}}catch(e){if(e.name==='AbortError')return}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);toast('Image enregistrée')}
 catch(e){toast('L\'image n\'a pas pu être créée')}
 finally{if(btn){btn.disabled=false;btn.textContent=t0}}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-tact=resume]');if(b){e.preventDefault();shareResume(b)}});

/* ================= Données périmées : on garde, on date, on prévient ================= */
// Toute donnée téléchargée (météo aujourd'hui, état des pistes peut-être un jour) reste affichée
// même sans réseau ; on indique simplement de quand elle date et, au-delà d'un seuil, qu'elle est peut-être dépassée.
function ageTxt(t){const m=Math.round((Date.now()-t)/60000);return m<1?'à l\'instant':m<60?`il y a ${m} min`:m<1440?`il y a ${Math.round(m/60)} h`:`il y a ${Math.round(m/1440)} j`}
// « de 16 h 35 » le jour même, « du vendredi 11 à 17 h 05 » sinon
function whenTxt(t){const d=new Date(t),td=new Date();const hm=d.toTimeString().slice(0,5).replace(':',' h ');return d.toDateString()===td.toDateString()?'de '+hm:'du '+d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric'})+' à '+hm}
function freshLine(t,okMin,src){const old=(Date.now()-t)/60000>okMin;return `<p class="small fresh${old?' old':''}">${old?'⚠ ':''}${esc(src)} ${esc(whenTxt(t))} (${ageTxt(t)})${old?(navigator.onLine?' : peut-être dépassée, touchez Actualiser':' : peut-être dépassée, pas de réseau pour la mettre à jour'):''}</p>`}
// La météo couvre-t-elle encore aujourd'hui ? (prévision sur 3 jours)
const wxCovers=()=>!!WX&&wxVal(1,'temperature_2m',Math.min(Math.max(nowMin(),0),1439))!==null;
function wxTooOld(){return `<div class="warn">La dernière météo date ${esc(whenTxt(WX.t))} et ne couvre plus aujourd'hui. ${navigator.onLine?'Touchez Actualiser.':'Elle se mettra à jour dès que vous aurez du réseau.'}</div>`}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&HOSTED&&navigator.onLine&&(!WX||Date.now()-WX.t>3600e3))fetchWx()});

/* ================= Sauvegarde : exporter / importer ses données ================= */
const BK_SKIP=new Set(['tvi3.wx','tvi3.todaySeen']);
function bkKeys(){const ks=[];try{for(let i=0;i<localStorage.length;i++){const k2=localStorage.key(i);if(k2&&k2.startsWith('tvi3.')&&!BK_SKIP.has(k2))ks.push(k2)}}catch(e){}return ks.sort()}
function bkSummary(data){const J=k2=>{try{return JSON.parse(data[k2])}catch(e){return null}};const n=v=>Array.isArray(v)?v.length:v&&typeof v==='object'?Object.keys(v).length:0;
 const days=Object.keys(data).filter(k2=>k2.startsWith('tvi3.trk.')).length;
 return [[n(J('tvi3.done')),'piste faite','pistes faites'],[n(J('tvi3.fav')),'favori','favoris'],[n(J('tvi3.pois')),'point perso','points perso'],[days,'journée GPS','journées GPS'],[J('tvi3.rdv')?1:0,'rendez-vous','rendez-vous']].filter(x=>x[0]).map(([v,a,b])=>`${v} ${v>1?b:a}`).join(' · ')||'aucune donnée'}
async function bkExport(btn){const data={};bkKeys().forEach(k2=>{try{data[k2]=localStorage.getItem(k2)}catch(e){}});
 const blob=new Blob([JSON.stringify({app:'carte-ski',v:1,date:new Date().toISOString(),data})],{type:'application/json'}),name=`carte-ski-sauvegarde-${todayStr()}.json`,f=new File([blob],name,{type:'application/json'});
 try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Sauvegarde carte ski'});return}}catch(e){if(e.name==='AbortError')return}
 const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);toast('Sauvegarde enregistrée : '+bkSummary(data))}
let bkPend=null;
async function bkPick(file){if(!file)return;if(file.size>8e6){toast('Fichier trop gros pour une sauvegarde');return}
 let o;try{o=JSON.parse(await file.text())}catch(e){toast('Ce fichier n\'est pas une sauvegarde de la carte');return}
 if(!o||o.app!=='carte-ski'||!o.data||typeof o.data!=='object'){toast('Ce fichier n\'est pas une sauvegarde de la carte');return}
 const data={};for(const[k2,v]of Object.entries(o.data))if(typeof k2==='string'&&/^tvi3\.[\w.-]+$/.test(k2)&&!BK_SKIP.has(k2)&&typeof v==='string')data[k2]=v;
 if(!Object.keys(data).length){toast('Sauvegarde vide');return}
 bkPend=data;$('#bkInfo').innerHTML=`<b>${esc(file.name)}</b><br>${o.date?'Créée le '+esc(new Date(o.date).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}))+'<br>':''}Contient : ${esc(bkSummary(data))}`;$('#dlgBk').classList.add('on')}
function bkApply(mode){const data=bkPend;if(!data)return;const J=(s,d)=>{try{const v=JSON.parse(s);return v??d}catch(e){return d}};const cur=k2=>{try{return localStorage.getItem(k2)}catch(e){return null}};
 const put=(k2,v)=>{try{localStorage.setItem(k2,typeof v==='string'?v:JSON.stringify(v));return true}catch(e){return false}};let ok=true;
 if(mode==='replace'){bkKeys().forEach(k2=>{try{localStorage.removeItem(k2)}catch(e){}});for(const[k2,v]of Object.entries(data))ok=put(k2,v)&&ok}
 else for(const[k2,v]of Object.entries(data)){const c=cur(k2);
  if(c===null){ok=put(k2,v)&&ok;continue}
  const a=J(c,null),b=J(v,null);
  if(k2==='tvi3.done'||k2==='tvi3.fav')ok=put(k2,[...new Set([...arr(a),...arr(b)])])&&ok;
  else if(k2==='tvi3.doneAt'){const m={...obj(b),...obj(a)};ok=put(k2,m)&&ok}
  else if(k2==='tvi3.pois'){const ids=new Set(arr(a).map(p=>p&&p.id));ok=put(k2,[...arr(a),...arr(b).filter(p=>p&&!ids.has(p.id))])&&ok}
  else if(k2.startsWith('tvi3.trk.')){const seen=new Set(),m=[...arr(a),...arr(b)].filter(p=>Array.isArray(p)&&!seen.has(p[0])&&seen.add(p[0])).sort((x,y)=>x[0]-y[0]);ok=put(k2,m)&&ok}
  // réglages, journée prévue, calques, affaires, rendez-vous : on garde ceux de ce téléphone
 }
 $('#dlgBk').classList.remove('on');bkPend=null;
 if(!ok){toast('Mémoire du téléphone pleine : import incomplet');return}
 toast(mode==='replace'?'Données remplacées, rechargement…':'Données fusionnées, rechargement…');setTimeout(()=>location.reload(),900)}
$('#bkExp').onclick=e=>bkExport(e.currentTarget);
$('#bkImp').onclick=()=>$('#bkFile').click();
$('#bkFile').onchange=e=>{bkPick(e.target.files[0]);e.target.value=''};
$('#bkMerge').onclick=()=>bkApply('merge');$('#bkRepl').onclick=()=>bkApply('replace');$('#bkCancel').onclick=()=>{$('#dlgBk').classList.remove('on');bkPend=null};

/* ================= Le plus proche ================= */
const NEAR_CATS=[['wc','Toilettes',o=>o.t==='serv'&&o.sv.includes('wc')],['manger','Manger',o=>o.t==='resto'],['hs','Salle hors-sac',o=>o.t==='serv'&&o.sv.includes('hs')],['sec','Poste de secours',o=>o.t==='serv'&&o.sv.includes('sec')]];
let nearCat=null;
async function renderNear(){const o=$('#nearOut');document.querySelectorAll('#nearTabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===nearCat));if(!nearCat){o.innerHTML='';return}o.innerHTML='<p class="small">Recherche…</p>';const cat0=nearCat;
 const G=await graphOr();if(!G){o.innerHTML=NOGR;return}
 const from=ME?{x:ME.x,y:ME.y,lab:'votre position'}:(()=>{const c=viewCenter();return{x:c[0],y:c[1],lab:'le centre de la carte'}})();
 const src=nearK(G,from.x,from.y),now=nowMin(),tree=dijkstra(G,src,[],now,ST.lvl,true);
 if(nearCat!==cat0)return;const test=NEAR_CATS.find(c=>c[0]===nearCat)[2];
 const L=PO.filter(test).map(p=>{let best=Infinity;nearK(G,p.x,p.y).forEach(n=>{const d=tree[n]+Math.hypot(G.X[2*n]-p.x,G.X[2*n+1]-p.y)*10/1.2;if(d<best)best=d});return{p,t:best,d:Math.hypot(p.x-from.x,p.y-from.y)*10}})
  .filter(r=>isFinite(r.t)).sort((a,b)=>a.t-b.t).slice(0,5);
 const head=`<p class="small">Depuis ${from.lab}${ME?'':' (le GPS n\'a pas encore trouvé votre position)'}, à votre niveau, remontées ouvertes à ${fmt(now)}.</p>`;
 if(!L.length){o.innerHTML=head+'<div class="warn">Rien d\'accessible à votre niveau depuis ici pour le moment.</div>';return}
 o.innerHTML=head+L.map(({p,t,d})=>`<div class="item"><div class="nm" data-act="show" data-id="${esc(p.id)}"><b>${esc(p.n)}</b><small>${t<90?'Vous y êtes':'≈ '+dur(t)} · ${km(d)} à vol d'oiseau${p.vil?' · au village':''}</small></div><button class="btn ghost" style="min-height:40px;padding:0 12px" data-tact="neargo" data-id="${esc(p.id)}">Y aller</button></div>`).join('')}
function viewCenter(){try{const vb=svg.viewBox.baseVal;const p=svg.createSVGPoint();p.x=vb.x+vb.width/2;p.y=vb.y+vb.height/2;const m=vp.getCTM().inverse();const q=p.matrixTransform(m);return[q.x,q.y]}catch(e){return[X0+VW/2,Y0+VH/2]}}
function nearGo(id){const it=findItem(id);if(!it)return;if(ME)$('#rFrom').value='gps:';setPlaceFromItem('to',id);$('#rDep').value=fmt(nowMin());go('vIt');itMode('A');routeNow().then(()=>{if(lastRoute)showRoute()})}

/* ================= Dernière descente idéale ================= */
// Montée par une remontée encore ouverte, puis la plus longue descente À SKIS jusqu'à la maison (sans remontée ni navette).
function skiHome(G,top){G.sh=G.sh||{};const kk=top+'|'+ST.lvl+'|'+ST.home;if(kk in G.sh)return G.sh[kk];
 const R=dijkstra(G,[top],placeNodes(G,'home:'),1110,ST.lvl);let ok=!!R&&R.path.every(j=>{const t=G.ty[j];return t!==1&&t!==3&&t!==4&&t!==6});
 return G.sh[kk]=ok?{R,S:summarize(G,R)}:null}
async function bestLastRun(){const G=await graphOr();if(!G||!ME)return null;const now=nowMin(),src=nearK(G,ME.x,ME.y),home=placeNodes(G,'home:');
 if(src.some(s=>home.includes(s)))return{atHome:true};
 const tree=dijkstra(G,src,[],now,ST.lvl,true);let best=null;
 LI.forEach((l,i)=>{if(l.hide||l.t==='Tapis'||l.t==='Fil neige'||!G.lift[i])return;const top=G.lift[i][1];if(!isFinite(tree[top]))return;
  const D=skiHome(G,top);if(!D)return;const sc=D.S.ski+D.S.desc*2;if(!best||sc>best.sc)best={sc,i,top,D,arrTop:now+tree[top]/60}});
 if(!best)return null;
 const ok=m=>!!dijkstra(G,src,[best.top],m,ST.lvl);let lo=now,hi=toMin(ST.close)+5;if(!ok(lo))return null;while(hi-lo>2){const m=(lo+hi)>>1;ok(m)?lo=m:hi=m}
 const R1=dijkstra(G,src,[best.top],now,ST.lvl);best.R1=R1;best.S1=summarize(G,R1);best.latest=lo;best.G=G;return best}
async function tdLastCalc(){const o=$('#tdLast');if(!o||!ME)return;const B=await bestLastRun();if(!$('#tdLast'))return;
 if(!B){o.innerHTML='<p>Plus de grande descente possible jusqu\'à la maison à votre niveau : suivez l\'heure limite de retour.</p>';return}
 if(B.atHome){o.innerHTML='<p>Vous êtes à la maison.</p>';return}
 const l=LI[B.i],S=B.D.S,arr=Math.max(B.arrTop,nowMin())+B.D.R.t/60;
 const names=[...new Set(S.steps.filter(s=>s.kind==='p'&&s.lab).map(s=>s.lab))].slice(0,5);
 o.innerHTML=`<div class="res"><div class="big">Par ${esc(l.n)}</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">${B.latest-nowMin()<=2?'Partez maintenant':'Partez d\'ici au plus tard à '+fmt(B.latest)} pour prendre ${esc(l.n)}, puis ${km(S.ski)} de descente (${Math.round(S.desc)} m D-) jusqu'à la maison. En partant maintenant, arrivée vers ${fmt(arr)}.</div></div><p class="small" style="margin:6px 0">Par ${names.map(esc).join(' → ')}</p><button class="btn acc" data-tact="lastshow" style="width:100%">Voir sur la carte</button>`;lastRunCache=B}
let lastRunCache=null;
function lastShow(){const B=lastRunCache;if(!B)return;const l=LI[B.i];const steps=[...B.S1.steps,...B.D.S.steps];
 routeView({title:'Dernière descente par '+l.n,sub:`${km(B.D.S.ski)} de descente · ${Math.round(B.D.S.desc)} m D- · montée au plus tard vers ${fmt(B.latest)}`,segs:[...routeCoords({G:B.G,R:B.R1}),...routeCoords({G:B.G,R:B.D.R})],steps,num:true});go('vMap')}

/* ================= Planning des 7 jours ================= */
// Secteurs : hauteur (1 = très exposé au vent et au jour blanc), forêt (1 = skiable par mauvais temps), idée de journée associée
const SECT=[
 {id:'gm',n:'Glacier de la Grande Motte',s:'Tignes',hi:1,fo:0,it:'i3',d:'le plus haut du domaine (3 456 m)'},
 {id:'is',n:'Iseran, Pissaillas et Fornet',s:'Val d\'Isère',hi:1,fo:.4,it:'i5',d:'glacier du Pissaillas puis forêt du Fornet'},
 {id:'gt',n:'Grand tour Val ↔ Tignes',s:'Val d\'Isère et Tignes',hi:.6,fo:.1,it:'i1',d:'Bellevarde, La Daille, Tignes'},
 {id:'bd',n:'Bellevarde et La Daille',s:'Val d\'Isère',hi:.5,fo:.5,it:null,d:'Face, Coupe du Monde, mélèzes de La Daille'},
 {id:'so',n:'Solaise et Le Fornet',s:'Val d\'Isère',hi:.5,fo:.6,it:null,d:'plateau de Solaise et forêt du Fornet'},
 {id:'br',n:'Aiguille Percée et Les Brévières',s:'Tignes',hi:.4,fo:1,it:'i4',d:'longues descentes dans les arbres vers Les Brévières'}];
function stayDays(){const out=[];const a=new Date(STAY.from+'T12:00'),b=new Date(STAY.to+'T12:00');for(let d=new Date(a);d<=b;d.setDate(d.getDate()+1))out.push(d.toISOString().slice(0,10));return out}
function dayWx(d){if(!WX)return null;const v=(i,k,h)=>wxVal(i,k,h*60,d);if(v(1,'temperature_2m',12)===null)return null;
 const H=[9,10,11,12,13,14,15,16],avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
 const prev=new Date(d+'T12:00');prev.setDate(prev.getDate()-1);const pd=prev.toISOString().slice(0,10);
 let night=0;for(let h=0;h<8;h++)night+=v(1,'snowfall',h)||0;for(let h=18;h<24;h++)night+=wxVal(1,'snowfall',h*60,pd)||0;
 return{gust:Math.max(...H.map(h=>v(2,'wind_gusts_10m',h)||0)),cloud:avg(H.map(h=>v(1,'cloud_cover',h)??50)),vis:Math.min(...H.map(h=>v(1,'visibility',h)??1e5)),night,t:v(1,'temperature_2m',12),code:v(1,'weather_code',12)}}
function secScore(S,w){if(!w)return 0;let s=0;
 if(w.gust>=80)s-=6*S.hi;else if(w.gust>=60)s-=3*S.hi;
 const blanc=w.cloud>=85||w.vis<2000;if(blanc)s+=3*S.fo-3*S.hi*(1-S.fo);
 if(w.cloud<40&&w.gust<45)s+=2*S.hi;if(w.night>=10)s+=1+S.hi;return s}
function secWhy(S,w){if(!w)return 'Prévision pas encore disponible : proposition provisoire pour varier les secteurs.';const r=[];
 if(w.gust>=60)r.push(S.hi>=.8?`vent fort en altitude (rafales ${Math.round(w.gust)} km/h)`:`à l'abri du vent fort (rafales ${Math.round(w.gust)} km/h en haut)`);
 if(w.cloud>=85||w.vis<2000)r.push(S.fo>=.6?'jour blanc probable : les arbres donnent du relief':'jour blanc probable');
 if(w.cloud<40&&w.gust<45)r.push('grand beau et calme : idéal pour monter haut');
 if(w.night>=10)r.push(`${Math.round(w.night)} cm de fraîche la nuit`);
 return r.length?r.join(' · '):'temps sans contrainte : on varie les secteurs'}
function makePlan(){const days=stayDays(),manual=obj(load('tvi3.plan',{})),plan={},used={};
 days.forEach(d=>{if(SECT.some(s=>s.id===manual[d]))used[manual[d]]=(used[manual[d]]||0)+1});
 let prev=null;days.forEach(d=>{const w=dayWx(d);let S=SECT.find(s=>s.id===manual[d]);
  if(!S){let best=null,bs=-1e9;SECT.forEach(s=>{const sc=secScore(s,w)-2.5*(used[s.id]||0)-(prev===s.id?4:0)+(w?0:-SECT.indexOf(s)*.01);if(sc>bs){bs=sc;best=s}});S=best;used[S.id]=(used[S.id]||0)+1}
  plan[d]={S,w,manual:!!manual[d]};prev=S.id});return plan}
function wxShort(w){if(!w)return '';const sky=w.vis<2000?'jour blanc':w.cloud<25?'grand beau':w.cloud<55?'soleil et nuages':w.cloud<85?'nuageux':'couvert';return `${sky} · ${Math.round(w.t)}° à 2 800 m · rafales ${Math.round(w.gust)} km/h${w.night>=3?' · '+Math.round(w.night)+' cm la nuit':''}`}
function renderPlan(){const o=$('#planOut');if(!o)return;const P=makePlan(),t=todayStr();
 const cov=Object.values(P).filter(x=>x.w).length;
 o.innerHTML=`<p class="small">${cov?`Prévision disponible pour ${cov} jour${cov>1?'s':''} sur ${Object.keys(P).length} (au-delà de 3 jours, c'est une tendance). `:'Pas encore de prévision pour vos dates : le planning est provisoire et se recalcule chaque jour avec la météo. '}Choisissez un secteur pour imposer votre choix.</p>`+
 Object.entries(P).map(([d,{S,w,manual}])=>{const lbl=new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
  return `<div class="card plan${d===t?' today':''}"><h3 class="pday" style="font-size:19px">${esc(lbl)}${d===t?' · aujourd\'hui':''}</h3>${w?`<p class="small" style="margin:2px 0 6px">${esc(wxShort(w))}</p>`:''}
   <select data-plan="${d}" aria-label="Secteur du ${esc(lbl)}">${SECT.map(s=>`<option value="${s.id}"${s.id===S.id?' selected':''}>${esc(s.n)}</option>`).join('')}<option value="">— automatique —</option></select>
   <p class="small" style="margin:6px 0">${manual?'Votre choix.':esc(secWhy(S,w))} ${esc(S.s)} : ${esc(S.d)}.</p>
   <button class="btn ghost" data-tact="planday" data-id="${S.id}">Préparer cette journée</button></div>`}).join('')}
document.addEventListener('change',e=>{const s=e.target.closest('[data-plan]');if(!s)return;const m=obj(load('tvi3.plan',{}));if(s.value)m[s.dataset.plan]=s.value;else delete m[s.dataset.plan];save('tvi3.plan',m);renderPlan();if($('#vToday').classList.contains('on'))renderToday()});
function planDay(id){const S=SECT.find(s=>s.id===id);if(!S)return;const t=S.it&&IT.find(x=>x.id===S.it);
 if(t&&(t.lvl==='r'||ST.lvl>=3)&&ST.lvl>=2){showIt(t.id);return}
 go('vIt');itMode('J');toast('Secteur '+S.n+' : ajoutez-y des pistes, ou touchez Suggérer');}

/* ================= Mode gants ================= */
function applyGlove(){document.body.classList.toggle('gloves',!!ST.glove);$('#sGlove').checked=!!ST.glove}

/* ================= Mise à jour forcée (bouton discret « Version … » en bas de Séjour) ================= */
// La nouvelle version est entièrement téléchargée avant de remplacer l'ancienne : si le réseau coupe, la carte hors ligne reste intacte.
const verOf=t=>{const m=/ski-([0-9a-f]{10})/.exec(t||'');return m?m[1]:null};
async function verCur(){try{const k=(await caches.keys()).find(k=>/^ski-[0-9a-f]{10}$/.test(k));return k?k.slice(4):null}catch(e){return null}}
async function verShow(){const v=await verCur();$('#verN').textContent=v?v.slice(0,7):(HOSTED?'non installée':'locale')}
let verBusy=false;
async function verUpdate(){if(verBusy)return;const b=$('#verB'),lab=t=>{b.firstChild.textContent=t+' '};
 if(!HOSTED||!('serviceWorker' in navigator)){location.reload();return}
 if(!navigator.onLine){toast('Pas de réseau : la mise à jour se fait en wifi ou en 4G');return}
 verBusy=true;b.classList.add('busy');lab('Recherche…');
 const done=msg=>{verBusy=false;b.classList.remove('busy');lab('Version');if(msg)toast(msg)};
 try{const r=await fetch('sw.js?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw 0;const neu=verOf(await r.text()),cur=await verCur();
  if(neu&&cur&&neu===cur){done('Vous avez déjà la dernière version');return}
  const reg=await navigator.serviceWorker.getRegistration();
  if(!reg||!navigator.serviceWorker.controller){done();location.reload();return}
  lab('Téléchargement…');let ok=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(ok)return;ok=true;toast('Nouvelle version installée');setTimeout(()=>location.reload(),400)},{once:true});
  await reg.update();
  setTimeout(()=>{if(!ok)done('Mise à jour pas terminée : réessayez avec un meilleur réseau. L\'ancienne version reste utilisable.')},180000)}
 catch(e){done('Impossible de joindre le site : réessayez plus tard')}}
$('#verB').onclick=verUpdate;verShow();
}
