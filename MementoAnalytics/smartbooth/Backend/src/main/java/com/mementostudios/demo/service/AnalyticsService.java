package com.mementostudios.demo.service;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@Service
public class AnalyticsService {

    private static final Logger LOGGER = LoggerFactory.getLogger(AnalyticsService.class);

    private final AnalyticsSessionService sessions;
    private final RestClient client;

    public AnalyticsService(
            AnalyticsSessionService sessions,
            RestClient.Builder clientBuilder,
            @Value("${SMARTBOOTH_ANALYTICS_URL:http://127.0.0.1:8017}") String analyticsUrl) {
        this.sessions = sessions;
        var httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        var requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofSeconds(15));
        this.client = clientBuilder.baseUrl(analyticsUrl).requestFactory(requestFactory).build();
    }

    public ResponseEntity<String> dashboard(String start, String end, String booth, String event) {
        var snapshot = sessions.snapshot();
        try {
            var response = client.post()
                    .uri(builder -> builder.path("/api/internal/smartbooth/dashboard")
                            .queryParamIfPresent("start", Optional.ofNullable(start))
                            .queryParamIfPresent("end", Optional.ofNullable(end))
                            .queryParamIfPresent("booth", Optional.ofNullable(booth))
                            .queryParamIfPresent("event", Optional.ofNullable(event))
                            .build())
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(snapshot)
                    .retrieve()
                    .toEntity(String.class);
            return jsonResponse(response.getStatusCode().value(), response.getBody());
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 422) {
                return jsonResponse(422, e.getResponseBodyAsString());
            }
            LOGGER.warn("Analytics service responded with HTTP {}", e.getStatusCode().value());
            return unavailable();
        } catch (RestClientException e) {
            LOGGER.warn("Analytics service request failed ({})", e.getClass().getSimpleName());
            return unavailable();
        }
    }

    private static ResponseEntity<String> unavailable() {
        return jsonResponse(HttpStatus.SERVICE_UNAVAILABLE.value(),
                "{\"message\":\"Analytics service is unavailable.\"}");
    }

    private static ResponseEntity<String> jsonResponse(int status, String body) {
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_JSON)
                .cacheControl(CacheControl.noStore())
                .body(body);
    }
}
