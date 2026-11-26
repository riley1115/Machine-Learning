package com.mementostudios.demo.repository.session;

import org.springframework.data.jpa.repository.JpaRepository;

import com.mementostudios.demo.entity.Session.BoothPackage;


public interface BoothPackageRepository extends JpaRepository<BoothPackage, Integer> {
	boolean existsByPackageName(String packageName);
}
