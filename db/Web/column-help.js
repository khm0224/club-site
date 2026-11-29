'use strict';
// Korean reading guide for the supplied schema; independent from the main app.
window.DBColumnHelp = (() => {
 const entries = `
payment_status|결제 상태|결제 대기(WAITING) 또는 결제 완료(PAID)를 나타냅니다. 값이 없을 수도 있습니다.
paid_at|결제 시각|결제가 완료된 시각입니다.
payment_token|결제 토큰|결제를 식별하는 고유 토큰입니다.
user_id|회원 ID|회원 계정을 구분하는 번호입니다.
email|이메일|로그인 등에 사용하는 회원 이메일입니다.
password_hash|비밀번호 해시|비밀번호 원문 대신 저장하는 해시 값입니다.
name|이름
phone|전화번호
phone_verified_at|전화번호 인증 시각
is_driver|기사 여부
is_requester|운송 요청자 여부
is_platform_admin|플랫폼 관리자 여부
status|현재 상태|이 기록이 현재 어느 단계에 있는지 나타냅니다. 가능한 상태 값은 테이블마다 다릅니다.
withdrawn_at|탈퇴 시각
terms_agreed_at|이용약관 동의 시각
terms_version|동의한 이용약관 버전
privacy_agreed_at|개인정보 처리방침 동의 시각
privacy_version|동의한 개인정보 처리방침 버전
token_version|인증 토큰 버전|인증 토큰의 유효성을 구분할 때 사용하는 버전 값입니다.
created_at|생성 시각
updated_at|마지막 수정 시각
driver_id|기사 ID|회원 계정과 별도로 관리되는 기사 프로필의 번호입니다.
main_location|주요 활동 지역
license_number|운전면허 번호
license_expiry_date|운전면허 만료일
freight_certificate_number|화물운송 종사자격 번호
operates_independently|개인 사업 운행 여부
independent_business_company_id|개인 사업 회사 ID|기사의 독립 사업자 정보를 관리하는 회사를 연결합니다.
verification_status|인증 심사 상태
verified_at|인증 승인 시각
verified_by_user_id|인증 처리 회원 ID
is_drivable|운행 가능 여부
preferred_start_time|선호 운행 시작 시간
preferred_end_time|선호 운행 종료 시간
profile_image_path|프로필 이미지 경로
company_id|회사 ID
company_name|회사명
business_number|사업자등록번호
representative_name|대표자명
address|주소
business_type|사업 유형
is_shipper|화주사 여부
is_carrier|운송사 여부
open_date|개업일
verification_rejection_reason|인증 반려 사유
company_member_id|회사 소속 ID|회원과 회사 사이의 소속 관계를 구분하는 번호입니다.
affiliation_type|소속 유형
requested_at|요청 시각
approved_by_user_id|승인한 회원 ID
approved_at|승인 시각
rejection_reason|반려 사유
joined_at|소속 시작 시각
left_at|소속 종료 시각
role|역할|회사 소속에 부여한 역할입니다.
application_id|기사 등록 신청 ID|기사의 등록·변경 신청 한 건을 구분합니다. 운송 지원 ID와는 다릅니다.
application_kind|신청 종류|이 신청이 어떤 종류의 기사 등록·변경 요청인지 구분합니다.
requested_type|신청한 기사 유형|신청자가 승인받고자 하는 기사 유형입니다.
requested_affiliation_type|신청한 소속 유형|신청자가 요청한 회사 소속 형태입니다.
business_number_input|입력한 사업자등록번호|등록 신청 시 신청자가 입력한 사업자등록번호입니다.
carrier_business_number_input|입력한 운송사 사업자등록번호|소속 운송사를 확인하기 위해 신청서에 입력한 사업자등록번호입니다.
vehicle_id|차량 ID
submitted_at|제출 시각
reviewed_by_user_id|심사한 회원 ID
reviewed_at|심사 시각
applicant_note|신청자 전달 사항
owner_type|소유자 유형
owner_user_id|소유 회원 ID
owner_company_id|소유 회사 ID
plate_number|차량 번호판
vehicle_type|차종
tonnage|차량 톤수
cargo_length_cm|적재함 길이 (cm)
cargo_width_cm|적재함 너비 (cm)
cargo_height_cm|적재함 높이 (cm)
has_lift|리프트 장착 여부
assignment_id|기사·차량 배정 ID|기사에게 차량을 배정한 관계의 번호입니다. 운송 배차 ID와 구분됩니다.
assigned_at|배정 시각
ended_at|종료 시각
inspection_id|차량 검사 ID
inspection_type|검사 종류
inspection_date|검사일
expiry_date|유효기간 만료일
result|검사 결과
notes|비고
document_id|인증 서류 ID
target_type|대상 유형|어떤 종류의 대상을 가리키는 기록인지 구분합니다.
document_type|서류 종류
storage_key|파일 저장 키|저장소에서 파일을 찾을 때 사용하는 식별 값입니다.
original_filename|원본 파일명
mime_type|파일 형식 (MIME)
file_size_bytes|파일 크기 (바이트)
issued_at|발급 시각
expires_at|만료 시각
uploaded_by_user_id|업로드한 회원 ID
uploaded_at|업로드 시각
location_id|저장 장소 ID
detail_address|상세 주소
zonecode|우편번호
sido|시·도
sigungu|시·군·구
lat|위도
lng|경도
contact_name|담당자명
contact_phone|담당자 연락처
has_forklift|지게차 보유 여부
max_vehicle_tonnage|진입 가능한 최대 차량 톤수
is_favorite|즐겨찾기 여부
shipment_id|운송 요청 ID|운송 요청 한 건을 구분하는 번호입니다. 실제 기사·차량 배차의 번호와 다릅니다.
title|제목
load_type|적재 형태
vehicle_provision_type|차량 제공 방식|기사 차량·회사 차량 등 차량을 누가 제공하는지 구분합니다.
group_id|운송 묶음 ID|같은 묶음에 속하는 운송·회차를 연결하는 식별 값입니다.
trip_type|운행 유형|편도·왕복 등 운행 형태를 구분합니다.
recurring_id|정기 운송 계획 ID
recurring_run_id|정기 운송 회차 ID
recurring_slot_no|정기 회차 내 차량 순번
request_type|운송 요청 유형
sender_user_id|요청한 회원 ID
sender_company_id|요청한 회사 ID
created_by_user_id|생성한 회원 ID
request_channel|요청 접수 경로
pickup_memo|상차지 메모
delivery_memo|하차지 메모
cargo_type|화물 종류
cargo_description|화물 설명
cargo_packaging_type|화물 포장 형태
cargo_quantity|화물 수량
cargo_weight_kg|화물 중량 (kg)
max_onboard_weight_kg|최대 동시 적재 중량 (kg)
cargo_volume_m3|화물 부피 (m³)
cargo_temperature|화물 온도 조건
is_fragile|파손 주의 여부
is_non_stackable|겹쳐 쌓기 금지 여부
keep_dry|수분 주의 여부
excluded_cargo_confirmed_at|운송 제한 화물 안내 확인 시각
excluded_cargo_notice_version|확인한 운송 제한 화물 안내 버전
required_vehicle_type|요청 차종
required_tonnage|요청 차량 톤수
required_vehicle_count|요청 차량 대수
distance_km|이동 거리 (km)
requires_lift|리프트 필요 여부
requires_driver_loading|기사 상하차 작업 필요 여부
pickup_at|상차 예정 시각
delivery_at|하차 예정 시각
delivery_due_at|배송 완료 기한
estimated_fare|예상 운임
agreed_fare|합의 운임
vat_included|부가세 포함 여부
payment_method|결제 방식
is_urgent|긴급 운송 여부
return_at|복귀 예정 시각
shipment_application_id|운송 지원 ID|기사가 특정 운송 요청에 지원한 기록을 연결합니다.
message|전달 메시지
applied_at|지원 시각
cancelled_at|취소 시각
vehicle_usage_type|차량 사용 유형
shipment_assignment_id|실제 배차 ID|운송 요청을 수행하는 기사·차량의 배차 기록을 연결합니다.
carrier_company_id|운송 회사 ID
assigned_by_user_id|배차한 회원 ID
accepted_at|수락 시각
departed_at|출발 시각
picked_up_at|상차 완료 시각
delivered_at|배송 완료 시각
cancellation_reason|취소 사유
template_shipment_id|기준 운송 요청 ID|정기 운송 계획의 템플릿으로 사용하는 운송 요청입니다.
repeat_days|반복 운송 요일
pickup_time|상차 시간
start_date|시작일
end_date|종료일
vehicle_count|차량 대수
preferred_driver_id|선호 기사 ID
service_date|운송 실행일
source_exception_id|적용된 예외 ID|이 회차의 조건에 반영된 날짜별 예외 기록을 연결합니다.
planned_pickup_time|회차 상차 예정 시간
planned_vehicle_count|회차 예정 차량 대수
stop_id|경유지 ID
seq|방문 순서
stop_type|경유지 유형|상차·하차 등 계획된 방문 지점의 역할입니다.
memo|메모
scheduled_at|예정 시각
cargo_item_id|화물 품목 ID
description|상세 설명
weight_kg|중량 (kg)
quantity|수량
quantity_unit|수량 단위
pickup_stop_id|상차 경유지 ID
delivery_stop_id|하차 경유지 ID
returns_to_origin|출발지 회수 여부
stop_execution_id|경유지 실행 ID|계획된 경유지와 구분되는 실제 방문 기록의 번호입니다.
visit_role|방문 역할|이 방문이 상차·경유·하차·반납 중 어떤 역할인지 나타냅니다.
arrived_at|도착 시각
completed_at|완료 시각
receiver_name|인수자명
recorded_by_user_id|기록한 회원 ID
cargo_operation_id|상하차 작업 ID
operation_type|작업 유형|상차 또는 하차 작업을 구분합니다.
performed_at|작업 수행 시각
performed_by_user_id|작업 기록 회원 ID
offer_id|기사 제안 ID
offered_at|제안 시각
responded_at|응답 시각
closed_at|마감 시각
exception_id|정기 운송 예외 ID
exception_type|예외 종류
reason|사유
history_id|상태 변경 이력 ID
from_status|변경 전 상태
to_status|변경 후 상태
changed_by_type|변경 주체 유형
changed_by_user_id|변경한 회원 ID
changed_at|상태 변경 시각
settlement_id|정산 ID
payee_company_id|대금 수취 회사 ID
fare_amount|정산 운임
commission_rate|수수료율
commission_amount|수수료 금액
driver_payout_amount|기사 지급액
confirmed_at|확정 시각
paid_at|지급 시각
hold_reason|보류 사유
cancel_reason|취소 사유
notification_id|알림 ID
type|종류
body|본문
read_at|읽은 시각
rating_id|평가 ID
direction|평가 방향|요청자와 기사 사이에서 어느 쪽이 평가하는지 구분합니다.
rater_user_id|평가한 회원 ID
rated_user_id|평가받은 회원 ID
score|평점
comment|평가 내용
block_id|사용자 차단 ID
blocker_user_id|차단한 회원 ID
blocked_user_id|차단된 회원 ID
released_at|차단 해제 시각
report_id|신고 ID
reporter_user_id|신고한 회원 ID
reported_user_id|신고 대상 회원 ID
reason_code|사유 코드
admin_memo|관리자 메모
handled_by_user_id|처리한 회원 ID
handled_at|처리 시각
sanction_id|제재 ID
sanction_type|제재 종류
starts_at|적용 시작 시각
ends_at|적용 종료 시각
revoked_at|제재 해제 시각
revoked_by_user_id|제재를 해제한 회원 ID
revoke_reason|제재 해제 사유
appeal_text|이의 신청 내용
appealed_at|이의 신청 시각
appeal_reply|이의 신청 답변
appeal_replied_at|이의 신청 답변 시각
reservation_id|차량 예약 ID
image_bytes|사진 원본 데이터
content_type|콘텐츠 형식
automatic_delivery_at|자동 산출 도착 예정 시각
source|산출 출처
loan_id|차량 인수·반납 ID
handover_address|차량 인수 주소
handover_detail_address|차량 인수 상세 주소
handover_lat|차량 인수 지점 위도
handover_lng|차량 인수 지점 경도
return_instructions|차량 반납 안내 사항
return_from_address|반납 운행 출발 주소
return_from_lat|반납 운행 출발 위도
return_from_lng|반납 운행 출발 경도
return_waypoints|반납 운행 경유지
return_distance_km|반납 운행 거리 (km)
return_duration_seconds|반납 예상 소요 시간 (초)
return_buffer_minutes|반납 여유 시간 (분)
planned_handover_at|차량 인수 예정 시각
automatic_return_at|자동 산출 반납 예정 시각
manual_return_at|수동 지정 반납 예정 시각
expected_return_at|최종 반납 예정 시각
return_due_at|차량 반납 기한
handed_over_at|차량 실제 인수 시각
return_started_at|반납 운행 시작 시각
return_reported_at|반납 신고 시각
return_reported_by_user_id|반납 신고 회원 ID
returned_at|차량 실제 반납 시각
return_confirmed_at|반납 확인 시각
return_confirmed_by_user_id|반납 확인 회원 ID
return_hold_reason|반납 보류 사유
cancelled_by_user_id|취소한 회원 ID
`.trim().split('\n').map(line=>{const [key,label,description='']=line.split('|');return [key,{label,description}];});
 const dictionary=Object.fromEntries(entries);
 for(const [prefix,title] of [['pickup','상차지'],['delivery','하차지'],['return','차량 반납지']]){
  for(const field of ['location_id','zonecode','sido','sigungu','lat','lng','address','detail_address','contact_name','contact_phone']){
   const key=prefix+'_'+field;
   dictionary[key]??={label:title+' '+dictionary[field].label,description:''};
  }
 }
 const overrides={
  'users.name':{label:'회원 이름'},'companies.name':{label:'회사명'},
  'saved_locations.name':{label:'저장 장소 이름'},'shipment_cargo_items.name':{label:'화물 품목명'},
  'notifications.type':{label:'알림 종류'},'notifications.body':{label:'알림 내용'},
  'shipments.title':{label:'운송 요청 제목'},'notifications.title':{label:'알림 제목'},
  'driver_applications.status':{label:'기사 등록 신청 상태'},
  'shipment_applications.status':{label:'운송 지원 상태'},
  'shipment_assignments.status':{label:'실제 배차 상태'},
  'shipments.payment_status':{label:'운송비 수금 상태',description:'NULL은 청구 전, WAITING은 입금 대기, PAID는 입금 완료입니다. 선불은 등록 시, 착불은 하차 완료 시, 인수증 후불은 화주 완료 확인 시 청구합니다.'},
  'shipments.paid_at':{label:'운송비 입금 확인 시각',description:'관리자가 화주 또는 착불의 받는 회사의 입금을 확인한 시각입니다. 기사 정산 지급 시각과 구분합니다.'},
  'shipments.payment_token':{label:'착불 청구 링크 토큰',description:'착불 요청에 생성하는 32자 토큰입니다. 받는 회사가 로그인 없이 /pay/{token}에서 금액과 계좌를 확인합니다.'},
  'shipments.payment_method':{label:'결제 방식',description:'PREPAID 선불 / RECEIPT 인수증 후불 / COD 착불. 요청 등록 시 반드시 선택합니다.'},
  'settlements.paid_at':{label:'기사 정산 지급 시각',description:'운송비 입금 확인 및 정산 확정 후 기사에게 지급한 시각입니다.'},
  'settlements.commission_rate':{label:'정산 수수료율',description:'현재 기본값은 10%입니다. 설정으로 변경할 수 있으며 정산 생성 당시의 요율을 저장합니다.'},
  'settlements.status':{label:'정산 처리 상태'},'company_vehicle_loans.status':{label:'차량 인수·반납 상태'}
 };
 return {get(table,column){return {...dictionary[column],...overrides[table+'.'+column]};},has(column){return Boolean(dictionary[column]);}};
})();
