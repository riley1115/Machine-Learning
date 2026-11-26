package com.mementostudios.demo.service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.mementostudios.demo.dto.analytics.AnalyticsImportDTO;
import com.mementostudios.demo.dto.analytics.AnalyticsImportDTO.AddOnLine;
import com.mementostudios.demo.dto.analytics.AnalyticsImportDTO.CatalogItem;
import com.mementostudios.demo.dto.analytics.AnalyticsImportDTO.Named;
import com.mementostudios.demo.dto.analytics.AnalyticsImportDTO.Session;
import com.mementostudios.demo.entity.Booth.Booth;
import com.mementostudios.demo.entity.Employee.Employee;
import com.mementostudios.demo.entity.Session.AddOn;
import com.mementostudios.demo.entity.Session.BoothPackage;
import com.mementostudios.demo.entity.Session.Payment;
import com.mementostudios.demo.entity.Session.PhotoboothSession;
import com.mementostudios.demo.entity.Session.SessionAddOn;
import com.mementostudios.demo.entity.Session.SessionDetails;
import com.mementostudios.demo.entity.Session.SessionStatus;
import com.mementostudios.demo.repository.session.AnalyticsSessionRepository;

@Service
public class AnalyticsSessionService {

    private final AnalyticsSessionRepository repository;
    private final ZoneId posTimeZone;

    public AnalyticsSessionService(
            AnalyticsSessionRepository repository,
            @Value("${SMARTBOOTH_POS_TIME_ZONE:Asia/Manila}") String posTimeZone) {
        this.repository = repository;
        this.posTimeZone = ZoneId.of(posTimeZone);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AnalyticsImportDTO snapshot() {
        Map<String, Named> booths = new LinkedHashMap<>();
        Map<String, Named> employees = new LinkedHashMap<>();
        Map<String, CatalogItem> packages = new LinkedHashMap<>();
        Map<String, CatalogItem> addons = new LinkedHashMap<>();
        Map<Integer, List<AddOnLine>> addOnsBySession = new HashMap<>();

        for (SessionAddOn line : repository.findAddOns(SessionStatus.COMPLETED)) {
            AddOn addon = line.getAddOn();
            String addonId = "sb-addon-" + addon.getAddonId();
            addons.putIfAbsent(addonId, new CatalogItem(
                    addonId, addon.getAddonName(), centavos(addon.getAddonPrice())));
            addOnsBySession.computeIfAbsent(line.getSession().getSessionId(), id -> new ArrayList<>())
                    .add(new AddOnLine(addonId, centavos(line.getUnitPrice()), line.getQuantity()));
        }

        List<Session> sessions = new ArrayList<>();
        for (SessionDetails detail : repository.findDetails(SessionStatus.COMPLETED)) {
            PhotoboothSession session = detail.getSession();
            Booth booth = session.getBooth();
            Employee employee = session.getEmployee();
            BoothPackage pack = detail.getBoothPackage();
            String boothId = boothId(booth.getBoothId());
            String employeeId = "sb-employee-" + employee.getEmployeeId();
            String packageId = "sb-package-" + pack.getPackageId();
            booths.putIfAbsent(boothId, new Named(boothId, booth.getBoothName()));
            employees.putIfAbsent(employeeId, new Named(employeeId, employee.getEmployeeName()));
            packages.putIfAbsent(packageId, new CatalogItem(
                    packageId, pack.getPackageName(), centavos(pack.getPackagePrice())));
            sessions.add(new Session(
                    sessionId(session), boothId, employeeId, packageId, centavos(detail.getUnitPrice()),
                    addOnsBySession.getOrDefault(session.getSessionId(), List.of()),
                    timestamp(session.getSessionTimestamp()), "completed"));
        }

        List<AnalyticsImportDTO.Payment> payments = repository.findPayments(SessionStatus.COMPLETED).stream()
                .map(this::toPayment)
                .toList();
        return new AnalyticsImportDTO(
                List.copyOf(booths.values()), List.copyOf(employees.values()), List.copyOf(packages.values()),
                List.copyOf(addons.values()), sessions, payments);
    }

    private AnalyticsImportDTO.Payment toPayment(Payment payment) {
        var transaction = payment.getTransaction();
        // The receipt returns tender above the amount due as change for every payment method.
        BigDecimal retainedAmount = payment.getAmountPaid().min(transaction.getExpectedAmount());
        String reference = payment.getReferenceNumber();
        return new AnalyticsImportDTO.Payment(
                "sb-payment-" + payment.getPaymentId(), sessionId(transaction.getSession()),
                payment.getPaymentMethod().name().toLowerCase(Locale.ROOT), centavos(retainedAmount),
                reference == null || reference.isBlank() ? null : reference.strip(),
                timestamp(payment.getPaymentTimestamp()), "settled");
    }

    private static String boothId(String sourceId) {
        // Existing POS IDs can contain spaces, so hash the full value for a stable contract-safe ID.
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(sourceId.getBytes(StandardCharsets.UTF_8));
            return "sb-booth-" + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 must be available in the Java runtime", e);
        }
    }

    private static String sessionId(PhotoboothSession session) {
        return "sb-session-" + session.getSessionId();
    }

    private static long centavos(BigDecimal amount) {
        return amount.movePointRight(2).longValueExact();
    }

    private String timestamp(LocalDateTime value) {
        return value.atZone(posTimeZone).toInstant().truncatedTo(ChronoUnit.MICROS).toString();
    }
}
