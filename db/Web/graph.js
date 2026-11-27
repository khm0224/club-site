'use strict';
// Native SVG diagram; no libraries, network requests, or build step.
window.DBGraph = (() => {
 const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let mode='all',onlySelected=true,context=null,positions=new Map(),edges=[],world={w:2100,h:1400};
 let camera={x:0,y:0,w:2100,h:1400},drag=null,suppressClick=false,signature='',edgeSelected=null;
 const nodeW=282,nodeH=90;
 const colors=['#4338ca','#0369a1','#7c3aed','#0f766e','#b45309','#be185d'];
 function buildEdges(schema){
  const result=new Map();
  for(const t of schema.tables)for(const ref of t.refs){
   const key=t.name+'|'+ref.table;
   if(!result.has(key))result.set(key,{key,from:t.name,to:ref.table,refs:[]});
   result.get(key).refs.push(ref);
  }
  return [...result.values()];
 }
 function layout(names,ctx){
  const visible=new Set(names);positions=new Map();let zones='';
  if(mode==='focus'){
   const incoming=[...new Set(edges.filter(e=>e.to===ctx.selected&&visible.has(e.from)).map(e=>e.from))];
   const outgoing=[...new Set(edges.filter(e=>e.from===ctx.selected&&visible.has(e.to)).map(e=>e.to))];
   const rows=Math.max(incoming.length,outgoing.length,1),h=Math.max(560,rows*122+130);
   world={w:1260,h};
   const add=(arr,x)=>arr.forEach((name,i)=>positions.set(name,{x,y:100+(h-180-arr.length*122)/2+i*122}));
   add(incoming,35);add(outgoing,940);positions.set(ctx.selected,{x:490,y:h/2-45});
   zones=`<text class="zone-caption" x="35" y="42">이 테이블을 참조하는 쪽</text><text class="zone-caption" x="490" y="42">선택한 테이블</text><text class="zone-caption" x="940" y="42">이 테이블이 참조하는 쪽</text>`;
  }else{
   const gs=ctx.groups.filter(g=>g.names.some(n=>visible.has(n)));
   const cols=gs.length===1?1:Math.min(3,gs.length);
   let maxRows=0;
   gs.forEach((g,i)=>{
    const ns=g.names.filter(n=>visible.has(n)),x=24+(i%cols)*670,y=25+Math.floor(i/cols)*610;
    maxRows=Math.max(maxRows,Math.floor(i/cols)+1);
    const color=colors[ctx.groups.indexOf(g)];
    zones+=`<rect class="zone-bg" x="${x}" y="${y}" width="644" height="580" rx="18"/><rect x="${x+22}" y="${y+23}" width="5" height="25" rx="2" fill="${color}"/><text class="zone-title" x="${x+40}" y="${y+44}">${escape(g.title)}</text><text class="zone-sub" x="${x+22}" y="${y+76}">${escape(g.desc)}</text>`;
    ns.forEach((n,j)=>positions.set(n,{x:x+24+(j%2)*304,y:y+107+Math.floor(j/2)*115}));
   });
   world={w:cols*670+28,h:maxRows*610+25};
  }
  return zones;
 }
 function curve(a,b,index){
  let p,q;
  const ax=a.x+nodeW/2,ay=a.y+nodeH/2,bx=b.x+nodeW/2,by=b.y+nodeH/2;
  if(Math.abs(bx-ax)>Math.abs(by-ay)*.7){
   const right=bx>ax;p={x:a.x+(right?nodeW:0),y:ay};q={x:b.x+(right?0:nodeW),y:by};
   const bend=Math.max(65,Math.abs(q.x-p.x)*.45),direction=right?1:-1;
   return {d:`M ${p.x} ${p.y} C ${p.x+bend*direction} ${p.y}, ${q.x-bend*direction} ${q.y}, ${q.x} ${q.y}`,x:(p.x+q.x)/2,y:(p.y+q.y)/2};
  }
  const down=by>ay;p={x:ax,y:a.y+(down?nodeH:0)};q={x:bx,y:b.y+(down?0:nodeH)};
  const bend=Math.max(45,Math.abs(q.y-p.y)*.45),direction=down?1:-1;
  return {d:`M ${p.x} ${p.y} C ${p.x} ${p.y+bend*direction}, ${q.x} ${q.y-bend*direction}, ${q.x} ${q.y}`,x:(p.x+q.x)/2,y:(p.y+q.y)/2};
 }
 function render(ctx){
  context=ctx;edges=buildEdges(ctx.schema);
  const related=new Set([ctx.selected,...edges.filter(e=>e.from===ctx.selected||e.to===ctx.selected).flatMap(e=>[e.from,e.to])]);
  const names=mode==='focus'?[...new Set([ctx.selected,...ctx.names.filter(n=>related.has(n))])]:ctx.names;
  const newSignature=mode+'|'+names.join('|');const zones=layout(names,ctx);
  const shown=edges.filter(e=>positions.has(e.from)&&positions.has(e.to)&&(mode==='focus'?(e.from===ctx.selected||e.to===ctx.selected):!onlySelected||e.from===ctx.selected||e.to===ctx.selected));
  if(edgeSelected&&!shown.some(e=>e.key===edgeSelected))edgeSelected=null;
  const lineHTML=shown.map((edge,i)=>{
   const active=edge.from===ctx.selected||edge.to===ctx.selected,path=curve(positions.get(edge.from),positions.get(edge.to),i);
   const selected=edge.key===edgeSelected,kind=edge.from===ctx.selected?'outgoing':'incoming';
   const title=edge.refs.map(r=>`${edge.from}.${r.column} → ${edge.to}.${r.targetColumn}`).join('\n');
   return `<g class="graph-edge ${active?kind:'muted'} ${selected?'edge-selected':''}" data-edge="${escape(edge.key)}" role="button" tabindex="0" aria-label="${escape(title)}"><title>${escape(title)}</title><path class="edge-hit" d="${path.d}"/><path class="edge-line" d="${path.d}" marker-end="url(#arrow-${active?kind:'muted'})"/>${selected?`<circle cx="${path.x}" cy="${path.y}" r="7" fill="#4338ca"/>`:''}</g>`;
  }).join('');
  const nodeHTML=[...positions].map(([name,pos])=>{
   const g=ctx.groups.find(g=>g.names.includes(name)),color=colors[ctx.groups.indexOf(g)],selected=name===ctx.selected;
   const pk=ctx.schema.tables.find(t=>t.name===name).columns.filter(c=>c.primary).map(c=>c.name).join(', ');
   return `<g class="graph-node ${selected?'node-selected':''}" transform="translate(${pos.x} ${pos.y})"><foreignObject width="${nodeW}" height="${nodeH}"><button xmlns="http://www.w3.org/1999/xhtml" class="diagram-table table-card ${selected?'selected':''}" style="--node-color:${color}" data-table="${name}" aria-pressed="${selected}"><span class="diagram-role">${escape(ctx.meta[name][0])}</span><span class="diagram-name">${escape(name)}</span><span class="diagram-pk">PK · ${escape(pk)}</span></button></foreignObject></g>`;
  }).join('');
  document.querySelector('#groups').innerHTML=names.length?`<svg id="diagram-svg" class="diagram-svg" viewBox="${camera.x} ${camera.y} ${camera.w} ${camera.h}" aria-label="테이블 참조 관계도"><defs>${['incoming','outgoing','muted'].map(k=>`<marker id="arrow-${k}" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${k==='incoming'?'#4338ca':k==='outgoing'?'#0284c7':'#94a3b8'}"/></marker>`).join('')}</defs>${zones}<g class="edges">${lineHTML}</g>${nodeHTML}</svg>`:'<div class="empty">일치하는 테이블이 없습니다. 검색어나 영역을 바꿔 보세요.</div>';
  document.querySelector('#graph-status').textContent=`${positions.size}개 테이블 · ${shown.length}개 참조 연결`;
  document.querySelectorAll('[data-graph-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.graphMode===mode);b.setAttribute('aria-pressed',String(b.dataset.graphMode===mode));});
  document.querySelector('#edge-scope').checked=onlySelected;
  document.querySelector('#edge-scope').disabled=mode==='focus';
  if(newSignature!==signature){signature=newSignature;fit();}else applyCamera();
  showEdge();return {nodes:positions.size,edges:shown.length};
 }
 function applyCamera(){
  const svg=document.querySelector('#diagram-svg');if(svg)svg.setAttribute('viewBox',`${camera.x} ${camera.y} ${camera.w} ${camera.h}`);
  document.querySelector('#zoom-value').textContent=Math.round(world.w/camera.w*100)+'%';
 }
 function fit(){
  const viewport=document.querySelector('#groups');const aspect=(viewport.clientWidth||1000)/(viewport.clientHeight||720);
  let w=world.w+40,h=w/aspect;if(h<world.h+40){h=world.h+40;w=h*aspect;}
  camera={x:(world.w-w)/2,y:(world.h-h)/2,w,h};applyCamera();
 }
 function zoom(factor,cx=.5,cy=.5){
  const w=Math.max(280,Math.min(world.w*5,camera.w*factor)),h=w*camera.h/camera.w;
  camera={x:camera.x+(camera.w-w)*cx,y:camera.y+(camera.h-h)*cy,w,h};applyCamera();
 }
 function showEdge(){
  const el=document.querySelector('#edge-detail'),edge=edges.find(e=>e.key===edgeSelected);
  el.innerHTML=edge?`<strong>${escape(edge.from)} → ${escape(edge.to)}</strong><span>외래 키 컬럼 → 참조 컬럼 · ${edge.refs.length}개 매핑</span>${edge.refs.map(r=>`<code>${escape(r.column)} → ${escape(r.targetColumn)}</code>`).join('')}<small>첨부 스키마의 컬럼 매핑입니다. 여러 매핑은 복합 외래 키의 일부일 수 있습니다.</small>`:'<strong>연결선을 클릭하면 연결 컬럼을 확인할 수 있습니다.</strong><span>화살표 방향: 외래 키를 가진 테이블 → 참조 대상 테이블</span>';
 }
 function init(){
  const viewport=document.querySelector('#groups');
  document.querySelector('#graph-tools').addEventListener('click',e=>{
   const button=e.target.closest('button');if(!button)return;
   if(button.dataset.graphMode){mode=button.dataset.graphMode;render(context);}
   if(button.dataset.graphZoom==='in')zoom(.78);
   if(button.dataset.graphZoom==='out')zoom(1.28);
   if(button.dataset.graphZoom==='fit')fit();
  });
  document.querySelector('#edge-scope').addEventListener('change',e=>{onlySelected=e.target.checked;render(context);});
  const chooseEdge=target=>{const edge=target.closest('[data-edge]');if(edge){edgeSelected=edge.dataset.edge;render(context);}};
  viewport.addEventListener('click',e=>{if(suppressClick){suppressClick=false;return;}chooseEdge(e.target);});
  viewport.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){if(e.target.closest('[data-edge]')){e.preventDefault();chooseEdge(e.target);}}});
  viewport.addEventListener('wheel',e=>{e.preventDefault();const rect=viewport.getBoundingClientRect();zoom(e.deltaY>0?1.12:.89,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);},{passive:false});
  viewport.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button')||e.target.closest('[data-edge]'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,cam:{...camera},moved:false};viewport.setPointerCapture(e.pointerId);viewport.classList.add('panning');});
  viewport.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved ||= Math.abs(dx)+Math.abs(dy)>4;camera.x=drag.cam.x-dx*camera.w/viewport.clientWidth;camera.y=drag.cam.y-dy*camera.h/viewport.clientHeight;applyCamera();});
  const end=e=>{if(drag&&drag.id===e.pointerId){suppressClick=drag.moved;drag=null;viewport.classList.remove('panning');if(viewport.hasPointerCapture(e.pointerId))viewport.releasePointerCapture(e.pointerId);}};
  viewport.addEventListener('pointerup',end);viewport.addEventListener('pointercancel',e=>{end(e);drag=null;});
 }
 return {init,render,buildEdges};
})();
