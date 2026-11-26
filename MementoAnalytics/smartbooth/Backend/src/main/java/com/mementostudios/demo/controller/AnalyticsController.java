package com.mementostudios.demo.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.mementostudios.demo.service.AnalyticsService;

@RestController
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/api/analytics")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<String> dashboard(
            @RequestParam(name = "start", required = false) String start,
            @RequestParam(name = "end", required = false) String end,
            @RequestParam(name = "booth", required = false) String booth,
            @RequestParam(name = "event", required = false) String event) {
        return analyticsService.dashboard(start, end, booth, event);
    }
}
