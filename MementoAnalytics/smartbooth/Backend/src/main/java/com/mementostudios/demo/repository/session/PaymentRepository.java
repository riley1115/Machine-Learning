package com.mementostudios.demo.repository.session;
import org.springframework.data.jpa.repository.JpaRepository;

import com.mementostudios.demo.entity.Session.Payment;

public interface PaymentRepository extends JpaRepository<Payment, Integer>{

}
