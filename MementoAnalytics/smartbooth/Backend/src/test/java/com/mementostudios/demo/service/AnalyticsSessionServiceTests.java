package com.mementostudios.demo.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mementostudios.demo.entity.Booth.Booth;
import com.mementostudios.demo.entity.Employee.Employee;
import com.mementostudios.demo.entity.Session.AddOn;
import com.mementostudios.demo.entity.Session.BoothPackage;
import com.mementostudios.demo.entity.Session.Payment;
import com.mementostudios.demo.entity.Session.PaymentMethod;
import com.mementostudios.demo.entity.Session.PhotoboothSession;
import com.mementostudios.demo.entity.Session.PosTransaction;
import com.mementostudios.demo.entity.Session.SessionAddOn;
import com.mementostudios.demo.entity.Session.SessionDetails;
import com.mementostudios.demo.entity.Session.SessionStatus;
import com.mementostudios.demo.repository.session.AnalyticsSessionRepository;

class AnalyticsSessionServiceTests {

    @Test
    void completedSessionUsesCheckoutPricesAndRetainedPayment() {
        var booth = new Booth();
        booth.setBoothId("BoothId - 001");
        booth.setBoothName("Memento Studio");
        var employee = new Employee();
        employee.setEmployeeId(8);
        employee.setEmployeeName("Attendant");
        var pack = new BoothPackage();
        pack.setPackageId(3);
        pack.setPackageName("Package A");
        pack.setPackagePrice(new BigDecimal("300.00"));
        var addon = new AddOn();
        addon.setAddonId(1);
        addon.setAddonName("Extra Strip");
        addon.setAddonPrice(new BigDecimal("125.00"));

        var session = new PhotoboothSession();
        session.setSessionId(17);
        session.setBooth(booth);
        session.setEmployee(employee);
        session.setSessionTimestamp(LocalDateTime.parse("2026-11-26T18:30:00.123456789"));
        var detail = new SessionDetails();
        detail.setSession(session);
        detail.setBoothPackage(pack);
        detail.setUnitPrice(new BigDecimal("250.00"));
        var line = new SessionAddOn();
        line.setSession(session);
        line.setAddOn(addon);
        line.setQuantity(2);
        line.setUnitPrice(new BigDecimal("100.25"));
        var transaction = new PosTransaction();
        transaction.setSession(session);
        transaction.setExpectedAmount(new BigDecimal("450.50"));
        var payment = new Payment();
        payment.setPaymentId(23);
        payment.setTransaction(transaction);
        payment.setPaymentMethod(PaymentMethod.GCASH);
        payment.setReferenceNumber("  GC-123  ");
        payment.setAmountPaid(new BigDecimal("500.00"));
        payment.setPaymentTimestamp(LocalDateTime.parse("2026-11-26T18:30:01"));

        var repository = new AnalyticsSessionRepository() {
            @Override
            public List<SessionDetails> findDetails(SessionStatus status) {
                assertThat(status).isEqualTo(SessionStatus.COMPLETED);
                return List.of(detail);
            }

            @Override
            public List<SessionAddOn> findAddOns(SessionStatus status) {
                assertThat(status).isEqualTo(SessionStatus.COMPLETED);
                return List.of(line);
            }

            @Override
            public List<Payment> findPayments(SessionStatus status) {
                assertThat(status).isEqualTo(SessionStatus.COMPLETED);
                return List.of(payment);
            }
        };
        var service = new AnalyticsSessionService(repository, "Asia/Manila");

        var snapshot = service.snapshot();
        var body = new ObjectMapper().valueToTree(snapshot);
        String boothId = body.at("/booths/0/id").asText();
        assertThat(boothId).matches("sb-booth-[a-f0-9]{64}");
        assertThat(body.at("/sessions/0/booth_id").asText()).isEqualTo(boothId);
        assertThat(body.at("/sessions/0/recorded_at").asText()).isEqualTo("2026-11-26T10:30:00.123456Z");
        assertThat(body.at("/sessions/0/package_price_centavos").asLong()).isEqualTo(25000);
        assertThat(body.at("/sessions/0/addons/0/unit_price_centavos").asLong()).isEqualTo(10025);
        assertThat(body.at("/sessions/0/addons/0/quantity").asInt()).isEqualTo(2);
        assertThat(body.at("/payments/0/session_id").asText()).isEqualTo("sb-session-17");
        assertThat(body.at("/payments/0/amount_centavos").asLong()).isEqualTo(45050);
        assertThat(body.at("/payments/0/reference").asText()).isEqualTo("GC-123");
        assertThat(body.at("/payments/0/method").asText()).isEqualTo("gcash");
        assertThat(service.snapshot()).isEqualTo(snapshot);
    }
}
