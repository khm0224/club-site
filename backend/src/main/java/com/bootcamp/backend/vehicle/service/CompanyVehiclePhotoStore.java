package com.bootcamp.backend.vehicle.service;

import java.util.Base64;
import javax.sql.DataSource;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import com.bootcamp.backend.file.ProfileImageProcessor;
import com.bootcamp.backend.common.exception.BusinessException;

/**
 * Photo changes participate in the vehicle registration transaction.
 * 디코딩(느림)은 prepare 로 트랜잭션 <b>전에</b> 하고, 트랜잭션 안에서는 store 로 저장만 함 (REPORT 23: DB 연결을 붙잡고 디코딩하지 않게)
 */
@Service
public class CompanyVehiclePhotoStore {
    private final JdbcTemplate jdbc;
    private final ProfileImageProcessor processor;
    public CompanyVehiclePhotoStore(DataSource source, ProfileImageProcessor processor,
            @org.springframework.beans.factory.annotation.Value("${app.vehicle-reservations.initialize-schema:true}") boolean initialize) {
        jdbc=new JdbcTemplate(source); this.processor=processor;
        if(initialize) new ResourceDatabasePopulator(new ClassPathResource("company-vehicle-photos.sql")).execute(source);
    }
    public record Photo(byte[] bytes, String contentType) {}
    /** 저장할 사진 변경. KEEP = 그대로, REMOVE = 지움, 그 밖 = image 로 바꿈 */
    public record Change(boolean keep, Photo image) {
        static final Change KEEP = new Change(true, null);
        static final Change REMOVE = new Change(false, null);
    }
    /** DB 를 쓰지 않음: 사진 글자를 검사 · 디코딩 · 다시 인코딩 (트랜잭션 전에 부름) */
    public Change prepare(String data) {
        if(data==null) return Change.KEEP; // Omitted: retain existing photo. Empty: remove it.
        if(data.isEmpty()) return Change.REMOVE;
        if(!data.matches("^data:image/(jpeg|png);base64,[A-Za-z0-9+/=\\r\\n]+$"))
            throw BusinessException.badRequest("차량 사진은 JPG 또는 PNG 파일로 선택해 주세요.");
        byte[] input;
        try { input=Base64.getMimeDecoder().decode(data.substring(data.indexOf(',')+1)); }
        catch(IllegalArgumentException e) { throw BusinessException.badRequest("차량 사진 파일을 읽을 수 없습니다."); }
        if(input.length>5*1024*1024) throw BusinessException.badRequest("차량 사진은 5MB 이하로 선택해 주세요.");
        var image=processor.process(input);
        return new Change(false, new Photo(image.bytes(), image.contentType()));
    }
    /** 트랜잭션 안에서 저장만 */
    public void store(Long id,Change change) {
        if(change.keep()) return;
        if(change.image()==null) { jdbc.update("delete from company_vehicle_photos where vehicle_id=?",id); return; }
        jdbc.update("insert into company_vehicle_photos(vehicle_id,image_bytes,content_type) values (?,?,?) on conflict(vehicle_id) do update set image_bytes=excluded.image_bytes,content_type=excluded.content_type,updated_at=localtimestamp",id,change.image().bytes(),change.image().contentType());
    }
    public Photo read(Long id) {
        return jdbc.query("select image_bytes,content_type from company_vehicle_photos where vehicle_id=?",
            (r,n)->new Photo(r.getBytes(1),r.getString(2)),id).stream().findFirst()
            .orElseThrow(()->BusinessException.notFound("등록된 차량 사진이 없습니다."));
    }
    public String url(Long id) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from company_vehicle_photos where vehicle_id=?)",Boolean.class,id))
            ? "/api/companies/me/vehicles/"+id+"/image" : null;
    }
}
