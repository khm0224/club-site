'use strict';
(() => {
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const schema = window.DB_SCHEMA;
if (!schema) { $('#groups').textContent='schema-data.js 파일을 index.html과 같은 폴더에 두세요.'; return; }
const tables = new Map(schema.tables.map(t => [t.name,t]));
const groups = [
 {id:'account',title:'회원 · 회사',desc:'누가 요청하고, 누가 운송하는가',names:['users','drivers','companies','company_members','company_member_roles','driver_applications','verification_documents']},
 {id:'core',title:'운송 핵심',desc:'운송 요청을 기사와 차량의 배차로 연결',names:['shipments','shipment_applications','shipment_assignments','saved_locations','shipment_delivery_estimates']},
 {id:'recurring',title:'정기 운송',desc:'반복 계획과 날짜별 회차를 구분',names:['recurring_shipments','recurring_shipment_runs','recurring_shipment_exceptions','recurring_shipment_offers']},
 {id:'vehicle',title:'차량 관리',desc:'차량 등록부터 예약, 인수와 반납까지',names:['vehicles','vehicle_assignments','vehicle_inspections','company_vehicle_photos','company_vehicle_reservations','company_vehicle_loans']},
 {id:'execution',title:'운송 실행',desc:'어디를 방문하고, 어떤 화물을 처리했는가',names:['shipment_stops','shipment_cargo_items','shipment_stop_executions','shipment_cargo_operations','shipment_status_histories']},
 {id:'service',title:'정산 · 서비스',desc:'대금 정산과 거래 이후의 사용자 보호',names:['settlements','notifications','ratings','user_blocks','reports','user_sanctions']}
];
const meta = {
 users:['회원 계정','로그인 정보와 회원의 기본 신원, 이용 상태를 관리합니다. 기사 프로필과 회사 소속은 각각 별도 테이블에 연결됩니다.'],
 drivers:['기사 프로필','회원 계정에 연결되는 기사 자격, 승인 상태와 운행 가능 정보를 관리합니다.'],
 companies:['회사','운송사·화주사의 사업자 정보와 인증 상태를 관리합니다.'],
 company_members:['회사 소속','회원과 회사를 연결합니다. 한 회원의 소속 회사 및 소속 승인 상태를 관리합니다.'],
 company_member_roles:['회사 내 역할','회사 소속에 부여된 역할을 저장합니다. 계정 자체의 역할과 구분됩니다.'],
 driver_applications:['기사 등록 신청','기사 가입·승인 신청과 심사 결과를 저장합니다. 운송 건에 대한 지원과는 다른 신청입니다.'],
 verification_documents:['인증 서류','기사·차량·회사·등록 신청의 증빙 문서와 검토 정보를 연결합니다.'],
 shipments:['운송 요청','출발지·도착지, 화물 조건, 요청 일정과 운임을 담는 운송의 중심 테이블입니다. 실제 기사 배정은 shipment_assignments에서 관리합니다.'],
 shipment_applications:['운송 지원','특정 운송 요청에 기사와 차량이 지원한 기록입니다. 지원했다고 바로 배차가 확정되는 것은 아닙니다.'],
 shipment_assignments:['실제 배차','어떤 운송을 어떤 기사·차량이 맡았는지 저장합니다. 운송 요청과 지원을 연결하고 배차 상태 및 수행 시각을 관리합니다.'],
 saved_locations:['저장 장소','회원·회사별 자주 쓰는 장소를 저장합니다. 운송 요청의 상차·하차 장소에서 참조할 수 있습니다.'],
 shipment_delivery_estimates:['도착 예정 시간','운송 요청별 도착 예정 시각과 산출 출처를 저장합니다. 실제 도착 기록과 구분됩니다.'],
 recurring_shipments:['정기 운송 계획','반복 요일·기간·시간과 차량 수를 설정합니다. 기준 운송 요청을 템플릿으로 참조합니다.'],
 recurring_shipment_runs:['정기 운송 회차','정기 계획을 날짜별 실행 회차로 나눕니다. 회차를 참조하는 개별 운송 요청을 연결할 수 있습니다.'],
 recurring_shipment_exceptions:['정기 운송 예외','특정 날짜의 취소나 시간·차량 수 변경 등 기본 계획과 다른 조건을 기록합니다.'],
 recurring_shipment_offers:['기사 제안','정기 운송에서 개별 운송 요청을 기사에게 제안한 기록과 응답·배차 연결을 저장합니다.'],
 vehicles:['차량','소유자·소유 회사, 차종·톤수와 차량 승인 정보를 관리합니다.'],
 vehicle_assignments:['기사 차량 배정','기사와 차량의 배정 관계를 저장합니다. 운송 한 건에 대한 배차 테이블과 구분됩니다.'],
 vehicle_inspections:['차량 검사','차량의 정기·수시 검사 기록과 검사 일정을 관리합니다.'],
 company_vehicle_photos:['차량 사진','차량에 연결된 사진 자료를 저장합니다.'],
 company_vehicle_reservations:['차량 예약','운송 요청과 차량을 연결하여 차량 사용 예약을 관리합니다.'],
 company_vehicle_loans:['차량 인수 · 반납','회사 차량을 누가 어떤 운송에 사용하고, 언제 인수·반납했는지 추적합니다. 예약과 실제 배차를 참조합니다.'],
 shipment_stops:['경유지','운송 요청의 상차·하차 등 방문 지점과 순서를 저장합니다. 계획에 해당하며 실제 수행 기록과 분리됩니다.'],
 shipment_cargo_items:['화물 품목','운송에 포함된 품목별 화물 정보와 각 품목의 상차·하차 경유지를 연결합니다.'],
 shipment_stop_executions:['경유지 실행 기록','배차된 기사의 경유지 도착·완료 시각 등 실제 방문 기록을 저장합니다.'],
 shipment_cargo_operations:['상차 · 하차 작업','방문 실행 기록과 화물 품목을 연결하여 실제 처리한 수량·중량과 작업 시각을 저장합니다.'],
 shipment_status_histories:['상태 변경 이력','운송 요청 또는 배차의 이전·이후 상태와 변경 주체·시각·사유를 남깁니다.'],
 settlements:['정산','배차별 운임·수수료·기사 지급액과 정산 상태를 관리합니다.'],
 notifications:['알림','회원에게 전달하는 시스템·운송 알림과 관련 운송 요청을 연결합니다.'],
 ratings:['평가','배차에 대한 회원 간 운송·거래 평가를 저장합니다.'],
 user_blocks:['사용자 차단','차단한 회원과 차단된 회원 사이의 관계를 관리합니다.'],
 reports:['신고','신고한 회원·대상 회원과 관련 배차, 처리 상태를 저장합니다.'],
 user_sanctions:['사용자 제재','제재 대상 회원, 관련 신고, 제재 적용·해제 기록을 관리합니다.']
};
let selected='shipments',filter='all',query='',colQuery='';
const parentsOf = name => [...new Set(tables.get(name).refs.map(r=>r.table))];
const childrenOf = name => schema.tables.filter(t=>t.refs.some(r=>r.table===name)).map(t=>t.name);
function showTab(id) {
 for (const name of ['overview','simulation']) {
  const active=name===id; $('#'+name).hidden=!active;
  $('#tab-'+name).classList.toggle('active',active);$('#tab-'+name).setAttribute('aria-selected',String(active));
 }
}
function selectTable(name, navigate=false) {
 if (!tables.has(name)) return;
 selected=name; colQuery='';
 if(navigate) {filter='all';query='';$('#search').value='';showTab('overview');}
 renderFilters();renderGroups();renderDetail();
 if(matchMedia('(max-width:720px)').matches){$('#detail').classList.add('mobile-open');$('#backdrop').classList.add('open');$('#detail').querySelector('.close-detail').focus();}
}
function renderFilters(){
 $('#filters').innerHTML=[['all','전체'],...groups.map(g=>[g.id,g.title])].map(([id,title])=>`<button class="chip ${filter===id?'active':''}" aria-pressed="${filter===id}" data-filter="${id}">${title}</button>`).join('');
}
function renderGroups(){
 const names=groups.filter(g=>filter==='all'||g.id===filter).flatMap(g=>g.names).filter(n=>!query||[n,...meta[n],...tables.get(n).columns.flatMap(c=>{const help=window.DBColumnHelp.get(n,c.name);return [c.name,help.label,help.description];})].join(' ').toLowerCase().includes(query));
 window.DBGraph.render({groups,names,selected,meta,schema});
 $('#overview-hint').textContent=`선택: ${selected} · 관계 집중 보기는 선택한 테이블을 중심으로 참조 관계를 펼칩니다. 연결선을 클릭하면 실제 연결 컬럼을 볼 수 있습니다.`;
}
function renderDetail(){
 const t=tables.get(selected),group=groups.find(g=>g.names.includes(selected));
 const refs=[...new Set(t.refs.map(r=>r.table))],children=childrenOf(selected);
 const rel=(n,incoming)=>`<button class="relation-btn" data-table="${n}"><strong>${esc(n)}</strong><br>${incoming?`${esc(n)} → ${esc(selected)}`:`${esc(selected)} → ${esc(n)}`}</button>`;
 $('#detail').innerHTML=`<div class="detail-head"><button class="btn close-detail" id="close-detail" aria-label="상세 닫기">닫기</button><span class="badge">${group.title}</span><h2 class="detail-title">${esc(selected)}</h2><p class="detail-sub">${meta[selected][1]}</p></div><div class="detail-body"><p class="section-label">이 테이블이 참조하는 대상 · ${refs.length}</p>${refs.map(n=>rel(n,false)).join('')||'<p class="hint">첨부 스키마에 명시된 외래 키 없음</p>'}<p class="section-label">이 테이블을 참조하는 테이블 · ${children.length}</p>${children.map(n=>rel(n,true)).join('')||'<p class="hint">다른 테이블의 참조 없음</p>'}<p class="hint">관계 방향: 외래 키를 가진 테이블 → 참조 대상</p><p class="section-label">실제 컬럼 · ${t.columns.length}</p><input id="column-search" class="search small-search" type="search" placeholder="컬럼명 또는 한글 역할 검색" aria-label="컬럼 검색"><div id="columns"></div></div>`;
 renderColumns();
 $('#column-search').addEventListener('input',e=>{colQuery=e.target.value.toLowerCase();renderColumns();});
 $('#close-detail').addEventListener('click',closeDetail);
}
function renderColumns(){
 const t=tables.get(selected);
 $('#columns').innerHTML=t.columns.filter(c=>{const help=window.DBColumnHelp.get(selected,c.name);return [c.name,help.label,help.description].join(' ').toLowerCase().includes(colQuery);}).map(c=>{
 const help=window.DBColumnHelp.get(selected,c.name);
 const fk=t.refs.filter(r=>r.column.split(',').map(x=>x.trim()).includes(c.name));
 return `<div class="col"><div class="col-main"><div class="col-label">${esc(help.label)}</div><div class="col-name">${esc(c.name)}</div>${help.description?`<div class="col-help">${esc(help.description)}</div>`:''}<div class="col-type">${esc(c.type)}</div>${fk.map(r=>`<div class="col-type">연결: ${esc(meta[r.table][0])}<br>→ ${esc(r.table)}.${esc(r.targetColumn)}</div>`).join('')}</div>${c.primary?'<span class="badge" title="기본 키: 기록을 고유하게 식별">PK</span>':''}${fk.length?'<span class="badge" title="외래 키: 다른 기록을 참조">FK</span>':''}${c.required?'<span class="badge gray">필수</span>':''}</div>`;
 }).join('')||'<p class="hint">일치하는 컬럼이 없습니다.</p>';
}
function closeDetail(){ $('#detail').classList.remove('mobile-open');$('#backdrop').classList.remove('open');const target=[...document.querySelectorAll('.table-card')].find(b=>b.dataset.table===selected);target?.focus(); }

// Educational operations: partial records, not executable SQL or complete transactions.
const insert=(table,data,description)=>({kind:'INSERT',table,data,description});
const update=(table,data,description)=>({kind:'UPDATE',table,data,description});
const stage=(title,description,ops)=>({title,description,ops});
const request=()=>insert('shipments',{shipment_id:1001,title:'서울 → 부산 식품 운송',sender_user_id:101,vehicle_provision_type:'DRIVER_PROVIDED',status:'REQUESTED'},'운송 조건과 요청 상태를 저장합니다.');
const application=()=>insert('shipment_applications',{shipment_application_id:2001,shipment_id:1001,driver_id:201,vehicle_id:301,status:'PENDING'},'기사와 차량이 특정 운송 요청에 지원합니다.');
const assign=(direct=false)=>insert('shipment_assignments',{shipment_assignment_id:3001,shipment_id:1001,driver_id:201,vehicle_id:301,shipment_application_id:direct?null:2001,status:'ACCEPTED'},direct?'지원 기록 없이 기사·차량을 직접 배차하는 설명 예시입니다.':'지원 건을 선택하여 실제 수행할 기사·차량을 배차합니다.');
const history=(from,to)=>insert('shipment_status_histories',{history_id:to==='PICKED_UP'?6001:6002,target_type:'ASSIGNMENT',shipment_id:1001,shipment_assignment_id:3001,from_status:from,to_status:to},'현재 상태만 덮어쓰지 않고 변경 전·후를 별도 기록합니다.');
const route=()=>[
 insert('shipment_stops',{stop_id:4001,shipment_id:1001,stop_type:'PICKUP',seq:1},'상차 지점에 대한 계획입니다.'),
 insert('shipment_stops',{stop_id:4002,shipment_id:1001,stop_type:'DROPOFF',seq:2},'하차 지점에 대한 계획입니다.'),
 insert('shipment_cargo_items',{cargo_item_id:4101,shipment_id:1001,pickup_stop_id:4001,delivery_stop_id:4002,name:'포장 식품',quantity:20},'품목과 상차·하차 위치를 연결합니다.')
];
const loading=()=>[
 insert('shipment_stop_executions',{stop_execution_id:5001,shipment_assignment_id:3001,shipment_id:1001,stop_id:4001,visit_role:'PICKUP'},'배차된 기사가 계획된 경유지를 실제 방문한 기록입니다.'),
 insert('shipment_cargo_operations',{cargo_operation_id:5101,stop_execution_id:5001,cargo_item_id:4101,shipment_id:1001,operation_type:'LOAD',quantity:20},'방문 기록과 화물 품목을 연결해 실제 상차 수량을 기록합니다.'),
 update('shipment_assignments',{shipment_assignment_id:3001,status:'PICKED_UP'},'배차의 현재 상태를 상차 완료로 바꿉니다.'),update('shipments',{shipment_id:1001,status:'PICKED_UP'},'운송 요청의 진행 상태도 함께 갱신하는 예시입니다.'),history('ACCEPTED','PICKED_UP')
];
const complete=()=>[
 insert('shipment_stop_executions',{stop_execution_id:5002,shipment_assignment_id:3001,shipment_id:1001,stop_id:4002,visit_role:'DELIVERY'},'하차 경유지 방문을 별도 기록합니다.'),
 insert('shipment_cargo_operations',{cargo_operation_id:5102,stop_execution_id:5002,cargo_item_id:4101,shipment_id:1001,operation_type:'UNLOAD',quantity:20},'동일 품목의 상차와 하차를 서로 다른 작업으로 남깁니다.'),
 update('shipment_assignments',{shipment_assignment_id:3001,status:'COMPLETED'},'운송 완료 상태를 저장합니다.'),update('shipments',{shipment_id:1001,status:'COMPLETED'},'운송 요청의 완료 상태를 저장합니다.'),history('PICKED_UP','COMPLETED')];
const settlement=()=>insert('settlements',{settlement_id:7001,shipment_assignment_id:3001,shipment_id:1001,driver_id:201,fare_amount:300000,commission_rate:0.1,commission_amount:30000,driver_payout_amount:270000,status:'PENDING'},'현재 기본 수수료율 10% 예시: 운임 300,000원 − 수수료 30,000원 = 지급액 270,000원. 요율은 설정값이며 정산 생성 시점의 값을 저장합니다.');
// Collection and driver payout are separate records and events.
const collection=()=>update('shipments',{shipment_id:1001,payment_status:'PAID',paid_at:'2026-12-03 18:30:00'},'관리자가 운송비 입금을 확인합니다. 기사 정산 지급과는 별개입니다.');
const paymentScenario=(id,title,method)=>({id,title,desc:'청구 · 입금 확인 · 기사 지급',intro:'운송비 수금은 shipments, 기사 지급은 settlements에서 관리합니다.',steps:[
 stage('요청 등록',method==='PREPAID'?'선불은 등록 즉시 입금 대기입니다. 입금 확인 전에는 모집·지원·직접 배차·정기 제안 수락을 진행할 수 없습니다.':'등록 시 수금 상태는 NULL(청구 전)입니다. 착불은 받는 회사에 전달할 청구 링크 토큰도 생성합니다.',[
 insert('shipments',{shipment_id:1001,title, payment_method:method,payment_status:method==='PREPAID'?'WAITING':null,paid_at:null,payment_token:method==='COD'?'0123456789abcdef0123456789abcdef':null,status:'REQUESTED'},'결제 방식과 수금 상태를 운송 요청에 저장합니다.')]),
 ...(method==='PREPAID'?[stage('선불 입금 확인','관리자가 입금을 확인하면 기사 모집을 시작합니다. 묶음 요청은 함께 입금 확인합니다.',[collection()])]:[]),
 stage('기사 배차','모집 가능한 운송 요청에 기사·차량을 배차하는 예시입니다.',[assign(true),update('shipments',{shipment_id:1001,status:'ASSIGNED'},'배차 상태를 반영합니다.')]),
 stage('하차 완료',method==='COD'?'착불은 하차 완료 시 입금 대기로 전환합니다. 받는 회사는 /pay/{token} 링크에서 금액·계좌를 확인합니다.':'하차 완료를 기록합니다. 인수증 후불은 화주 완료 확인 시 청구합니다.',[
 update('shipments',{shipment_id:1001,status:'DELIVERED',...(method==='COD'?{payment_status:'WAITING'}:{})},'하차 완료와 해당 결제 방식의 청구 시점을 반영합니다.')]),
 stage('화주 완료 확인 · 정산 생성','인수증 후불은 이 시점에 입금 대기가 됩니다. 배차별 정산은 PENDING으로 생성하며 기본 수수료 10%를 저장합니다.',[
 update('shipments',{shipment_id:1001,status:'COMPLETED',...(method==='RECEIPT'?{payment_status:'WAITING'}:{})},'화주가 운송 완료를 확인합니다.'),update('shipment_assignments',{shipment_assignment_id:3001,status:'COMPLETED'},'배차 완료를 기록합니다.'),settlement()]),
 ...(method!=='PREPAID'?[stage('운송비 입금 확인','화주 또는 착불의 받는 회사가 낸 운송비를 관리자가 확인합니다. 수금 완료 전에는 기사에게 정산금을 지급할 수 없습니다.',[collection()])]:[]),
 stage('정산 확정','기사에게 지급할 정산을 확정합니다.',[update('settlements',{settlement_id:7001,status:'CONFIRMED',confirmed_at:'2026-12-03 19:00:00'},'기사 정산을 확정합니다.')]),
 stage('기사 지급','운송비 입금 확인과 정산 확정을 마친 뒤 기사에게 270,000원을 지급합니다.',[update('settlements',{settlement_id:7001,status:'PAID',paid_at:'2026-12-03 19:30:00'},'이 paid_at은 기사 지급 시각입니다. shipments.paid_at의 입금 확인 시각과 구분합니다.')])
]});
const scenarios=[
 paymentScenario('prepaid','선불 수금 · 정산','PREPAID'),
 paymentScenario('receipt','인수증 후불 수금 · 정산','RECEIPT'),
 paymentScenario('cod','착불 수금 · 정산','COD'),
 {id:'normal',title:'일반 운송',desc:'요청 · 지원 · 배차 · 실행 · 정산',intro:'화주가 운송을 요청하고 기사 지원을 받아 운송을 완료하는 과정을 살펴봅니다.',steps:[
 stage('운송 요청','요청과 경유지·화물 품목을 함께 준비합니다. 장소 계획과 실제 작업 기록은 별개입니다.',[request(),...route()]),
 stage('기사 지원','지원은 운송 요청에 대한 의사 표시입니다. 배차 기록이 생성되기 전에는 실제 수행 기사로 확정되지 않습니다.',[application()]),
 stage('배차 확정','선택된 지원 건을 실제 배차와 연결합니다. 운송 요청, 지원, 배차를 별도 관리하는 이유를 확인하세요.',[assign(),update('shipment_applications',{shipment_application_id:2001,status:'SELECTED'},'선택된 지원 건의 상태를 갱신합니다.'),update('shipments',{shipment_id:1001,status:'ASSIGNED'},'요청이 배차되었음을 표시합니다.')]),
 stage('상차 실행','계획된 경유지 방문과 품목별 상차 작업을 기록하고, 배차 상태를 갱신합니다.',loading()),
 stage('운송 완료','배송을 마친 배차를 완료 처리합니다. 아래에는 설명에 필요한 일부 기록만 표시합니다.',complete()),
 stage('대금 정산','운송 요청 자체가 아닌 배차 건에 운임과 기사 지급액을 연결합니다.',[settlement()])]},
 {id:'direct',title:'직접 배차',desc:'지원 없이 기사 · 차량 지정',intro:'기사 지원 단계를 생략하는 경우를 일반 운송과 비교합니다.',steps:[
 stage('운송 요청','화주가 요청과 경유지·품목 정보를 등록합니다.',[request(),...route()]),
 stage('기사 직접 지정','shipment_applications를 만들지 않고 배차를 생성합니다. 지원 연결은 비어 있을 수 있습니다.',[assign(true),update('shipments',{shipment_id:1001,status:'ASSIGNED'},'요청이 배차되었음을 표시합니다.')]),
 stage('운송 수행','경유지 방문과 상차 작업을 배차 건에 연결합니다.',loading()),
 stage('완료 및 정산','직접 배차도 실행 이후에는 동일한 배차 중심 기록을 남깁니다.',[...complete(),settlement()])]},
 {id:'recurring',title:'정기 운송',desc:'반복 계획 · 날짜별 예외 · 회차',intro:'반복 규칙과 특정 날짜의 실제 운송 요청을 구분해서 봅니다.',steps:[
 stage('기준 운송 준비','기준 운송 요청을 먼저 준비하고 반복 계획의 템플릿으로 사용합니다.',[request()]),
 stage('반복 계획 등록','기준 운송을 참조하고 반복 기간과 차량 수를 정합니다.',[insert('recurring_shipments',{recurring_id:8001,template_shipment_id:1001,vehicle_count:1,start_date:'2026-12-01',end_date:'2026-12-31'},'정기 계획은 개별 날짜의 배차와 다릅니다.')]),
 stage('특정 날짜 변경','12월 3일에만 출발 시간을 바꾼다는 예시입니다. 기본 계획 전체를 수정하지 않습니다.',[insert('recurring_shipment_exceptions',{exception_id:8101,recurring_id:8001,service_date:'2026-12-03',pickup_time:'10:00:00',reason:'화주 출고 시간 변경'},'해당 날짜의 예외 조건을 별도 보관합니다.')]),
 stage('날짜별 회차 생성','기본 계획과 예외 조건을 참고한 날짜별 회차를 저장합니다.',[insert('recurring_shipment_runs',{recurring_run_id:8201,recurring_id:8001,service_date:'2026-12-03',source_exception_id:8101,planned_pickup_time:'10:00:00',planned_vehicle_count:1},'회차에 예외의 출처를 연결합니다.')]),
 stage('운송 요청 생성','그 날짜에 실행할 개별 운송 요청을 회차에 연결합니다.',[insert('shipments',{shipment_id:1002,title:'12월 3일 정기 식품 운송',recurring_id:8001,recurring_run_id:8201},'이후 기사 제안과 실제 배차는 해당 운송 요청 단위로 진행됩니다.')]),
 stage('기사 제안','개별 운송 요청을 특정 기사에게 제안하고, 수락 이후 배차와 연결할 수 있습니다.',[insert('recurring_shipment_offers',{offer_id:8301,shipment_id:1002,driver_id:201},'제안과 배차는 별도 기록입니다.')])]},
 {id:'vehicle',title:'회사 차량 인수 · 반납',desc:'차량 예약 · 배차 연결 · 반납',intro:'차량 사용 계획과 실제 인수·반납 시점을 구분합니다.',steps:[
 stage('운송 · 차량 예약','회사 차량을 이용하는 운송 요청과 예약을 준비합니다.',[insert('shipments',{shipment_id:1001,title:'회사 차량 운송',vehicle_provision_type:'COMPANY_PROVIDED'},'기사 차량이 아닌 회사 제공 차량을 쓰는 요청입니다.'),insert('company_vehicle_reservations',{reservation_id:9001,shipment_id:1001,vehicle_id:301},'운송 요청과 사용할 차량을 연결합니다.')]),
 stage('배차와 인수 계획','운행할 기사·차량을 배차하고 예약과 인수·반납 정보를 연결합니다.',[assign(true),insert('company_vehicle_loans',{loan_id:9101,shipment_id:1001,reservation_id:9001,shipment_assignment_id:3001,vehicle_id:301,driver_id:201,handover_address:'서울 물류센터',return_address:'서울 물류센터'},'차량 예약과 실제 대여 기록을 구분합니다.')]),
 stage('차량 인수','기사에게 차량이 실제로 전달된 시각을 남깁니다.',[update('company_vehicle_loans',{loan_id:9101,handed_over_at:'2026-12-03 08:00:00'},'계획 시각과 실제 인수 시각을 별도 관리합니다.')]),
 stage('반납 출발','운송 후 반납 운행을 시작한 시각을 기록합니다.',[update('company_vehicle_loans',{loan_id:9101,return_started_at:'2026-12-03 17:00:00'},'운송 완료와 차량 반납 완료는 다른 사건입니다.')]),
 stage('반납 신고','기사가 반납을 신고한 기록을 남깁니다.',[update('company_vehicle_loans',{loan_id:9101,return_reported_at:'2026-12-03 18:00:00',return_reported_by_user_id:102},'반납 신고와 회사 확인도 구분됩니다.')]),
 stage('회사 확인','회사가 차량 반납을 확인한 시각과 담당자를 저장합니다.',[update('company_vehicle_loans',{loan_id:9101,returned_at:'2026-12-03 18:00:00',return_confirmed_at:'2026-12-03 18:15:00',return_confirmed_by_user_id:101},'인수·반납 과정의 각 시점을 확인할 수 있습니다.')])]}
];
// Catch accidental documentation drift: every illustrated field must exist in the supplied schema.
for(const sc of scenarios)for(const st of sc.steps)for(const op of st.ops){
 const t=tables.get(op.table);if(!t)throw Error('Unknown table: '+op.table);
 for(const key of Object.keys(op.data))if(!t.columns.some(c=>c.name===key))throw Error('Unknown column: '+op.table+'.'+key);
}
let scenarioId='normal',step=-1;
function current(){return scenarios.find(s=>s.id===scenarioId);}
function dataAt(){
 const state=new Map();
 for(const st of current().steps.slice(0,step+1))for(const op of st.ops){
  const primary=tables.get(op.table).columns.find(c=>c.primary)?.name;
  const id=op.data[primary]??Object.values(op.data)[0];const key=op.table+':'+id;
  state.set(key,{table:op.table,data:{...(state.get(key)?.data||{}),...op.data}});
 }
 return [...state.values()];
}
function renderSim(){
 const sc=current(),st=sc.steps[step],last=step===sc.steps.length-1;
 $('#scenarios').innerHTML=scenarios.map(s=>`<button class="scenario ${s.id===scenarioId?'active':''}" aria-pressed="${s.id===scenarioId}" data-scenario="${s.id}"><strong>${s.title}</strong><span>${s.desc}</span></button>`).join('');
 $('#flow').innerHTML=sc.steps.map((s,i)=>`<button class="flow-step ${i===step?'current':i<step?'done':''}" data-step="${i}" ${i===step?'aria-current="step"':''}><span class="step-no">${i<step?'완료':`STEP ${i+1}`}</span>${s.title}</button>`).join('');
 $('#stage').innerHTML=`<div class="stage-top"><h3>${st?st.title:sc.title+' 흐름 시작하기'}</h3><span class="badge">${st?'실행된 단계':'준비'}</span></div><p>${st?st.description:sc.intro+' “첫 단계 실행”을 눌러 시작하세요. 기존 회원·기사·차량이 준비된 상황을 가정합니다.'}</p>${st?st.ops.map(op=>`<div class="operation"><span class="op-kind ${op.kind==='UPDATE'?'update':''}">${op.kind}</span><div><div class="op-title">${op.table}</div><div class="op-description">${op.description}</div><div class="values">${Object.entries(op.data).map(([k,v])=>`<span class="value">${esc(k)}: ${esc(v===null?'NULL':v)}</span>`).join('')}</div></div></div>`).join(''):''}<div class="controls"><span class="progress">${step+1} / ${sc.steps.length} 단계 실행${last?' · 완료':''}</span><button class="btn" data-action="reset" ${step<0?'disabled':''}>초기화</button><button class="btn" data-action="prev" ${step<0?'disabled':''}>이전 단계</button><button class="btn primary" data-action="next" ${last?'disabled':''}>${step<0?'첫 단계 실행':last?'모든 단계 완료':'다음 단계 실행'}</button></div>`;
 const state=dataAt();const changed=new Set(st?.ops.map(o=>o.table)||[]);
 $('#record-summary').textContent=`${new Set(state.map(r=>r.table)).size}개 테이블 · ${state.length}개 예시 기록`;
 $('#records').innerHTML=state.length?state.map(r=>`<article class="record ${changed.has(r.table)?'changed':''}"><div class="record-head"><button data-open-table="${r.table}">${r.table}</button><span>${changed.has(r.table)?'이번 단계 변경':'기존 기록'}</span></div><pre>${esc(JSON.stringify(r.data,null,2))}</pre></article>`).join(''):'<div class="placeholder">아직 생성된 기록이 없습니다.<br>단계를 실행하면 테이블별 예시 데이터가 여기에 쌓입니다.</div>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.table)selectTable(b.dataset.table);
 if(b.dataset.openTable)selectTable(b.dataset.openTable,true);
 if(b.dataset.filter){filter=b.dataset.filter;renderFilters();renderGroups();}
 if(b.dataset.scenario){scenarioId=b.dataset.scenario;step=-1;renderSim();}
 if(b.dataset.step!==undefined){step=Number(b.dataset.step);renderSim();}
 if(b.dataset.action){if(b.dataset.action==='next')step=Math.min(step+1,current().steps.length-1);if(b.dataset.action==='prev')step=Math.max(-1,step-1);if(b.dataset.action==='reset')step=-1;renderSim();}
});
$('#search').addEventListener('input',e=>{query=e.target.value.trim().toLowerCase();renderGroups();});
for(const id of ['overview','simulation'])$('#tab-'+id).addEventListener('click',()=>showTab(id));
$('.tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const id=e.key==='Home'?'overview':e.key==='End'?'simulation':$('#overview').hidden?'overview':'simulation';showTab(id);$('#tab-'+id).focus();});
$('#backdrop').addEventListener('click',closeDetail);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#detail').classList.contains('mobile-open'))closeDetail();});
window.DBGraph.init();renderFilters();renderGroups();renderDetail();renderSim();
})();
