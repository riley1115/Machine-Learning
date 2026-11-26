package com.mementostudios.demo.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.mementostudios.demo.service.BoothSessionService;

import jakarta.validation.Valid;

import com.mementostudios.demo.dto.session.CreateSessionRequestDTO;
import com.mementostudios.demo.dto.session.ReceiptResponseDTO;
import com.mementostudios.demo.entity.Session.AddOn;
import com.mementostudios.demo.entity.Session.BoothPackage;

@RestController
@RequestMapping("/api/session")
@CrossOrigin(origins = "*")
public class BoothSessionController {
	
	private final BoothSessionService boothSessionService;
	
	public BoothSessionController(BoothSessionService boothSessionService) {
		this.boothSessionService = boothSessionService;
	}
	
	@GetMapping("/packages")
	@PreAuthorize("hasAnyRole('ADMIN', 'STAFF')")
	public ResponseEntity<List<BoothPackage>> getAllPackages() {
		return ResponseEntity.ok().body(boothSessionService.getAllPackages());
	}
	
	@GetMapping("/addons")
	@PreAuthorize("hasAnyRole('ADMIN', 'STAFF')")
	public ResponseEntity<List<AddOn>> getAllAddOns() {
		return ResponseEntity.ok().body(boothSessionService.getAllAddOn());
	}
	
	@PostMapping("/complete")
	public ResponseEntity<ReceiptResponseDTO> completeSession(@Valid @RequestBody CreateSessionRequestDTO dto, Authentication authentication) {
	    if (authentication == null) {
	        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
	    }
	    return ResponseEntity.status(HttpStatus.CREATED)
	            .body(boothSessionService.completeSession(dto, authentication.getName()));
	}
}
