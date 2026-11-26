package com.mementostudios.demo.controller;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.data.domain.Pageable;

import com.mementostudios.demo.dto.PageResponseDTO;
import com.mementostudios.demo.dto.boothAssignment.BoothAssignmentResponseDTO;
import com.mementostudios.demo.dto.boothAssignment.CreateBoothAssignmentRequestDTO;
import com.mementostudios.demo.service.BoothAssignmentService;

import jakarta.validation.Valid;

@RequestMapping("/api/boothAssignment")
@RestController
@Validated
@CrossOrigin(origins = "*")
public class BoothAssignmentController {
	
	private final BoothAssignmentService boothAssignmentService;
	
	public BoothAssignmentController(BoothAssignmentService boothAssignmentService) {
		this.boothAssignmentService = boothAssignmentService;
	}
	
	@PostMapping("/assignBooth/{boothId}")
	public ResponseEntity<BoothAssignmentResponseDTO> boothAssignment(@Valid @RequestBody CreateBoothAssignmentRequestDTO dto, @PathVariable String boothId) {
		return ResponseEntity.status(HttpStatus.CREATED).body(boothAssignmentService.assignBooth(dto, boothId));
	}
	
	@GetMapping("/assignBoothRecords")
	public ResponseEntity<PageResponseDTO<BoothAssignmentResponseDTO>> getBoothAssignmentRecords(
			@RequestParam(required = false) String boothId,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "10") int size) {
		Pageable pageable = PageRequest.of(page, size, Sort.by("assignmentDate").descending());
		return ResponseEntity.ok().body(boothAssignmentService.getBoothRecord(boothId, pageable));
	}
	
	@GetMapping("/my-todays-assignment")
	public ResponseEntity<BoothAssignmentResponseDTO> getMyAssignmentToday(Authentication authentication) {
		if(authentication == null) {
			return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
		}
		
		String username = authentication.getName();
		BoothAssignmentResponseDTO dto = boothAssignmentService.getEmployeeAssignmentToday(username);
		if (dto == null) {
		    return ResponseEntity.noContent().build(); // Returns 204 instead of 404
		}
		return ResponseEntity.ok(dto);
		
	}
	
	

}
