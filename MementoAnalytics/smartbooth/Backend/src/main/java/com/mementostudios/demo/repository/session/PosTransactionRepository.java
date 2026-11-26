package com.mementostudios.demo.repository.session;

import org.springframework.data.jpa.repository.JpaRepository;

import com.mementostudios.demo.entity.Session.PosTransaction;

public interface PosTransactionRepository extends JpaRepository<PosTransaction, Integer>{

}
