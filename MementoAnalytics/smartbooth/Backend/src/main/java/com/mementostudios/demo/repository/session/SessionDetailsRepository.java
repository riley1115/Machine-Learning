package com.mementostudios.demo.repository.session;

import org.springframework.data.jpa.repository.JpaRepository;

import com.mementostudios.demo.entity.Session.SessionDetails;

public interface SessionDetailsRepository extends JpaRepository<SessionDetails, Integer>{

}
