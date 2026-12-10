function parseWorkbook(XLSX,wb){
  const MON={ene:1,feb:2,mar:3,abr:4,may:5,jun:6,jul:7,ago:8,sep:9,set:9,oct:10,nov:11,dic:12};
  const N=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
  const stores=[],sidx={},months=[],warn=[],skipped=[],seen={};
  for(const sn of wb.SheetNames){
    const t=N(sn).toLowerCase().replace(/\s/g,'');
    const mt=t.match(/^([a-z]+)(\d{4}|\d{2})$/);
    const mo=mt&&MON[mt[1].slice(0,3)];
    if(!mo){skipped.push(sn+' (nombre no reconocido como mes/año)');continue}
    const y=mt[2].length==2?2000+(+mt[2]):+mt[2];
    const key=y+'-'+mo;
    if(seen[key]){warn.push('Hoja duplicada para '+mo+'/'+y+': se ignora "'+sn+'"');continue}
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:null});
    let h=-1,ti=-1;
    for(let i=0;i<Math.min(rows.length,15)&&h<0;i++){const j=(rows[i]||[]).findIndex(c=>c!=null&&N(c)==='TIENDA');if(j>=0){h=i;ti=j}}
    if(h<0){skipped.push(sn+' (sin columna "Tienda")');continue}
    const hd=rows[h].map(c=>c==null?'':N(c));
    const tm=hd.indexOf('TOTAL MES');
    const dp=hd.indexOf('DEPARTAMENTO'),ud=hd.indexOf('ULTIMO DIA');
    const dc=[];hd.forEach((c,j)=>{const m=c.match(/^DIA\s*(\d+)$/);if(m)dc.push([j,+m[1]])});
    if(tm<0&&!dc.length){skipped.push(sn+' (sin columnas de venta)');continue}
    seen[key]=1;
    const r=[],names=new Set();let last=0,td=null,oth=0,mism=0;
    for(let i=h+1;i<rows.length;i++){
      const row=rows[i];if(!row||row[ti]==null||String(row[ti]).trim()==='')continue;
      const nm=N(row[ti]);
      if(ud>=0&&typeof row[ud]==='number'&&row[ud]>last)last=Math.min(Math.floor(row[ud]),31);
      const ds=dc.reduce((a,[j])=>a+(typeof row[j]==='number'?row[j]:0),0);
      const tv=tm>=0&&typeof row[tm]==='number'?row[tm]:null;
      if(nm==='TOTAL DIA'||nm==='TOTAL'){td=tv!=null?tv:ds;break}
      if(nm.indexOf(' ')<0)continue;
      const v=tv!=null?tv:ds;
      if(nm==='BODEGA ECOMMERCE'||nm==='POS VIRTUAL'){oth+=v;continue}
      if(names.has(nm)){warn.push('Tienda duplicada en hoja "'+sn+'": '+nm+' (se ignora la repetición)');continue}
      names.add(nm);
      if(tv!=null&&dc.length&&Math.abs(tv-ds)>1)mism++;
      let si=sidx[nm];
      if(si==null){si=stores.length;sidx[nm]=si;stores.push({k:nm,n:String(row[ti]).trim(),b:nm.split(' ')[0],dep:dp>=0&&row[dp]!=null?String(row[dp]).trim():''})}else{stores[si].n=String(row[ti]).trim();if(dp>=0&&row[dp]!=null&&String(row[dp]).trim())stores[si].dep=String(row[dp]).trim()}
      r.push([si,Math.round(v*100)/100]);
      for(const[j,d]of dc)if(typeof row[j]==='number'&&row[j]>0&&d>last)last=d;
    }
    months.push({y,m:mo,sh:sn,r,last,dim:new Date(y,mo,0).getDate(),td,oth:Math.round(oth*100)/100,mism});
  }
  months.sort((a,b)=>a.y-b.y||a.m-b.m);
  return{stores,months,warn,skipped};
}
if(typeof module!=='undefined')module.exports={parseWorkbook};