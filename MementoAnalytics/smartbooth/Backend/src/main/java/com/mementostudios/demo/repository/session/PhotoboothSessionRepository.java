package com.mementostudios.demo.repository.session;

import org.springframework.data.jpa.repository.JpaRepository;

import com.mementostudios.demo.entity.Session.PhotoboothSession;
public interface PhotoboothSessionRepository extends JpaRepository<PhotoboothSession, Integer>{

}
