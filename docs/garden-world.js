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
  function art(id,development,night,detail=false){
    const t=themes[id%8],seed=(id*2654435761)>>>0,p=Math.max(0,Math.min(1,development));
    const leaf=night?'#426e62':['#4f8871','#60917a','#698c66','#3e786b','#64946b','#698c79','#548977','#71925d'][id%8];
    const roof=['#bc816a','#668f98','#b28191','#69867d','#bc9d70','#a57e9d','#7f92a6','#9d9669'][id%8];
    const grass=night?'#547866':t[1],windowColor=night?'#ffdda0':'#a9d5d0';
    const paintId='gw-'+id+'-'+Number(!!night)+'-'+(detail?'detail':'tile');
    const paints=`<defs><linearGradient id="${paintId}-leaf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${night?'#638776':'#9cba82'}"/><stop offset=".45" stop-color="${leaf}"/><stop offset="1" stop-color="${night?'#345b52':'#3f7561'}"/></linearGradient><linearGradient id="${paintId}-ground" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="${night?'#759075':'#d1dfb4'}"/><stop offset=".5" stop-color="${grass}"/><stop offset="1" stop-color="${night?'#496c5a':'#9fb985'}"/></linearGradient><linearGradient id="${paintId}-roof" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${roof}"/><stop offset="1" stop-color="${roof}" stop-opacity=".82"/></linearGradient></defs>`;
    const objects=[];
    const tree=(x,y,k)=>{
      const pine=(id+k)%4===0,palm=id%8===4;
      return `<g data-growth="tree" transform="translate(${x} ${y})"><ellipse cy="4" rx="16" ry="7" fill="#254f43" opacity=".13"/><path d="M0 3Q-2-10 0-30" stroke="#8d7455" stroke-width="5" stroke-linecap="round"/>${palm?`<path d="M0-27Q-22-47-30-23Q-16-31 0-27M0-27Q18-51 32-28Q12-34 0-27M0-27Q-3-59-18-48Q-8-43 0-27M0-27Q17-62 23-47Q10-41 0-27" fill="url(#${paintId}-leaf)"/>`:pine?`<path d="M0-64L-16-36H-10L-23-19H-13L-26-5Q0 4 26-5L13-19H23L10-36H16Z" fill="url(#${paintId}-leaf)"/><path d="M0-64L0-1Q14 2 26-5L13-19H23L10-36H16Z" fill="#285d51" opacity=".34"/><path d="M-9-26L-17-15M-4-49L-11-36" stroke="#b6cf94" stroke-width="3" opacity=".6"/>`:`<ellipse cy="-33" rx="22" ry="26" fill="url(#${paintId}-leaf)"/><ellipse cx="-12" cy="-27" rx="13" ry="16" fill="url(#${paintId}-leaf)"/><ellipse cx="14" cy="-28" rx="12" ry="17" fill="url(#${paintId}-leaf)"/><ellipse cx="-7" cy="-43" rx="12" ry="13" fill="#d0dfb3" opacity=".24"/><path d="M8-52Q30-31 12-10Q24-10 26-28Q24-46 8-52" fill="#254f43" opacity=".18"/>${p>=.8&&k%2===0?'<g fill="#f0b5b5"><circle cx="-14" cy="-33" r="3"/><circle cx="2" cy="-46" r="3"/><circle cx="13" cy="-25" r="3"/></g>':''}`}</g>`;
    };
    const house=(x,y,k)=>`<g data-growth="house" transform="translate(${x} ${y})"><ellipse cy="7" rx="34" ry="12" fill="#315747" opacity=".12"/><path d="M-25-34L0-21V12L-25-1Z" fill="${night?'#b3b49a':'#dbc9a8'}"/><path d="M0-21L31-37V-4L0 12Z" fill="${night?'#dad3ac':'#fff0d3'}"/><path d="M-31-35L-7-58L37-38L0-18Z" fill="url(#${paintId}-roof)"/><path d="M-7-58L37-38L0-18L-14-40Z" fill="#fff" opacity=".16"/><path d="M-8-51L23-37M-13-45L14-32M-18-39L5-27" fill="none" stroke="#fff2da" stroke-width=".8" opacity=".22"/><path d="M-31-35L0-18L37-38" fill="none" stroke="#684d42" stroke-opacity=".35" stroke-width="2"/><path d="M-17-48V-62L-10-65L-3-61V-51" fill="#c3ad8f"/><path d="M-10-65V-53L-3-51V-61" fill="#ead8b8"/><path d="M-23-33L-2-22M5-25L28-36" stroke="#fbefce" stroke-width="2" opacity=".6"/><path d="M10 7V-7Q16-17 22-13V1" fill="#8c7760"/><path d="M12 6V-6Q16-12 19-10V2" fill="${night?'#e9ba75':'#637f79'}"/><circle cx="18" cy="-1" r="1" fill="#efda97"/><path d="M-18-27V-13L-8-8V-22Z" fill="${windowColor}"/><path d="M-13-25V-10M-18-20L-8-15" stroke="#faf0d2" stroke-width="1.5"/><path d="M5-22V-13L12-17V-26Z" fill="${windowColor}"/><path d="M-21-11L-7-4V0L-21-7Z" fill="#b08464"/><g fill="#64915f"><circle cx="-19" cy="-12" r="4"/><circle cx="-12" cy="-8" r="4"/></g>${p>=.8?'<g fill="#e7a4a3"><circle cx="-19" cy="-15" r="2.5"/><circle cx="-11" cy="-11" r="2"/></g>':''}${k%2?'<path d="M31-5L39-1L9 15L0 12" fill="#c4b48b"/>':''}</g>`;
    const treeSites=[[99,123],[146,105],[229,111],[280,145],[302,188],[91,194],[132,224],[251,231]];
    const houseSites=[[178,144],[242,176],[166,207],[218,229]];
    const treeCount=p<.2?0:Math.min(8,1+Math.floor((p-.2)*10));
    const houseCount=p<.5?0:Math.min(4,1+Math.floor((p-.5)*6));
    for(let k=0;k<treeCount;k++){const [x,y]=treeSites[k];objects.push({y,svg:tree(x+seed%5,y,k).replace('><ellipse','><g class="land-tree-sway"><ellipse').replace(/<\/g>$/,'</g></g>')});}
    for(let k=0;k<houseCount;k++){const [x,y]=houseSites[k];objects.push({y,svg:house(x,y,k)});}
    if(p>0&&p<.2)objects.push({y:178,svg:'<g data-growth="seed" transform="translate(180 177)"><ellipse cy="7" rx="22" ry="8" fill="#9a8965" opacity=".4"/><ellipse cy="5" rx="15" ry="5" fill="#c3b185"/><path d="M0 5V-16" stroke="#628153" stroke-width="4" stroke-linecap="round"/><path d="M0-5Q-24-4-20-24Q-1-26 0-5M0-12Q4-35 23-28Q25-10 0-12" fill="#83ad6f"/><path d="M0-5L-13-18M0-12L15-23" stroke="#aecb8a" stroke-width="1.5"/></g>'});
    const ambience = night
      ? '<g class="land-stars" fill="#f6e6b9"><circle cx="47" cy="73" r="1.3"/><circle cx="119" cy="28" r="1"/><circle cx="216" cy="52" r="1.4"/><circle cx="324" cy="95" r="1"/></g>'
      : '<g class="land-cloud" fill="#fff" opacity=".55"><path d="M217 67Q210 58 225 54Q232 39 244 49Q259 43 264 58Q277 59 275 67Z"/></g><g class="land-birds" stroke="#7d9886" stroke-width="1.5" fill="none" opacity=".65"><path d="M132 47q5-6 10 0q5-6 10 0M151 36q4-5 8 0q4-5 8 0"/></g>';
    const details = p>=.8 ? (id%3===0
      ? '<g transform="translate(277 185)"><ellipse cy="6" rx="16" ry="8" fill="#456f52" opacity=".13"/><path d="M-12 0V-24M12 0V-24M-18-25H18M-14-30H14M-17-25L-13-30M-5-25L-1-30M7-25L11-30" stroke="#c9b48d" stroke-width="3" fill="none"/><path d="M-16-26Q-5-38 9-28T18-26" stroke="#789b6b" stroke-width="7" fill="none"/><circle cx="-8" cy="-31" r="3" fill="#e8b5b0"/></g>'
      : '<g transform="translate(276 193)"><ellipse cy="7" rx="16" ry="7" fill="#42624e" opacity=".12"/><path d="M-13-5L7 4L17-2L-3-11Z" fill="#c2a77d"/><path d="M-13-5V4M7 4V12M17-2V6" stroke="#8d8364" stroke-width="2"/><path d="M-13-10L7-1M-13-15L7-6M-13-18V-3M7-9V5" stroke="#d6bf94" stroke-width="3"/></g>') : '';
    const shimmer = p>=.3 ? '<g class="land-water" fill="none" stroke="#eef7e6" stroke-width="1.6" opacity=".6"><path d="M103 152q6 4 11 0M111 197q7 5 12 2M126 213q5 4 11 3"/></g>' : '';
    const life = p>=.8 ? (night?'<g class="land-fireflies" fill="#f5df99"><circle cx="91" cy="151" r="1.8"/><circle cx="236" cy="197" r="1.6"/><circle cx="150" cy="219" r="1.5"/></g>':'<g class="land-butterfly" transform="translate(85 182)"><path d="M0 0Q-10-12-9-1Q-7 5 0 0Q9-12 10-2Q8 5 0 0" fill="#f0c18d"/><path d="M0-2V3" stroke="#a68667" stroke-width="1"/></g>') : '';
    const wildlife=p>=.3?'<g class="land-wildlife" aria-hidden="true"><g transform="translate(117 174)"><g class="land-fish"><path d="M-8 0Q0-8 9 0Q0 8-8 0L-14-5V5Z" fill="#e7ad78"/><path d="M-5 1Q2 5 8 0" fill="#f7dbad"/><circle cx="5" cy="-1" r="1" fill="#38544b"/></g><ellipse class="land-splash" rx="12" ry="4" fill="none" stroke="#e2f7ee" stroke-width="1.8"/></g><g transform="translate(82 196)"><g class="land-fox"><path d="M-6 0Q-20-15-27-7Q-24 5-10 5Z" fill="#c88a56"/><path d="M-27-7Q-23-12-19-9L-19 1Q-25 0-27-7" fill="#f8e3bc"/><ellipse cx="1" cy="1" rx="12" ry="6" fill="#d69760"/><path d="M7 0L10-13L16-7L24-5L16 4Z" fill="#d69760"/><path d="M14 0L24-5L19 3L13 5Z" fill="#f8e3bc"/><circle cx="23" cy="-5" r="1.6" fill="#3f4940"/><circle cx="16" cy="-6" r="1" fill="#3f4940"/><path d="M-5 4L-7 11M7 4L10 10" stroke="#806047" stroke-width="3" stroke-linecap="round"/></g></g><g transform="translate(284 216)"><g class="land-bear"><ellipse cx="0" cy="-1" rx="15" ry="10" fill="#94755c"/><circle cx="-14" cy="-6" r="9" fill="#a08565"/><circle cx="-19" cy="-14" r="3.5" fill="#80654f"/><circle cx="-8" cy="-15" r="3.5" fill="#80654f"/><ellipse cx="-20" cy="-3" rx="5" ry="3.5" fill="#c9b18b"/><circle cx="-24" cy="-4" r="1.7" fill="#3f4940"/><circle cx="-17" cy="-8" r="1" fill="#302f27"/><path d="M-8 5L-9 13M9 5L11 13" stroke="#80654f" stroke-width="5" stroke-linecap="round"/></g></g></g>':'';
    const river=p>=.3?`<g class="land-river"><path d="M80 121Q136 139 117 173Q98 204 150 229" fill="none" stroke="${night?'#65775d':'#a5a77c'}" stroke-width="29"/><path d="M80 121Q136 139 117 173Q98 204 150 229" fill="none" stroke="${night?'#9a9c76':'#d4c8a1'}" stroke-width="24"/><path d="M78 114C105 129 135 137 124 160C119 174 105 182 114 197C123 211 137 218 157 225L146 237C119 224 99 211 99 194C96 176 115 165 110 151C106 140 88 132 76 127Z" fill="${night?'#326975':'#438f9a'}"/><path d="M80 120C105 134 127 140 119 158C112 176 103 182 109 194C117 211 136 224 150 230" fill="none" stroke="${night?'#4c9699':'#75bcb5'}" stroke-width="10"/><path d="M84 123Q123 140 118 153M109 184Q106 204 144 225" fill="none" stroke="${night?'#7db7ac':'#b1d9c5'}" stroke-width="3" opacity=".75"/><path d="M87 129Q110 139 114 150M107 195Q117 213 143 225" fill="none" stroke="#244e63" stroke-width="2.5" opacity=".25"/><path class="land-reflection" d="M95 137l12 6m-1 50l13 7m10 18l12 6" fill="none" stroke="#eff4d7" stroke-width="5" opacity=".2"/><path class="land-river-streak" d="M84 120Q134 140 116 171Q98 201 150 229" fill="none" stroke="#d6eee4" stroke-width="1.1" stroke-dasharray="11 28" opacity=".65"/><g fill="${night?'#6f8275':'#9aab91'}"><ellipse cx="120" cy="161" rx="5" ry="3"/><ellipse cx="105" cy="192" rx="4" ry="2.5"/><ellipse cx="134" cy="218" rx="4" ry="2"/></g><g fill="${night?'#a3b4a1':'#d6d7b8'}"><ellipse cx="119" cy="159" rx="4" ry="2"/><ellipse cx="104" cy="190" rx="3" ry="1.7"/></g><g class="land-bank-ripples" fill="none" stroke="#e5f2dc" stroke-width="1.2" opacity=".65"><path d="M115 163q7 6 12 1M100 194q6 5 10 2M130 220q5 4 9 2"/></g><g stroke="${night?'#688970':'#7b9d64'}" stroke-width="1.6" fill="none" stroke-linecap="round"><path d="M93 152q-9-12-6-15m6 15q-2-16 3-20m-3 20q6-11 12-12M98 203q-8-8-11-5m11 5q-4-11-1-16M153 221q3-12 9-13m-9 13q-4-12-1-15"/></g></g>`:'';

    objects.sort((a,b)=>a.y-b.y);
    return `<svg class="world-land-art" viewBox="0 0 360 290" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${paints}<rect width="360" height="290" rx="24" fill="${night?'#193b3b':'#edf2e8'}"/><circle cx="294" cy="46" r="38" fill="${night?'#e1d6a8':'#f5dfad'}" opacity=".09"/><circle cx="294" cy="46" r="27" fill="${night?'#e1d6a8':'#f5dfad'}" opacity=".13"/><circle cx="294" cy="46" r="18" fill="${night?'#f3e2ae':'#f1deb0'}"/>${night?'<circle cx="302" cy="40" r="16" fill="#193b3b"/><g fill="#bed1ba"><circle cx="74" cy="36" r="1.5"/><circle cx="159" cy="53" r="1.5"/><circle cx="232" cy="27" r="1.5"/></g>':'<path class="land-cloud-near" d="M47 61Q40 49 56 47Q62 28 78 39Q93 34 99 49Q115 48 114 61" fill="#fff" opacity=".8"/>'}${ambience}<path d="M0 116Q44 83 91 111T190 102T280 107T360 91V290H0Z" fill="${night?'#36554b':'#cbdcc8'}" opacity=".18"/><ellipse cx="184" cy="257" rx="145" ry="18" fill="#1f4c40" opacity=".13"/><path d="M33 165Q29 148 46 137L149 81Q177 66 205 81L318 143Q339 154 327 174V195Q329 206 312 216L213 271Q185 284 157 271L47 211Q32 203 33 190Z" fill="${night?'#5a6f55':'#afad80'}"/><path d="M33 169L171 243Q185 251 202 242L328 171V195Q329 206 312 216L213 271Q185 284 157 271L47 211Q32 203 33 190Z" fill="${night?'#4a6654':'#929c70'}"/><path d="M46 137L149 81Q177 66 205 81L318 143Q341 157 319 174L213 236Q184 252 157 237L47 178Q22 160 46 137Z" fill="url(#${paintId}-ground)"/><path d="M47 140L154 85Q180 73 202 86L315 147" fill="none" stroke="${night?'#90a482':'#e1e8be'}" stroke-width="4" opacity=".75"/><path d="M55 183L158 240Q183 253 208 242" fill="none" stroke="#c7cca0" stroke-width="2" opacity=".45"/><path d="M81 159Q128 128 179 150T285 178" fill="none" stroke="${night?'#648773':'#a4be8c'}" stroke-width="30" opacity=".35"/>${river}${p>=.5?'<path d="M144 110Q196 150 164 183T238 215" fill="none" stroke="#d8cdab" stroke-width="13"/><path d="M145 110Q197 150 165 183T238 215" fill="none" stroke="#f0e4c5" stroke-width="8"/><g transform="translate(117 173) rotate(15)"><path d="M-18 0Q0-13 18 0V10Q0-3-18 10Z" fill="#ad8e68"/><path d="M-18-3Q0-16 18-3M-18-7V9M0-14V1M18-7V9" stroke="#f3dfb8" stroke-width="2.5" fill="none"/></g>':''}<g fill="${night?'#8c9d7c':'#d7dbb4'}"><ellipse cx="70" cy="170" rx="6" ry="3"/><ellipse cx="265" cy="119" rx="5" ry="3"/><ellipse cx="284" cy="215" rx="7" ry="3"/></g>${p>=.3?'<path class="land-flow" d="M84 120Q134 140 116 171Q98 201 150 229" fill="none" stroke="#eef8ec" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 18" opacity=".7"/>':''}${shimmer}${objects.map(o=>o.svg).join('')}${details}${life}${wildlife}${p>=.8?'<g data-growth="flowers"><g stroke="#68905f" stroke-width="2"><path d="M73 202v-9m8 14v-10m186 33v-10m9 5v-9"/></g><g fill="#f0b3aa"><circle cx="73" cy="192" r="4"/><circle cx="82" cy="197" r="3.5"/><circle cx="267" cy="220" r="4"/><circle cx="276" cy="216" r="3"/></g></g>':''}${p===1?'<g data-growth="complete" transform="translate(203 177)"><ellipse cy="6" rx="16" ry="9" fill="#adad86"/><ellipse cy="2" rx="16" ry="8" fill="#f1e5c5"/><ellipse rx="11" ry="5" fill="#82bcb8"/><path d="M0 0V-15" stroke="#eee2bf" stroke-width="5"/><ellipse cy="-15" rx="9" ry="4" fill="#f6edcf"/><path d="M-6-13Q-13-9-8-1M6-13Q13-9 8-1" stroke="#c9e7da" stroke-width="2" fill="none"/></g>':''}</svg>`;
  }

  function mount(host,{points,night,onSelect,view={}}){
    let district=null, size=184, cx=0,cy=0,selected=0,drag=null, moved=false,frame=0,scrollFrame=0;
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
        const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
        // Scroll only this page to the selected plot's heading, never its ancestors.
        const show=detail.querySelector('.plot-showcase')||detail;
        show.focus?.({preventScroll:true});
        if(scrollFrame)cancelAnimationFrame(scrollFrame);
        scrollFrame=requestAnimationFrame(()=>{
          scrollFrame=0;
          if(show.isConnected)root.scrollTo({top:Math.max(0,root.scrollY+show.getBoundingClientRect().top-24),behavior});
        });
        const back=detail.querySelector('[data-return-map]');
        if(back)back.onclick=()=>{root.scrollTo({top:Math.max(0,root.scrollY+map.getBoundingClientRect().top-24),behavior});map.focus({preventScroll:true});};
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
    return ()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame);if(scrollFrame)cancelAnimationFrame(scrollFrame);};
  }
  const api={COUNT,threshold,unlocked,plots,districtProgress,plotProgress,position,index,visible,art,mount};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(root)root.GardenWorld=api;
})(typeof window!=='undefined'?window:null);
