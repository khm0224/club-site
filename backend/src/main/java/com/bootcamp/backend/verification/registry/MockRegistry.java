package com.bootcamp.backend.verification.registry;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.verification.registry.RegistryData.Business;
import com.bootcamp.backend.verification.registry.RegistryData.Carrier;
import com.bootcamp.backend.verification.registry.RegistryData.FreightCert;
import com.bootcamp.backend.verification.registry.RegistryData.License;
import com.bootcamp.backend.verification.registry.RegistryData.OwnerKind;
import com.bootcamp.backend.verification.registry.RegistryData.Person;
import com.bootcamp.backend.verification.registry.RegistryData.Vehicle;
import com.bootcamp.backend.verification.verifier.Formats;

import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * 가상 기관 데이터. 서버 시작 시 resources/mock/registry.json 을 한 번 읽어 메모리에 둡니다.
 * 읽을 때 데이터가 잘못됐으면(검증번호가 틀린 사업자번호, 없는 운송사 등) 바로 실패해서 서버가 안 켜집니다.
 */
@Component
public class MockRegistry {

	private static final String PATH = "mock/registry.json";

	private final Map<String, Person> peopleByPhone;
	private final Map<String, License> licenses;
	private final Map<String, FreightCert> freightCerts;
	private final Map<String, Business> businesses;
	private final Map<String, Carrier> carriers;
	private final Map<String, Vehicle> vehicles;

	/** Spring 이 쓰는 생성자: classpath 의 registry.json */
	public MockRegistry() {
		this(readClasspath());
	}

	/** 테스트 등에서 직접 데이터를 넣을 때 */
	public MockRegistry(RegistryData data) {
		this.peopleByPhone = index(data.people(), p -> phoneKey(p.phone()));
		this.licenses = index(data.licenses(), l -> l.number().trim());
		this.freightCerts = index(data.freightCerts(), c -> c.number().trim());
		this.businesses = index(data.businesses(), b -> BusinessNumbers.normalize(b.number()));
		this.carriers = index(data.carriers(), c -> BusinessNumbers.normalize(c.businessNumber()));
		this.vehicles = index(data.vehicles(), v -> Formats.normalizePlate(v.plate()));
		validate();
	}

	public Optional<Person> person(String phone) {
		return Optional.ofNullable(phone).map(p -> peopleByPhone.get(phoneKey(p)));
	}

	public Optional<License> license(String number) {
		return Optional.ofNullable(number).map(n -> licenses.get(n.trim()));
	}

	public Optional<FreightCert> freightCert(String number) {
		return Optional.ofNullable(number).map(n -> freightCerts.get(n.trim()));
	}

	public Optional<Business> business(String businessNumber) {
		return Optional.ofNullable(businessNumber).map(n -> businesses.get(BusinessNumbers.normalize(n)));
	}

	public Optional<Carrier> carrier(String businessNumber) {
		return Optional.ofNullable(businessNumber).map(n -> carriers.get(BusinessNumbers.normalize(n)));
	}

	public Optional<Vehicle> vehicle(String plate) {
		return Optional.ofNullable(plate).map(p -> vehicles.get(Formats.normalizePlate(p)));
	}

	private void validate() {
		businesses.keySet().forEach(n -> {
			if (!BusinessNumbers.isValid(n)) {
				throw new IllegalStateException("registry.json: 검증번호가 틀린 사업자번호 " + n);
			}
		});
		carriers.keySet().forEach(n -> {
			if (!businesses.containsKey(n)) {
				throw new IllegalStateException("registry.json: carriers 의 " + n + " 이 businesses 에 없음");
			}
		});
		vehicles.values().forEach(v -> {
			if (v.owner().type() == OwnerKind.COMPANY
					&& !businesses.containsKey(BusinessNumbers.normalize(v.owner().businessNumber()))) {
				throw new IllegalStateException("registry.json: 차량 " + v.plate() + " 의 명의 회사가 businesses 에 없음");
			}
		});
	}

	private static String phoneKey(String phone) {
		return phone.replaceAll("[^0-9]", "");
	}

	private static <T> Map<String, T> index(List<T> items, Function<T, String> key) {
		return (items == null ? List.<T>of() : items).stream()
				.collect(Collectors.toUnmodifiableMap(key, Function.identity()));
	}

	private static RegistryData readClasspath() {
		try (InputStream in = new ClassPathResource(PATH).getInputStream()) {
			// JSON 은 주석이 없어서 registry.json 의 설명은 "note" · "_설명" 칸에 적음 → 모르는 칸은 무시하고 읽음
			return JsonMapper.builder().disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).build()
					.readValue(in, RegistryData.class);
		} catch (IOException e) {
			throw new UncheckedIOException("registry.json 을 읽지 못했습니다: " + PATH, e);
		}
	}
}
