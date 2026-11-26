package com.mementostudios.demo.repository.session;

import java.util.List;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import com.mementostudios.demo.entity.Session.Payment;
import com.mementostudios.demo.entity.Session.PhotoboothSession;
import com.mementostudios.demo.entity.Session.SessionAddOn;
import com.mementostudios.demo.entity.Session.SessionDetails;
import com.mementostudios.demo.entity.Session.SessionStatus;

public interface AnalyticsSessionRepository extends Repository<PhotoboothSession, Integer> {

    @Query("""
            select detail from SessionDetails detail
            join fetch detail.session s
            join fetch s.booth
            join fetch s.employee
            join fetch detail.boothPackage
            where s.sessionStatus = :status
            order by s.sessionId, detail.sessionDetailId
            """)
    List<SessionDetails> findDetails(@Param("status") SessionStatus status);

    @Query("""
            select line from SessionAddOn line
            join fetch line.session s
            join fetch line.addOn
            where s.sessionStatus = :status
            order by line.sessionAddonId
            """)
    List<SessionAddOn> findAddOns(@Param("status") SessionStatus status);

    @Query("""
            select payment from Payment payment
            join fetch payment.transaction t
            join fetch t.session s
            where s.sessionStatus = :status
            order by payment.paymentId
            """)
    List<Payment> findPayments(@Param("status") SessionStatus status);
}
