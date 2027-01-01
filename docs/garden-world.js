// A deterministic world: no map tiles, images, coordinates or visits stored remotely.
(function(root){
  'use strict';
  const COUNT=10000, WIDTH=10;
  const themes=[['وادي الزيتون','#b7d2a4','#598b61','🫒'],['ضفاف النهر','#a9d5c7','#438c8c','💧'],['بساتين الرمان','#dbceb1','#b77879','🌸'],['تلال الصنوبر','#a6c5b1','#487660','🌲'],['واحة النخيل','#e2d0a2','#a58d56','🌴'],['حدائق الورد','#d9c8ce','#b77f9d','🌹'],['مرتفعات السحاب','#bacfdf','#708ea8','⛰️'],['مروج النور','#cbdba5','#8a9c57','🌼']];
  const threshold=i=>600*i+400*i*i;
  const unlocked=points=>Math.min(COUNT,Math.floor((-600+Math.sqrt(360000+1600*Math.max(0,points)))/800)+1);
  const plots=i=>4+4*i;
  function districtProgress(points,id){
    const total=plots(id),start=threshold(id),span=threshold(id+1)-start;
    const completed=Math.min(total,Math.max(0,Math.floor((points-start)*total/span)));
    return {total,completed,current:completed<total?completed:null};
  }
  function plotProgress(points,id,plot){
    const total=plots(id),base=threshold(id),span=threshold(id+1)-base;
    const start=base+Math.ceil(span*plot/total),end=base+Math.ceil(span*(plot+1)/total);
    const progress=Math.max(0,Math.min(1,(points-start)/(end-start)));
    const status=points>=end?'complete':plot===districtProgress(points,id).current&&points>=base?'active':'waiting';
    const stage=progress===1?'اكتملت الأرض ✓':progress>=.8?'حديقة مزهرة':progress>=.5?'بيت وحديقة':progress>=.2?'أشجار عم تكبر':progress>0?'بذور جديدة':'أرض فاضية';
    return {start,end,progress,status,stage,remaining:Math.max(0,end-points)};
  }
  const position=i=>({x:Math.floor(i/WIDTH)%2 ? WIDTH-1-i%WIDTH : i%WIDTH,y:Math.floor(i/WIDTH)});
  const index=(x,y)=>y*WIDTH+(y%2?WIDTH-1-x:x);
  const name=i=>themes[i%themes.length][0]+' · '+(i+1).toLocaleString('ar-EG');
  function visible(cx,cy,width,height,size,cols,rows){
    const out=[];
    for(let y=Math.max(0,Math.floor(cy-height/(2*size))-1);y<=Math.min(rows-1,Math.ceil(cy+height/(2*size))+1);y++)
      for(let x=Math.max(0,Math.floor(cx-width/(2*size))-1);x<=Math.min(cols-1,Math.ceil(cx+width/(2*size))+1);x++)out.push({x,y});
    return out;
  }
  function art(id,development,night){
    const t=themes[id%8],seed=(id*2654435761)>>>0;
    development=Math.max(0,Math.min(1,development));
    let shapes='';
    for(let k=0;k<16;k++){
      const x=27+(k%4)*42+((seed+k*13)%13),y=37+Math.floor(k/4)*30;
      if(k<8 && development>=.5 && k<Math.min(8,1+Math.floor((development-.5)*14)))shapes+=`<g data-growth="house" transform="translate(${x} ${y})"><path d="M-10 0V-15H11V0Z" fill="#fff0d0"/><path d="M-14-15L0-27L15-15Z" fill="${t[2]}"/><path d="M-2 0V-8H3V0" stroke="#9c7d59" stroke-width="4"/><rect x="5" y="-12" width="3" height="4" fill="${night?'#ffdc76':'#8abfc4'}"/></g>`;
      if(k>=8 && development>=.2 && k-8<Math.min(8,1+Math.floor((development-.2)*12)))shapes+=`<g data-growth="tree" transform="translate(${x} ${y})"><path d="M0 1V-15" stroke="#85724d" stroke-width="3"/><${id%3===0?'path d="M0-30L-11-8H11Z"':'ellipse cy="-17" rx="10" ry="13"'} fill="${k%2?t[2]:'#78a676'}"/></g>`;
    }
    if(development>0 && development<.2)shapes+='<g data-growth="seed" transform="translate(105 92)"><ellipse cy="12" rx="20" ry="6" fill="#ad9b75"/><path d="M0 12V-7" stroke="#5b8851" stroke-width="3"/><path d="M0 0Q-20-1-12-15Q1-13 0 0M0-5Q4-24 17-17Q21-5 0-5" fill="#77a45c"/></g>';
    if(development>=.8)shapes+='<g data-growth="flowers" fill="#efadc2"><circle cx="28" cy="147" r="4"/><circle cx="40" cy="150" r="3"/><circle cx="190" cy="60" r="4"/><circle cx="199" cy="69" r="3"/></g>';
    return `<svg viewBox="0 0 220 170" aria-hidden="true"><rect x="2" y="2" width="216" height="166" rx="25" fill="${night?'#36574f':t[1]}"/>${development>=.3?'<path d="M-10 110Q85 30 230 100" fill="none" stroke="#a3d2d5" stroke-width="21"/>':''}${development>=.5?'<path d="M20 154Q100 100 200 20M20 60L205 134" fill="none" stroke="#eddfba" stroke-width="9"/>':''}${shapes}${development===1?'<g data-growth="complete"><circle cx="170" cy="135" r="13" fill="#ede2c5"/><circle cx="170" cy="135" r="8" fill="#8dc8cb"/></g>':''}</svg>`;
  }
  function mount(host,{points,night,onSelect,view={}}){
    let district=null, size=184, cx=0,cy=0,selected=0,drag=null, moved=false,frame=0;
    const count=unlocked(points),frontier=count-1;
    let start=position(frontier);cx=start.x;cy=start.y;
    if(view.ready){district=Number.isInteger(view.district)&&view.district>=0&&view.district<count?view.district:null;size=view.size||184;cx=view.cx||0;cy=view.cy||0;}
    host.innerHTML=`<div class="world-toolbar"><button class="btn sm ghost" data-world="back">🌍 الخريطة</button><button class="btn sm ghost" data-world="frontier">📍 آخر حيّ مفتوح</button><button class="btn sm ghost" data-world="minus" aria-label="تصغير الخريطة">−</button><button class="btn sm ghost" data-world="plus" aria-label="تكبير الخريطة">＋</button></div><div class="world-heading" aria-live="polite"></div><div class="world-plot-progress" aria-live="polite"></div><button class="btn sm ghost world-current" data-world="current">🌱 روح للأرض الحالية</button><div class="world-map" tabindex="0" role="region" aria-label="خريطة الحديقة. اسحب للتنقّل أو استعمل مفاتيح الأسهم"><div class="world-tiles"></div><div class="world-compass" aria-hidden="true">ش ↑</div></div><div class="world-arrows" dir="ltr"><button class="btn sm ghost" data-world="left" aria-label="غرب">←</button><button class="btn sm ghost" data-world="up" aria-label="شمال">↑</button><span>اسحب الخريطة للاستكشاف</span><button class="btn sm ghost" data-world="down" aria-label="جنوب">↓</button><button class="btn sm ghost" data-world="right" aria-label="شرق">→</button></div><div class="world-detail" aria-live="polite"></div>`;
    const map=host.querySelector('.world-map'),tiles=host.querySelector('.world-tiles'),heading=host.querySelector('.world-heading'),detail=host.querySelector('.world-detail');
    function bounds(){const total=district===null?COUNT:plots(district);return {cols:district===null?WIDTH:Math.ceil(Math.sqrt(total)),total,rows:district===null?COUNT/WIDTH:Math.ceil(total/Math.ceil(Math.sqrt(total)))};}
    function draw(){
      frame=0;if(!host.isConnected)return;
      const b=bounds(),w=map.clientWidth||340,h=map.clientHeight||420;
      cx=Math.max(0,Math.min(b.cols-1,cx));cy=Math.max(0,Math.min(b.rows-1,cy));
      Object.assign(view,{ready:true,district,size,cx,cy});
      heading.textContent=district===null?`🌍 ${count.toLocaleString('ar-EG')} حيّ مفتوح من ١٠٬٠٠٠ · النقاط تفتح الأحياء ولا تُخصم`:`${themes[district%8][3]} ${name(district)} · ${plots(district).toLocaleString('ar-EG')} مساحة للاستكشاف`;
      const progressDistrict=district===null?frontier:district, dp=districtProgress(points,progressDistrict);
      const current=dp.current===null?null:plotProgress(points,progressDistrict,dp.current);
      host.querySelector('.world-plot-progress').innerHTML=current?`<b>الأرض ${(dp.current+1).toLocaleString('ar-EG')} من ${dp.total.toLocaleString('ar-EG')} · ${current.stage}</b><span>${dp.completed.toLocaleString('ar-EG')} مكتملة · باقي ${current.remaining.toLocaleString('ar-EG')} نقطة لاكتمال هالأرض</span><progress max="100" value="${Math.floor(current.progress*100)}" aria-label="تعمير الأرض الحالية"></progress>`:`<b>✓ كل أراضي هالحيّ مكتملة</b>`;
      tiles.innerHTML=visible(cx,cy,w,h,size,b.cols,b.rows).map(({x,y})=>{
        const i=district===null?index(x,y):y*b.cols+x;if(i>=b.total)return '';
        const locked=district===null&&i>=count,id=district===null?i:district;
        const plot= district===null?null:plotProgress(points,district,i);
        const development=plot?plot.progress:Math.min(1,Math.max(0,(points-threshold(id))/(threshold(id+1)-threshold(id))));
        return `<button type="button" class="world-tile ${locked?'is-locked':plot?'plot-'+plot.status:''}" data-tile="${i}" style="width:${size-12}px;height:${size-12}px;left:${w/2+(x-cx)*size-size/2}px;top:${h/2+(y-cy)*size-size/2}px" aria-label="${locked?'مقفل: ':''}${district===null?name(i):'مساحة '+(i+1)}">${locked?'<div class="world-fog"><span>☁️</span><b>🔒 أرض خلف الغيوم</b><small>'+threshold(i).toLocaleString('ar-EG')+' نقطة</small></div>':art(district===null?i:district*101+i,development,night)+`<b>${district===null?name(i):'مساحة '+(i+1).toLocaleString('ar-EG')}</b><small>${district===null?plots(i).toLocaleString('ar-EG')+' مساحة · اضغط للدخول':plot.status==='complete'?'✓ مكتملة':plot.status==='waiting'?'أرض فاضية · دورها جايي':plot.stage+' · '+Math.floor(plot.progress*100)+'٪'}</small>`}</button>`;
      }).join('');
      host.querySelector('[data-world="back"]').disabled=district===null;
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
    function select(i){
      if(district===null){
        if(i>=count){detail.innerHTML=`<div class="world-locked-note">☁️ ${name(i)}<br>باقي <b>${(threshold(i)-points).toLocaleString('ar-EG')}</b> نقطة ليروح الغيم. كمّل على مهلك 🌱</div>`;return;}
        district=i;const active=districtProgress(points,i).current??plots(i)-1,cols=Math.ceil(Math.sqrt(plots(i)));cx=active%cols;cy=Math.floor(active/cols);detail.innerHTML='';draw();
      }else{
        selected=i;const growth=plotProgress(points,district,i);
        onSelect(detail,{district,plot:selected,growth,title:name(district)+' — مساحة '+(i+1).toLocaleString('ar-EG')});
        detail.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }
    }
    tiles.onclick=e=>{const tile=e.target.closest('[data-tile]');if(tile&&(!moved||e.detail===0))select(+tile.dataset.tile);};
    map.onpointerdown=e=>{if(e.button!==0)return;moved=false;drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy};};
    map.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>7){moved=true;map.setPointerCapture(e.pointerId);}if(moved){cx=drag.cx-dx/size;cy=drag.cy-dy/size;schedule();}};
    map.onpointerup=map.onpointercancel=e=>{if(drag?.id===e.pointerId)drag=null;};
    function command(action){
      detail.innerHTML='';
      if(action==='back'){start=position(district??frontier);district=null;cx=start.x;cy=start.y;}
      if(action==='frontier'){district=null;start=position(frontier);cx=start.x;cy=start.y;}
      if(action==='current'){district=frontier;const active=districtProgress(points,district).current??plots(district)-1,cols=Math.ceil(Math.sqrt(plots(district)));cx=active%cols;cy=Math.floor(active/cols);draw();select(active);return;}
      if(action==='plus')size=Math.min(240,size+24);if(action==='minus')size=Math.max(136,size-24);
      if(action==='left')cx--;if(action==='right')cx++;if(action==='up')cy--;if(action==='down')cy++;
      draw();
    }
    host.querySelectorAll('[data-world]').forEach(button=>button.onclick=()=>command(button.dataset.world));
    map.onkeydown=e=>{const action={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];if(action){e.preventDefault();command(action);}};
    let observer;
    if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>{if(!host.isConnected){observer.disconnect();return;}schedule();});observer.observe(map);}
    draw();
    return ()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame);};
  }
  const api={COUNT,threshold,unlocked,plots,districtProgress,plotProgress,position,index,visible,art,mount};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(root)root.GardenWorld=api;
})(typeof window!=='undefined'?window:null);
