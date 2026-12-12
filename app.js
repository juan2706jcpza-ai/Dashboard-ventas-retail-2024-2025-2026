const MES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
let BN={};
const bl=b=>BN[b]&&BN[b]!==b?b+' · '+BN[b]:b;
const $=id=>document.getElementById(id);
const fmt=v=>v==null?'—':Math.round(v).toLocaleString('es-PE');
const fm=v=>{if(v==null)return'—';const a=Math.abs(v);return a>=1e6?(v/1e6).toFixed(2)+' M':a>=1e3?(v/1e3).toFixed(0)+' K':v.toFixed(0)};
const vr=(a,b)=>b>0&&a!=null?(a-b)/b:null;
const vc=x=>x==null?'<span class="na">n.d.</span>':'<span class="'+(x>=0?'pos':'neg')+'">'+(x>=0?'▲ +':'▼ −')+(Math.abs(x)*100).toFixed(1)+'%</span>';
const pc=x=>x==null?'n.d.':(x*100).toFixed(1)+'%';
const R=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const sum=a=>a.reduce((x,v)=>x+(v||0),0);
const YC={0:'#a9b8cf',1:'#2f7de1',2:'#0b2a5b',3:'#f08a24',4:'#0f9d8a'};
const PAL=['#0b2a5b','#2f7de1','#f08a24','#0f9d8a','#8b5cf6','#e11d48','#65a30d','#0891b2','#d97706','#64748b','#be185d','#4f46e5'];
let D,ST,IDX,YEARS,LASTY,LASTM,SRC='',ME=null,EMPTY=false;
const isAdmin=()=>!!ME&&ME.rol==='admin';
const S={ys:new Set(),ms:new Set(),brand:'*',store:'*',equiv:true,tab:'res'};
const ex=(y,m)=>!!(IDX[y]&&IDX[y][m]);
const sumBy=(y,m,p)=>{const c=IDX[y]&&IDX[y][m];if(!c)return null;let t=0;for(const[si,v]of c.map)if(p(si))t+=v;return t};
const yc=y=>YC[YEARS.indexOf(y)]||'#888';
const ml=M=>{if(!M.length)return'—';const c=M.every((m,i)=>!i||m==M[i-1]+1);return c&&M.length>2?MES[M[0]-1]+'–'+MES[M[M.length-1]-1]:M.map(m=>MES[m-1]).join(', ')};

function msg(t,k){const e=$('msg');e.className='msg '+(k||'info');e.textContent=t;e.style.display='block';clearTimeout(msg.t);if(k!='err')msg.t=setTimeout(()=>e.style.display='none',7000)}

function setData(d,name,keep){
  D=d;ST=d.stores||[];IDX={};BN={};(d.brands||[]).forEach(x=>{BN[x.c]=x.n});SRC=name;
  if(!d.months||!d.months.length){EMPTY=true;YEARS=[];if(!isAdmin())S.tab='res';else if(S.tab!=='adm')S.tab='adm';render();return}
  EMPTY=false;
  d.months.forEach(o=>{(IDX[o.y]=IDX[o.y]||{})[o.m]={map:new Map(o.r),o}});
  YEARS=Object.keys(IDX).map(Number).sort((a,b)=>a-b);LASTY=YEARS[YEARS.length-1];
  LASTM=Math.max(...Object.keys(IDX[LASTY]).map(Number));
  const ys=keep?[...S.ys].filter(y=>YEARS.includes(y)):[];
  S.ys=new Set(ys.length?ys:YEARS);
  if(!keep){S.ms=new Set(R(1,12));S.brand='*'}
  else if(S.brand!=='*'&&!ST.some(s=>s.b===S.brand))S.brand='*';
  S.store='*';
  if(S.tab==='adm'&&!isAdmin())S.tab='res';
  render();
}

function calc(){
  const ys=YEARS.filter(y=>S.ys.has(y));
  const pm=S.equiv?R(1,LASTM):R(1,12),M=pm.filter(m=>S.ms.has(m));
  const sf=si=>S.store==='*'||String(si)===S.store;
  const pred=si=>(S.brand==='*'||ST[si].b===S.brand)&&sf(si);
  const Ms=M.filter(m=>YEARS.every(y=>ex(y,m)));
  const E=new Set(),cls={};
  const can=YEARS.length>1&&Ms.length>0;
  if(can)ST.forEach((s,si)=>{
    const g=(y,m)=>IDX[y][m].map.get(si)||0;
    const sy=YEARS.map(y=>sum(Ms.map(m=>g(y,m))));
    if(!sy.some(v=>v!==0))return;
    const ok=YEARS.every(y=>Ms.every(m=>g(y,m)>0));
    cls[si]=ok?'MT':sy[sy.length-1]===0?'CIERRE':sy[0]===0?'APERTURA':'INTERM';
    if(ok)E.add(si);
  });
  const p2=si=>E.has(si)&&pred(si);
  const ser=(p,mm)=>Object.fromEntries(ys.map(y=>[y,mm.map(m=>sumBy(y,m,p))]));
  const tot=ser(pred,M),sss=ser(p2,Ms);
  const T={},TS={},AV={};
  ys.forEach(y=>{T[y]=sum(tot[y]);TS[y]=sum(sss[y]);const n=tot[y].filter(v=>v!=null).length;AV[y]=n?T[y]/n:null});
  // marcas (ignoran filtro de marca)
  const bs=[...new Set(ST.map(s=>s.b))];
  const B={},BS={},BM={};
  bs.forEach(b=>{const pb=si=>ST[si].b===b&&sf(si),pbs=si=>pb(si)&&E.has(si);
    B[b]={};BS[b]={};BM[b]={};
    ys.forEach(y=>{BM[b][y]=M.map(m=>sumBy(y,m,pb));B[b][y]=sum(BM[b][y]);BS[b][y]=sum(Ms.map(m=>sumBy(y,m,pbs)))});});
  const brands=bs.filter(b=>ys.some(y=>B[b][y]>0)).sort((a,b)=>(B[b][LASTY]||0)-(B[a][LASTY]||0)||sum(ys.map(y=>B[b][y]))-sum(ys.map(y=>B[a][y])));
  const BT={};ys.forEach(y=>BT[y]=sum(brands.map(b=>B[b][y])));
  return{ys,M,Ms,E,cls,can,pred,tot,sss,T,TS,AV,B,BS,BM,brands,BT,sf};
}

function card(t,big,sub,cls){return'<div class="kpi '+(cls||'')+'"><div class="kt">'+t+'</div><div class="kv">'+big+'</div><div class="ks">'+sub+'</div></div>'}
function kpis(C){
  const{ys,T,TS,AV,B,BS,BT,brands}=C;if(!ys.length)return'';
  const L=ys[ys.length-1],h=[];
  ys.forEach(y=>h.push(card('Venta acumulada '+y,fm(T[y]),fmt(T[y])+' · '+ml(C.M))));
  h.push(card('Venta promedio mensual','<span class="mini">'+ys.map(y=>'<b>'+y+'</b> '+fm(AV[y])).join('<br>')+'</span>','Total ÷ meses con información'));
  ys.filter(y=>ys.includes(y-1)).forEach(y=>{const v=vr(T[y],T[y-1]);h.push(card('Crecimiento total '+y+' vs '+(y-1),vc(v),'Venta total · todas las tiendas',v==null?'':v>=0?'up':'dn'))});
  const sh=brands.map(b=>[b,BT[L]>0?B[b][L]/BT[L]:0]).sort((a,b)=>b[1]-a[1])[0];
  h.push(card('Marca con mayor participación '+L,sh?'<span class="bn">'+sh[0]+'</span> '+pc(sh[1]):'n.d.',sh?bl(sh[0]):''));
  if(ys.includes(L-1)){
    const g=brands.filter(b=>B[b][L-1]>0&&B[b][L]>0).map(b=>[b,vr(B[b][L],B[b][L-1]),B[b][L]-B[b][L-1]]).sort((a,b)=>b[1]-a[1])[0];
    h.push(card('Marca con mayor crecimiento '+L,g?'<span class="bn">'+g[0]+'</span> '+vc(g[1]):'n.d.',g?'Δ '+fm(g[2])+' vs '+(L-1)+' · venta total (incluye aperturas)'+(C.can&&BS[g[0]][L-1]>0?' · mismas tiendas '+pc(vr(BS[g[0]][L],BS[g[0]][L-1])):''):''));
  }
  ys.filter(y=>ys.includes(y-1)).forEach(y=>{const v=C.can?vr(TS[y],TS[y-1]):null;h.push(card('Mismas tiendas '+y+' vs '+(y-1),vc(v),C.can?[...C.E].filter(C.pred).length+' tiendas comparables':'No disponible',v==null?'':v>=0?'up':'dn'))});
  return h.join('');
}

function banner(C){
  const L=LASTY,o=IDX[L][LASTM].o,h=[];
  h.push('<b>Periodo comparado:</b> '+ml(C.M)+' · años '+(C.ys.join(', ')||'—')+' &nbsp;|&nbsp; <b>Fecha de corte:</b> '+o.last+' de '+MES[LASTM-1]+' '+L+' (último mes con información)');
  if(S.equiv&&LASTM<12)h.push('Se comparan solo periodos equivalentes: '+(LASTM==11?'Dic':MES[LASTM]+'–Dic')+' de años anteriores se excluye(n) porque '+L+' no tiene información.');
  if(!S.equiv&&C.M.some(m=>m>LASTM))h.push('<span class="neg">Atención:</span> periodo equivalente desactivado; los meses posteriores al corte no tienen datos de '+L+' y la comparación no es equivalente.');
  const pa=D.months.filter(x=>x.last>0&&x.last<x.dim-2&&S.ys.has(x.y)&&C.M.includes(x.m)).map(x=>MES[x.m-1]+'-'+x.y+' (día '+x.last+'/'+x.dim+')');
  if(pa.length)h.push('<span class="neg">Calidad de datos:</span> la hoja trae ventas solo hasta cierto día en '+pa.join(', ')+'. Se usan tal cual, sin completar.');
  return h.map(x=>'<div>'+x+'</div>').join('');
}

const CH={};
function mk(id,type,data,opt){
  if(CH[id])CH[id].destroy();const el=$(id);if(!el)return;
  const dn=type==='doughnut';
  CH[id]=new Chart(el,{type,data,options:Object.assign({responsive:true,maintainAspectRatio:false,interaction:{mode:dn?'nearest':'index',intersect:dn},
    plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>dn?c.label+': '+fmt(c.parsed)+' ('+(c.parsed/c.dataset.data.reduce((a,b)=>a+b,0)*100).toFixed(1)+'%)':(c.dataset.label||'')+': '+fmt(c.parsed.y)}}},
    scales:dn?{}:{y:{beginAtZero:true,ticks:{callback:v=>fm(v)}}}},opt||{})});
}
const ch=(id,t,sub)=>'<div class="card"><h3>'+t+'</h3>'+(sub?'<p class="sub">'+sub+'</p>':'')+'<div class="ch"><canvas id="'+id+'"></canvas></div></div>';
function tbl(hd,rows,cls){return'<div class="tw"><table class="'+(cls||'')+'"><thead><tr>'+hd.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((c,i)=>'<td'+(i?' class="n"':'')+'>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
const lineDS=(ser,ys)=>ys.map(y=>({label:String(y),data:ser[y],borderColor:yc(y),backgroundColor:yc(y),tension:.25,pointRadius:3,borderWidth:2.5}));
const barDS=(ser,ys)=>ys.map(y=>({label:String(y),data:ser[y],backgroundColor:yc(y),borderRadius:3}));
function monthTable(ser,M,ys){
  const hd=['Mes'].concat(ys.map(String),ys.filter(y=>ys.includes(y-1)).map(y=>'Var. '+y+'/'+(y-1)));
  const rows=M.map((m,i)=>[MES[m-1]].concat(ys.map(y=>fmt(ser[y][i])),ys.filter(y=>ys.includes(y-1)).map(y=>vc(vr(ser[y][i],ser[y-1][i])))));
  const t={};ys.forEach(y=>t[y]=sum(ser[y]));
  rows.push(['<b>Total</b>'].concat(ys.map(y=>'<b>'+fmt(t[y])+'</b>'),ys.filter(y=>ys.includes(y-1)).map(y=>'<b>'+vc(vr(t[y],t[y-1]))+'</b>')));
  return tbl(hd,rows);
}
function bestWorst(ser,M,ys){
  return'<div class="bw">'+ys.map(y=>{const p=M.map((m,i)=>[m,ser[y][i]]).filter(x=>x[1]!=null&&x[1]>0);if(!p.length)return'';
    const mx=p.reduce((a,b)=>b[1]>a[1]?b:a),mn=p.reduce((a,b)=>b[1]<a[1]?b:a);
    return'<div class="bwc"><b style="color:'+yc(y)+'">'+y+'</b><span class="pos">Mayor: '+MES[mx[0]-1]+' · '+fm(mx[1])+'</span><span class="neg">Menor: '+MES[mn[0]-1]+' · '+fm(mn[1])+'</span></div>'}).join('')+'</div>';
}
function annualTable(C){
  const{ys,T,TS}=C;
  return tbl(['Año','Venta total','Var. total','Mismas tiendas','Var. mismas tiendas'],ys.map(y=>[String(y),fmt(T[y]),ys.includes(y-1)?vc(vr(T[y],T[y-1])):'—',C.can?fmt(TS[y]):'n.d.',C.can&&ys.includes(y-1)?vc(vr(TS[y],TS[y-1])):'—']));
}
function noSel(){return'<div class="card"><p>Seleccione al menos un año y un mes.</p></div>'}

const TABS={
res(C){
  const{ys,M,Ms}=C;if(!ys.length||!M.length)return{h:noSel()};
  const L=ys[ys.length-1];
  let ins='';
  const lt=ys.filter(y=>ys.includes(y-1)).map(y=>{const a=vr(C.T[y],C.T[y-1]),b=C.can?vr(C.TS[y],C.TS[y-1]):null;
    return a!=null&&b!=null?'<li><b>'+y+':</b> la venta total varía '+pc(a)+' y mismas tiendas '+pc(b)+' (diferencia '+((a-b)*100).toFixed(1)+' pp, efecto de aperturas, cierres y meses sin venta).</li>':''}).join('');
  if(lt)ins='<div class="card"><h3>Total vs. mismas tiendas</h3><ul>'+lt+'</ul></div>';
  return{h:'<div class="g2">'+ch('c1','Venta acumulada por año: total vs. mismas tiendas','Periodo '+ml(M))+ch('c2','Evolución mensual · ventas totales')+'</div><div class="g2">'+ch('c3','Participación por marca · '+L)+'<div>'+'<div class="card"><h3>Comparativo anual</h3>'+annualTable(C)+'</div>'+ins+'</div></div><div class="card"><h3>Meses de mayor y menor venta</h3>'+bestWorst(C.tot,M,ys)+'</div>',
  a(){
    mk('c1','bar',{labels:ys.map(String),datasets:[{label:'Venta total',data:ys.map(y=>C.T[y]),backgroundColor:'#0b2a5b',borderRadius:3},{label:'Mismas tiendas',data:ys.map(y=>C.can?C.TS[y]:null),backgroundColor:'#f08a24',borderRadius:3}]});
    mk('c2','line',{labels:M.map(m=>MES[m-1]),datasets:lineDS(C.tot,ys)});
    const br=C.brands.filter(b=>C.B[b][L]>0);const top=br.slice(0,8),rest=sum(br.slice(8).map(b=>C.B[b][L]));
    mk('c3','doughnut',{labels:top.map(bl).concat(rest>0?['Otras']:[]),datasets:[{data:top.map(b=>C.B[b][L]).concat(rest>0?[rest]:[]),backgroundColor:PAL}]},{plugins:{legend:{position:'right'},tooltip:{callbacks:{label:c=>c.label+': '+fmt(c.parsed)+' ('+(c.parsed/c.dataset.data.reduce((a,b)=>a+b,0)*100).toFixed(1)+'%)'}}}});
  }}
},
tot(C){
  const{ys,M}=C;if(!ys.length||!M.length)return{h:noSel()};
  return{h:'<div class="g2">'+ch('c1','Ventas mensuales por año (barras)')+ch('c2','Evolución mensual (líneas)')+'</div><div class="g2"><div class="card"><h3>Comparativo mensual con variación interanual</h3>'+monthTable(C.tot,M,ys)+'</div><div class="card"><h3>Meses de mayor y menor rendimiento</h3>'+bestWorst(C.tot,M,ys)+'<h3 style="margin-top:14px">Resumen anual</h3>'+annualTable(C)+'</div></div>',
  a(){mk('c1','bar',{labels:M.map(m=>MES[m-1]),datasets:barDS(C.tot,ys)});mk('c2','line',{labels:M.map(m=>MES[m-1]),datasets:lineDS(C.tot,ys)})}}
},
sss(C){
  const{ys,Ms}=C;
  const crit='<div class="card note"><h3>Criterio de “mismas tiendas”</h3><p>Se consideran <b>únicamente las tiendas con venta mayor a cero en cada uno de los meses comparados ('+ml(Ms)+') en los '+YEARS.length+' años ('+YEARS.join(', ')+')</b>. Quedan fuera las aperturas (sin venta en años anteriores), los cierres (sin venta en el año reciente) y las tiendas con meses sin venta. Los meses sin hoja en algún año no entran en la comparación.</p></div>';
  if(!C.can)return{h:crit+'<div class="card"><p>No hay suficiente información para calcular mismas tiendas (se requieren al menos 2 años y meses comunes).</p></div>'};
  if(!ys.length||!Ms.length)return{h:crit+noSel()};
  const cnt={MT:0,APERTURA:0,CIERRE:0,INTERM:0};Object.keys(C.cls).forEach(si=>{if(C.pred(+si))cnt[C.cls[si]]++});
  const pv=ys.filter(y=>ys.includes(y-1));
  const lst=[...C.E].filter(C.pred).map(si=>({si,v:ys.map(y=>sum(Ms.map(m=>sumBy(y,m,x=>x===si))))})).sort((a,b)=>b.v[b.v.length-1]-a.v[a.v.length-1]);
  const rows=lst.map(o=>[ST[o.si].n,ST[o.si].b].concat(o.v.map(fmt),pv.map(y=>{const i=ys.indexOf(y);return vc(vr(o.v[i],o.v[i-1]))})));
  return{h:crit+'<div class="kp3"><div class="mini2"><b>'+cnt.MT+'</b> tiendas comparables</div><div class="mini2"><b>'+cnt.APERTURA+'</b> aperturas excluidas</div><div class="mini2"><b>'+cnt.CIERRE+'</b> cierres / sin venta actual</div><div class="mini2"><b>'+cnt.INTERM+'</b> con meses sin venta</div></div><div class="g2">'+ch('c1','Ventas mismas tiendas por año')+ch('c2','Evolución mensual · mismas tiendas')+'</div><div class="g2"><div class="card"><h3>Comparativo mensual · mismas tiendas</h3>'+monthTable(C.sss,Ms,ys)+'</div><div class="card"><h3>Meses de mayor y menor venta</h3>'+bestWorst(C.sss,Ms,ys)+'<h3 style="margin-top:14px">Total vs. mismas tiendas</h3>'+annualTable(C)+'</div></div><div class="card"><h3>Tiendas incluidas ('+lst.length+')</h3><div class="scr">'+tbl(['Tienda','Marca'].concat(ys.map(String),ys.filter(y=>ys.includes(y-1)).map(y=>'Var. '+y+'/'+(y-1))),rows)+'</div></div>',
  a(){mk('c1','bar',{labels:ys.map(String),datasets:[{label:'Mismas tiendas',data:ys.map(y=>C.TS[y]),backgroundColor:ys.map(yc),borderRadius:3}]},{plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmt(c.parsed.y)}}}});mk('c2','line',{labels:Ms.map(m=>MES[m-1]),datasets:lineDS(C.sss,ys)})}}
},
mar(C){
  const{ys,M,brands,B,BS,BT}=C;if(!ys.length||!M.length)return{h:noSel()};
  const L=ys[ys.length-1],pv=ys.filter(y=>ys.includes(y-1));
  const hd=['Marca'].concat(ys.map(y=>'Venta '+y),ys.map(y=>'% part. '+y),pv.map(y=>'Var. '+y+'/'+(y-1)),pv.map(y=>'Var. mismas t. '+y));
  const rows=brands.map(b=>[bl(b)].concat(ys.map(y=>fmt(B[b][y])),ys.map(y=>pc(BT[y]>0?B[b][y]/BT[y]:null)),pv.map(y=>vc(vr(B[b][y],B[b][y-1]))),pv.map(y=>C.can?vc(vr(BS[b][y],BS[b][y-1])):'n.d.')));
  rows.push(['<b>Total</b>'].concat(ys.map(y=>'<b>'+fmt(BT[y])+'</b>'),ys.map(y=>'<b>100%</b>'),pv.map(y=>'<b>'+vc(vr(BT[y],BT[y-1]))+'</b>'),pv.map(y=>'<b>'+(C.can?vc(vr(sum(brands.map(b=>BS[b][y])),sum(brands.map(b=>BS[b][y-1])))):'n.d.')+'</b>')));
  return{h:'<div class="g2">'+ch('c1','Ventas por marca y año')+ch('c2','Participación por marca · '+L)+'</div>'+ch('c3','Evolución mensual por marca · '+L,'Top 6 marcas del año')+'<div class="card"><h3>Comparativo por marca</h3><p class="sub">Var. total incluye aperturas y cierres; Var. mismas tiendas compara solo tiendas comparables de cada marca.</p><div class="scr">'+tbl(hd,rows)+'</div></div>',
  a(){
    mk('c1','bar',{labels:brands.map(bl),datasets:ys.map(y=>({label:String(y),data:brands.map(b=>B[b][y]),backgroundColor:yc(y),borderRadius:3}))});
    const br=brands.filter(b=>B[b][L]>0);
    mk('c2','doughnut',{labels:br.map(bl),datasets:[{data:br.map(b=>B[b][L]),backgroundColor:PAL.concat(PAL)}]},{plugins:{legend:{position:'right'},tooltip:{callbacks:{label:c=>c.label+': '+fmt(c.parsed)+' ('+(c.parsed/c.dataset.data.reduce((a,b)=>a+b,0)*100).toFixed(1)+'%)'}}}});
    mk('c3','line',{labels:M.map(m=>MES[m-1]),datasets:br.slice(0,6).map((b,i)=>({label:b,data:C.BM[b][L],borderColor:PAL[i],backgroundColor:PAL[i],tension:.25,pointRadius:3,borderWidth:2.5}))});
  }}
},
tie(C){
  const{ys,M,Ms}=C;if(!ys.length||!M.length)return{h:noSel()};
  const pv=ys.filter(y=>ys.includes(y-1));const L=ys[ys.length-1];
  const lab={MT:'<span class="tag ok">Misma tienda</span>',APERTURA:'<span class="tag in">Apertura</span>',CIERRE:'<span class="tag no">Cierre / sin venta actual</span>',INTERM:'<span class="tag wa">Meses sin venta</span>'};
  const r=ST.map((s,si)=>({si,v:ys.map(y=>sum(M.map(m=>sumBy(y,m,x=>x===si))))})).filter(o=>C.pred(o.si)&&o.v.some(x=>x>0)).sort((a,b)=>b.v[b.v.length-1]-a.v[a.v.length-1]);
  const rows=r.map(o=>[ST[o.si].n,ST[o.si].b].concat(o.v.map(fmt),pv.map(y=>{const i=ys.indexOf(y);return vc(vr(o.v[i],o.v[i-1]))}),[lab[C.cls[o.si]]||'—']));
  return{h:'<div class="card"><h3>Detalle por tienda ('+r.length+')</h3><p class="sub">Venta del periodo '+ml(M)+'. La columna “Tipo” indica la clasificación para mismas tiendas.</p><div class="scr tall">'+tbl(['Tienda','Marca'].concat(ys.map(String),pv.map(y=>'Var. '+y+'/'+(y-1)),['Tipo']),rows)+'</div></div>'};
},
dat(C){
  const rows=D.months.map(o=>{const s=sum(o.r.map(x=>x[1]));const d=o.td!=null?o.td-s-o.oth:null;const al=[];
    if(o.last>0&&o.last<o.dim-2)al.push('ventas hasta día '+o.last+'/'+o.dim);if(o.mism)al.push(o.mism+' tiendas: Total Mes ≠ suma diaria');if(d!=null&&Math.abs(d)>1)al.push('TOTAL DIA de la hoja difiere');
    return[o.sh,MES[o.m-1]+' '+o.y,String(o.r.filter(x=>x[1]>0).length),fmt(s),fmt(o.oth),o.td!=null?fmt(o.td):'—',d!=null?fmt(d):'—',al.length?'<span class="neg">'+al.join('; ')+'</span>':'<span class="pos">OK</span>']});
  const oy={};D.months.forEach(o=>oy[o.y]=(oy[o.y]||0)+o.oth);
  return{h:'<div class="card"><h3>Origen y validaciones</h3><ul><li>Archivo: <b>'+SRC+'</b> · '+D.months.length+' hojas mensuales leídas · '+ST.length+' tiendas · años '+YEARS.join(', ')+'.</li><li>Las ventas de cada tienda provienen de la columna “Total Mes” (o de la suma de “Dia NN” si faltara). Se excluyen las filas “TOTAL DIA” y filas resumen; el total se recalcula sumando tiendas.</li><li>“BODEGA ECOMMERCE” y “POS VIRTUAL” no son tiendas: se excluyen de todos los análisis (acumulado por año: '+YEARS.map(y=>y+': '+fmt(oy[y])).join(' · ')+').</li><li>La marca se toma del prefijo del nombre de la tienda. No se estima ni completa ningún dato faltante; nombres duplicados dentro de una hoja se ignoran.</li>'+(D.skipped.length?'<li class="neg">Hojas ignoradas: '+D.skipped.join('; ')+'</li>':'')+(D.warn.length?'<li class="neg">'+D.warn.join('<br>')+'</li>':'')+'</ul></div><div class="card"><h3>Detalle por hoja</h3><div class="scr tall">'+tbl(['Hoja','Periodo','Tiendas con venta','Venta tiendas','Otros canales','TOTAL DIA hoja','Dif. TOTAL DIA','Estado'],rows)+'</div></div>'};
}
};
const TN0=[['res','Resumen'],['tot','Ventas totales'],['sss','Mismas tiendas'],['mar','Marcas'],['tie','Tiendas'],['map','Mapa'],['dat','Datos y validación']];
const tn=()=>isAdmin()?TN0.concat([['adm','Administración']]):TN0;
TABS.map=C=>MapaTab(C);
TABS.adm=()=>Admin.tab();

function ui(){
  $('fy').innerHTML=YEARS.map(y=>'<button class="chip'+(S.ys.has(y)?' on':'')+'" data-y="'+y+'">'+y+'</button>').join('');
  $('fm').innerHTML=R(1,12).map(m=>'<button class="chip sm'+(S.ms.has(m)?' on':'')+((S.equiv&&m>LASTM)?' off':'')+'" data-m="'+m+'">'+MES[m-1]+'</button>').join('');
  const bs=[...new Set(ST.map(s=>s.b))].sort();
  $('fb').innerHTML='<option value="*">Todas las marcas</option>'+bs.map(b=>'<option value="'+b+'"'+(S.brand===b?' selected':'')+'>'+bl(b)+'</option>').join('');
  const st=ST.map((s,i)=>[s,i]).filter(x=>(S.brand==='*'||x[0].b===S.brand)&&D.months.some(o=>o.r.some(r=>r[0]===x[1]&&r[1]>0))).sort((a,b)=>a[0].n.localeCompare(b[0].n));
  $('ft').innerHTML='<option value="*">Todas las tiendas</option>'+st.map(x=>'<option value="'+x[1]+'"'+(S.store===String(x[1])?' selected':'')+'>'+x[0].n+'</option>').join('');
  $('fe').checked=S.equiv;
  $('tabs').innerHTML=tn().map(t=>'<button class="tab'+(S.tab===t[0]?' on':'')+'" data-t="'+t[0]+'">'+t[1]+'</button>').join('');
  $('src').textContent=SRC+' · cargado '+new Date().toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'});
}
function renderEmpty(){
  $('banner').innerHTML='';$('kpis').innerHTML='';$('fy').innerHTML='';$('fm').innerHTML='';$('fb').innerHTML='';$('ft').innerHTML='';
  $('tabs').innerHTML=isAdmin()?'<button class="tab on" data-t="adm">Administración</button>':'';
  $('src').textContent=SRC;document.body.classList.toggle('adm',S.tab==='adm'&&isAdmin());
  const t=S.tab==='adm'&&isAdmin()?Admin.tab():{h:'<div class="card"><p>Aún no hay datos cargados. '+(isAdmin()?'Use “CARGAR / ACTUALIZAR EXCEL”.':'Solicite al administrador la carga inicial.')+'</p></div>'};
  $('view').innerHTML=(isAdmin()?'<div class="card"><p>Aún no hay datos cargados. Use “CARGAR / ACTUALIZAR EXCEL” (formato en el archivo de carga inicial).</p></div>':'')+t.h;if(t.a)t.a();
}
const isDark=()=>document.documentElement.dataset.theme==='dark';
function applyChartTheme(){
  const d=isDark();
  Chart.defaults.color=d?'#c5d1e3':'#666';Chart.defaults.borderColor=d?'#2c3a58':'rgba(0,0,0,0.1)';
  Chart.defaults.elements.arc.borderColor=d?'#18223a':'#fff';
  PAL[0]=d?'#8fbaff':'#0b2a5b';YC[0]=d?'#6b7c99':'#a9b8cf';YC[2]=d?'#b8d3ff':'#0b2a5b';
}
function syncThemeBtns(){const t=isDark()?'☀️ Claro':'🌙 Oscuro';['theme','theme2'].forEach(i=>{const b=$(i);if(b)b.textContent=t})}
function setTheme(t){
  if(t==='dark')document.documentElement.dataset.theme='dark';else delete document.documentElement.dataset.theme;
  try{localStorage.setItem('theme',t)}catch(e){}
  syncThemeBtns();if(D&&ME)render();
}
['theme','theme2'].forEach(i=>{$(i).onclick=()=>setTheme(isDark()?'light':'dark')});syncThemeBtns();
function render(){
  try{
    applyChartTheme();
    if(EMPTY){renderEmpty();return}
    ui();const C=calc();document.body.classList.toggle('adm',S.tab==='adm');
    $('banner').innerHTML=banner(C);$('kpis').innerHTML=kpis(C);
    const t=TABS[S.tab](C);$('view').innerHTML=t.h;if(t.a)t.a();
  }catch(e){console.error(e);msg('Error al renderizar: '+e.message,'err')}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.y){const y=+b.dataset.y;S.ys.has(y)?S.ys.delete(y):S.ys.add(y);render()}
  else if(b.dataset.m){const m=+b.dataset.m;S.ms.has(m)?S.ms.delete(m):S.ms.add(m);render()}
  else if(b.dataset.my){S.mapy=+b.dataset.my;render()}
  else if(b.dataset.mm){S.mapm=b.dataset.mm;render()}
  else if(b.dataset.t){S.tab=b.dataset.t;render()}
  else if(b.id==='reset'){S.ys=new Set(YEARS);S.ms=new Set(R(1,12));S.brand='*';S.store='*';S.equiv=true;render()}
  else if(b.id==='print'){window.print()}
});
$('fb').onchange=e=>{S.brand=e.target.value;S.store='*';render()};
$('ft').onchange=e=>{S.store=e.target.value;render()};
$('fe').onchange=e=>{S.equiv=e.target.checked;render()};
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  if(!isAdmin()){msg('Solo el administrador puede cargar archivos.','err');return}
  try{
    msg('Leyendo “'+f.name+'”…','info');
    const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array'});
    const d=parseWorkbook(XLSX,wb);
    if(!d.months.length)throw new Error('No se encontraron hojas mensuales válidas. Se esperan hojas como “Ene24”, “Nov 26” con columnas “Tienda”, “Departamento” (opcional) y “Total Mes”.');
    const payload={archivo:f.name,data:{stores:d.stores,months:d.months}};
    msg('Guardando en la base de datos…','info');
    let r;
    try{r=await API.post('/api/import',payload)}
    catch(err){
      if(err.data&&err.data.codigo==='PERIODO_CERRADO'){
        if(!await Ui.confirm('Estos meses están cerrados: '+err.data.periodos.join(', ')+'. ¿Desea reemplazar su información con la del archivo?'))throw new Error('Carga cancelada; no se modificó nada.');
        r=await API.post('/api/import',Object.assign({forzar:true},payload));
      }else throw err;
    }
    const prevTab=S.tab;await loadData(true);S.tab=prevTab;
    if(D){D.warn=d.warn;D.skipped=d.skipped}render();
    const adv=(r.advertencias||[]).length+d.skipped.length+d.warn.length;
    msg('Carga completada: '+r.periodos+' mes(es), '+r.filas+' registros'+(r.tiendas_nuevas?', '+r.tiendas_nuevas+' tienda(s) nueva(s)':'')+(adv?' · '+adv+' advertencia(s): '+(r.advertencias||[]).concat(d.skipped,d.warn).slice(0,3).join('; '):'')+'.',adv?'warn':'ok');
  }catch(err){console.error(err);msg('Error al cargar el archivo: '+err.message,'err')}
};
async function loadData(keep){const d=await API.get('/api/dataset');setData(d,'Base de datos Supabase',keep);return d}
function showLogin(){$('app').classList.add('hidden');$('login').classList.remove('hidden');$('lemail').focus()}
function enterApp(){
  $('login').classList.add('hidden');$('app').classList.remove('hidden');
  $('who').textContent=(ME.nombre?ME.nombre+' · ':'')+ME.email+' · '+(isAdmin()?'Administrador':'Lector');
  $('load').classList.toggle('hidden',!isAdmin());
}
$('ltoggle').onclick=()=>{const p=$('lpass');const v=p.type==='password';p.type=v?'text':'password';$('ltoggle').textContent=v?'Ocultar':'Ver'};
$('lform').onsubmit=async e=>{
  e.preventDefault();const b=$('lbtn');$('lerr').textContent='';b.disabled=true;b.textContent='Ingresando…';
  try{ME=await API.login($('lemail').value.trim(),$('lpass').value);$('lpass').value='';enterApp();await loadData()}
  catch(err){
    API.clear();
    $('lerr').textContent=err.status?err.message:'No se pudo conectar con el servidor. Espere un minuto e intente de nuevo (puede estar iniciando).';
  }
  finally{b.disabled=false;b.textContent='Ingresar'}
};
$('logout').onclick=()=>{API.clear();location.reload()};
(async function boot(){
  if(sessionStorage.getItem('at')){
    try{ME=(await API.get('/api/me')).perfil;enterApp();await loadData();return}
    catch(e){console.error(e);API.clear()}
  }
  showLogin();
})();
