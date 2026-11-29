// Optional local verification: node verify.js. No dependencies or database access.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const elements = new Map();
const listeners = new Map();
const element = key => {
  if (!elements.has(key)) elements.set(key, {
    innerHTML:'',textContent:'',value:'',hidden:false,
    attributes:{},clientWidth:1000,clientHeight:700,
    classList:{add(){},remove(){},toggle(){},contains(){return false;}},setAttribute(name,value){this.attributes[name]=value;},
    setPointerCapture(){},hasPointerCapture(){return false;},releasePointerCapture(){},
    addEventListener(type,fn){listeners.set(key+':'+type,fn);},focus(){}
  });
  return elements.get(key);
};
const context = vm.createContext({window:{},console,
  document:{querySelector:element,querySelectorAll:()=>[],addEventListener(type,fn){listeners.set('document:'+type,fn);}},
  matchMedia:()=>({matches:false})
});
vm.runInContext(fs.readFileSync(path.join(__dirname,'schema-data.js'),'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'column-help.js'),'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'graph.js'),'utf8'), context);
let app = fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
app = app.replace(/\}\)\(\);\s*$/, 'globalThis.testing={scenarios,tables,dataAt,selectTable};})();');
vm.runInContext(app, context);
const {scenarios,tables} = context.testing;
const click = dataset => listeners.get('document:click')({target:{closest:()=>({dataset})}});
assert.equal(tables.size,33);
for(const table of tables.values())for(const col of table.columns){
  const help=context.window.DBColumnHelp.get(table.name,col.name);
  assert.ok(help.label&&/[가-힣]/.test(help.label),'Missing Korean label: '+table.name+'.'+col.name);
}
assert.equal((element('#groups').innerHTML.match(/class="graph-node/g)||[]).length,33);
const expectedEdges=new Set();
for(const t of tables.values())for(const ref of t.refs)expectedEdges.add(t.name+'|'+ref.table);
assert.equal(context.window.DBGraph.buildEdges(context.window.DB_SCHEMA).length,expectedEdges.size);
assert.ok(element('#groups').innerHTML.includes('marker-end="url(#arrow-'));
let operations = 0, steps = 0;
for (const scenario of scenarios) {
  click({scenario:scenario.id});
  assert.equal(context.testing.dataAt().length,0);
  const inserted = new Set();
  for (const stage of scenario.steps) {
    for (const op of stage.ops) {
      operations++;
      const table=tables.get(op.table);
      const pk=table.columns.find(c=>c.primary).name;
      const key=op.table+':'+op.data[pk];
      if(op.kind==='UPDATE') assert.ok(inserted.has(key),'UPDATE before INSERT: '+key);
      else {assert.ok(!inserted.has(key),'Duplicate primary key: '+key);inserted.add(key);}
      for (const [name,value] of Object.entries(op.data)) {
        const col=table.columns.find(c=>c.name===name);
        assert.ok(col,op.table+'.'+name);
        const enumPart=col.definition.match(/ARRAY\[([^\]]+)\]/);
        if(enumPart&&value!==null){
          const allowed=[...enumPart[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
          assert.ok(allowed.includes(value),op.table+'.'+name+' invalid enum '+value);
        }
      }
    }
    click({action:'next'});steps++;
    assert.ok(element('#records').innerHTML.includes('record-head'));
    assert.ok(context.testing.dataAt().length>0);
  }
  const end=JSON.stringify(context.testing.dataAt());
  click({action:'next'});
  assert.equal(JSON.stringify(context.testing.dataAt()),end,'Next must stop at final step');
  click({action:'prev'});click({action:'next'});
  assert.equal(JSON.stringify(context.testing.dataAt()),end,'Back and forward must be deterministic');
  click({action:'reset'});
  assert.equal(context.testing.dataAt().length,0);
}
// Check the distinct collection triggers and the payout prerequisite.
for(const [id,method] of [['prepaid','PREPAID'],['receipt','RECEIPT'],['cod','COD']]){
 click({scenario:id});
 const sc=scenarios.find(s=>s.id===id);
 let collectionConfirmed=false;
 for(let i=0;i<sc.steps.length;i++){
  click({step:String(i)});
  const state=context.testing.dataAt();
  const shipment=state.find(r=>r.table==='shipments').data;
  assert.equal(shipment.payment_method,method);
  if(i===0){
   assert.equal(shipment.payment_status,method==='PREPAID'?'WAITING':null);
   assert.equal(shipment.paid_at,null);
   assert.equal(Boolean(shipment.payment_token),method==='COD');
  }
  if(sc.steps[i].title==='하차 완료')assert.equal(shipment.payment_status,method==='COD'?'WAITING':method==='PREPAID'?'PAID':null);
  if(sc.steps[i].title==='화주 완료 확인 · 정산 생성')assert.equal(shipment.payment_status,method==='PREPAID'?'PAID':'WAITING');
  if(shipment.payment_status==='PAID'){
   assert.ok(shipment.paid_at);collectionConfirmed=true;
  }
  const settlement=state.find(r=>r.table==='settlements')?.data;
  if(settlement){
   assert.equal(settlement.commission_amount,settlement.fare_amount*settlement.commission_rate);
   assert.equal(settlement.driver_payout_amount,settlement.fare_amount-settlement.commission_amount);
   if(settlement.status==='PAID'){
    assert.ok(collectionConfirmed,'Collection must precede driver payout');
    assert.ok(settlement.confirmed_at&&settlement.paid_at);
    assert.notEqual(shipment.paid_at,settlement.paid_at);
   }
  }
 }
}
assert.equal(context.window.DBColumnHelp.get('shipments','paid_at').label,'운송비 입금 확인 시각');
assert.equal(context.window.DBColumnHelp.get('settlements','paid_at').label,'기사 정산 지급 시각');
click({scenario:'direct'});click({step:'3'});
assert.ok(!context.testing.dataAt().some(r=>r.table==='shipment_applications'));
click({scenario:'normal'});click({step:'5'});
assert.equal(context.testing.dataAt().filter(r=>r.table==='shipment_status_histories').length,2);
assert.equal(context.testing.dataAt().find(r=>r.table==='settlements').data.driver_payout_amount,270000);
element('#search').value='no-such-table';listeners.get('#search:input')({target:element('#search')});
assert.ok(element('#groups').innerHTML.includes('일치하는 테이블이 없습니다'));
element('#search').value='정산';listeners.get('#search:input')({target:element('#search')});
assert.ok(element('#groups').innerHTML.includes('settlements'));
context.testing.selectTable('shipment_assignments',true);
assert.ok(element('#detail').innerHTML.includes('shipment_applications'));
assert.ok(element('#columns').innerHTML.includes('shipment_assignment_id'));
context.testing.selectTable('driver_applications',true);
assert.ok(element('#columns').innerHTML.includes('신청 종류'));
assert.ok(element('#columns').innerHTML.includes('입력한 운송사 사업자등록번호'));
listeners.get('#column-search:input')({target:{value:'운전면허'}});
assert.ok(element('#columns').innerHTML.includes('license_number'));
assert.ok(!element('#columns').innerHTML.includes('application_kind'));
context.testing.selectTable('shipment_assignments',true);
const toolsClick=dataset=>listeners.get('#graph-tools:click')({target:{closest:()=>({dataset})}});
toolsClick({graphMode:'focus'});
assert.ok(element('#groups').innerHTML.includes('이 테이블을 참조하는 쪽'));
assert.ok(!element('#groups').innerHTML.includes('zone-bg'));
const initialView=element('#diagram-svg').attributes.viewBox;
toolsClick({graphZoom:'in'});
assert.notEqual(element('#diagram-svg').attributes.viewBox,initialView);
toolsClick({graphZoom:'fit'});
assert.equal(element('#diagram-svg').attributes.viewBox,initialView);
toolsClick({graphMode:'all'});
element('#edge-scope').checked=false;
listeners.get('#edge-scope:change')({target:element('#edge-scope')});
assert.equal((element('#groups').innerHTML.match(/class="graph-edge /g)||[]).length,expectedEdges.size);
listeners.get('#groups:click')({target:{closest:()=>({dataset:{edge:'shipment_assignments|shipments'}})}});
assert.ok(element('#edge-detail').innerHTML.includes('shipment_id'));
listeners.get('#groups:pointerdown')({button:0,pointerId:1,clientX:200,clientY:100,target:{closest:()=>null}});
listeners.get('#groups:pointermove')({pointerId:1,clientX:250,clientY:140});
const panned=element('#diagram-svg').attributes.viewBox;
listeners.get('#groups:pointerup')({pointerId:1});
listeners.get('#groups:pointermove')({pointerId:1,clientX:300,clientY:160});
assert.equal(element('#diagram-svg').attributes.viewBox,panned,'Released drag must not keep moving the canvas');
console.log(`PASS: 33 tables, ${scenarios.length} scenarios, ${steps} steps, ${operations} operations; fields, enums, PKs, state replay, search, relation navigation, collection triggers and payout prerequisites verified.`);
