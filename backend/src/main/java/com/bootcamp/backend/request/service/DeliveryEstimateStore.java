package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;
import javax.sql.DataSource;
import org.springframework.stereotype.Repository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

/** Additive metadata. Existing delivery_at values are left untouched. */
@Repository
public class DeliveryEstimateStore {
    private final JdbcTemplate jdbc;
    public DeliveryEstimateStore(DataSource source,
            @org.springframework.beans.factory.annotation.Value("${app.delivery-estimates.initialize-schema:true}") boolean initialize) {
        jdbc=new JdbcTemplate(source);
        if(initialize) new ResourceDatabasePopulator(new ClassPathResource("shipment-delivery-estimates.sql")).execute(source);
    }
    public record Estimate(LocalDateTime automaticDeliveryAt,String source) {}
    public Estimate find(Long id) {
        return jdbc.query("select automatic_delivery_at,source from shipment_delivery_estimates where shipment_id=?",
            (r,n)->new Estimate(r.getObject(1,LocalDateTime.class),r.getString(2)),id).stream().findFirst().orElse(null);
    }
    public void save(Long id,LocalDateTime automatic,String source) {
        jdbc.update("insert into shipment_delivery_estimates(shipment_id,automatic_delivery_at,source) values (?,?,?) on conflict(shipment_id) do update set automatic_delivery_at=excluded.automatic_delivery_at,source=excluded.source",id,automatic,source);
    }
    public void cacheMissing(Long id,LocalDateTime automatic) {
        jdbc.update("""
            insert into shipment_delivery_estimates(shipment_id,automatic_delivery_at,source)
            select shipment_id,?,'AUTO' from shipments where shipment_id=? and delivery_at is null
              and status in ('REQUESTED','ASSIGNED','PICKED_UP')
            on conflict(shipment_id) do nothing
            """,automatic,id);
    }
}
