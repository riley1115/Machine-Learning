package com.mementostudios.demo.repository.session;

import org.springframework.data.jpa.repository.JpaRepository;

import com.mementostudios.demo.entity.Session.Receipt;

public interface ReceiptRepository extends JpaRepository<Receipt, Integer>{

}
