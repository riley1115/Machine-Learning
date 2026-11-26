package com.mementostudios.demo.repository.session;

import org.springframework.data.jpa.repository.JpaRepository;

import com.mementostudios.demo.entity.Session.AddOn;

public interface AddOnRepository extends JpaRepository<AddOn, Integer> { 
	boolean existsByAddonName(String addOnName);

}
