package com.bootcamp.backend.request.entity;

/** 포장 형태 shipments.cargo_packaging_type, shipment_cargo_items.quantity_unit */
public enum PackagingType {
    PALLET("팔레트"),
    BOX("박스"),
    BUNDLE("묶음"),
    SACK("포대"),
    TON_BAG("톤백"),
    DRUM("드럼통"),
    ROLL("롤"),
    CRATE("목재 상자"),
    UNPACKED("포장 없음"),
    OTHER("기타");

    private final String label;

    PackagingType(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}