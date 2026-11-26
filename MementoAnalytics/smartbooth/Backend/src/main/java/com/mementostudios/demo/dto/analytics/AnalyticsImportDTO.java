package com.mementostudios.demo.dto.analytics;

import java.util.List;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

public record AnalyticsImportDTO(
        List<Named> booths,
        List<Named> employees,
        List<CatalogItem> packages,
        List<CatalogItem> addons,
        List<Session> sessions,
        List<Payment> payments) {

    public record Named(String id, String name) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record CatalogItem(String id, String name, long priceCentavos) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record AddOnLine(String addonId, long unitPriceCentavos, int quantity) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record Session(
            String id,
            String boothId,
            String employeeId,
            String packageId,
            long packagePriceCentavos,
            List<AddOnLine> addons,
            String recordedAt,
            String status) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record Payment(
            String id,
            String sessionId,
            String method,
            long amountCentavos,
            String reference,
            String occurredAt,
            String status) {}
}
