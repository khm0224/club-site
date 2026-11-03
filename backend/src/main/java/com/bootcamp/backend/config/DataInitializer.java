package com.bootcamp.backend.config;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.Dispatch;
import com.bootcamp.backend.assignment.repository.DispatchRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.request.service.FeeCalculator;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.DriverType;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserType;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.CompanyRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 로컬 개발용 샘플 데이터.
 * 넣는 방법 2가지
 *  1) 테스트 실행: src/test/.../DummyDataTest 를 JUnit 으로 실행 (추천)
 *  2) 서버 실행 시: 환경변수 SEED_ENABLED=true 이고 users 테이블이 비어 있을 때 한 번
 *
 * 계정 (비밀번호 모두 test1234!)
 *  - 회사: company1@test.com (다람쥐물류), company2@test.com (도토리상사)
 *  - 기사: driver1@test.com (1톤 카고), driver2@test.com (2.5톤 윙바디), driver3@test.com (5톤 냉동탑차)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

	private static final String PASSWORD = "test1234!";

	private final UserRepository userRepository;
	private final CompanyRepository companyRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final ShipmentRepository shipmentRepository;
	private final DispatchRepository dispatchRepository;
	private final PasswordEncoder passwordEncoder;

	@Value("${app.seed.enabled:false}")
	private boolean enabled;

	@Override
	@Transactional
	public void run(String... args) {
		if (!enabled || userRepository.count() > 0) {
			return;
		}
		insertSampleData();
	}

	/**
	 * 샘플 데이터 넣기. 테스트(DummyDataTest)에서도 이 메서드를 직접 호출합니다.
	 * 이미 company1@test.com 이 있으면 중복이라 건너뜁니다.
	 */
	@Transactional
	public void insertSampleData() {
		if (userRepository.existsByEmail("company1@test.com")) {
			log.info("샘플 데이터가 이미 있어서 건너뜁니다.");
			return;
		}
		log.info("샘플 데이터를 넣습니다.");

		// ===== 회사 =====
		User c1 = user("company1@test.com", "김화주", "010-1111-1111", UserType.COMPANY);
		Company comp1 = companyRepository.save(Company.builder().companyName("다람쥐물류").businessNumber("123-45-67890")
				.representativeName("김화주").phone("02-111-1111").address("서울특별시 성동구 왕십리로 83-21").build());
		companyMemberRepository.save(CompanyMember.owner(c1, comp1));

		User c2 = user("company2@test.com", "이상사", "010-2222-2222", UserType.COMPANY);
		Company comp2 = companyRepository.save(Company.builder().companyName("도토리상사").businessNumber("234-56-78901")
				.representativeName("이상사").phone("031-222-2222").address("경기도 수원시 팔달구 효원로 241").build());
		companyMemberRepository.save(CompanyMember.owner(c2, comp2));

		// ===== 기사 + 차량 =====
		Driver d1 = driver("driver1@test.com", "박기사", "010-3333-3333", "서울", "11-23-456789-01");
		Vehicle v1 = vehicleRepository.save(Vehicle.ofDriver(d1.getUser(), "12가3456", VehicleType.CARGO, new BigDecimal("1.0")));
		Driver d2 = driver("driver2@test.com", "최운송", "010-4444-4444", "경기", "12-34-567890-02");
		vehicleRepository.save(Vehicle.ofDriver(d2.getUser(), "34나5678", VehicleType.WING, new BigDecimal("2.5")));
		Driver d3 = driver("driver3@test.com", "정냉동", "010-5555-5555", "경기 남부", "21-45-678901-03");
		Vehicle v3 = vehicleRepository.save(Vehicle.ofDriver(d3.getUser(), "56다7890", VehicleType.REFRIGERATED, new BigDecimal("5.0")));

		// ===== 운송 요청 =====
		LocalDateTime day = LocalDate.now().atTime(9, 0);
		// 배차 대기 (기사 공개 목록에 보임)
		shipment(c1, comp1, "서울 성동구 왕십리로 83-21", "경기 성남시 분당구 판교역로 166", "사무용 의자 12개", "일반",
				"300", VehicleType.CARGO, "1.0", "18.5", day.plusDays(1));
		shipment(c1, comp1, "서울 강남구 테헤란로 152", "서울 마포구 월드컵북로 396", "모니터 8대", "파손주의",
				"120", VehicleType.CARGO, "1.0", "21.0", day.plusDays(2));
		shipment(c2, comp2, "경기 이천시 마장면 덕평로 811", "경기 용인시 처인구 포곡읍 에버랜드로 199", "냉장 식자재 20박스", "냉장",
				"800", VehicleType.REFRIGERATED, "2.5", "35.0", day.plusDays(2));
		shipment(c2, comp2, "인천 중구 공항로 272", "서울 강서구 하늘길 112", "항공 소포 30개", "일반",
				"450", VehicleType.WING, "2.5", "40.2", day.plusDays(3));

		// 배차 완료 (driver1)
		Shipment s5 = shipment(c1, comp1, "서울 중구 세종대로 110", "경기 고양시 일산서구 킨텍스로 217-60", "전시 부스 자재", "파손주의",
				"600", VehicleType.CARGO, "1.0", "27.0", day.plusDays(1).plusHours(2));
		dispatchRepository.save(Dispatch.accept(s5, d1, v1));

		// 운송 중 - 상차 완료 (driver1)
		Shipment s6 = shipment(c1, comp1, "서울 송파구 올림픽로 300", "서울 성동구 왕십리로 83-21", "행사 물품 20박스", "일반",
				"350", VehicleType.CARGO, "1.0", "9.8", day);
		Dispatch ds6 = dispatchRepository.save(Dispatch.accept(s6, d1, v1));
		ds6.depart();
		ds6.pickUp();

		// 완료 (driver3)
		Shipment s7 = shipment(c2, comp2, "경기 수원시 팔달구 효원로 241", "경기 평택시 포승읍 평택항로 184", "냉동 수산물", "냉동",
				"2400", VehicleType.REFRIGERATED, "5.0", "52.0", day.minusDays(3));
		Dispatch ds7 = dispatchRepository.save(Dispatch.accept(s7, d3, v3));
		ds7.depart();
		ds7.pickUp();
		ds7.complete();

		log.info("샘플 데이터 완료 - 회사 2, 기사 3, 차량 3, 요청 7건");
	}

	private User user(String email, String name, String phone, UserType type) {
		return userRepository.save(User.builder().email(email).passwordHash(passwordEncoder.encode(PASSWORD))
				.name(name).phone(phone).userType(type).build());
	}

	private Driver driver(String email, String name, String phone, String location, String license) {
		User u = user(email, name, phone, UserType.DRIVER);
		return driverRepository.save(Driver.builder().user(u).driverType(DriverType.DIRECT).mainLocation(location)
				.licenseNumber(license).licenseExpiryDate(LocalDate.now().plusYears(5))
				.preferredStartTime(LocalTime.of(8, 0)).preferredEndTime(LocalTime.of(18, 0)).build());
	}

	private Shipment shipment(User sender, Company company, String from, String to, String memo, String cargoType,
			String weight, VehicleType type, String tonnage, String km, LocalDateTime pickupAt) {
		BigDecimal t = new BigDecimal(tonnage);
		BigDecimal d = new BigDecimal(km);
		return shipmentRepository.save(Shipment.builder().senderUser(sender).senderCompany(company)
				.pickupAddress(from).deliveryAddress(to).receiverName("수령 담당자").receiverPhone("010-9999-0000")
				.cargoType(cargoType).cargoWeight(new BigDecimal(weight)).requiredVehicleType(type).requiredTonnage(t)
				.distanceKm(d).estimatedFee(FeeCalculator.calculate(d, t, type, cargoType))
				.pickupAt(pickupAt).deliveryDueAt(pickupAt.plusHours(6)).memo(memo).build());
	}
}
