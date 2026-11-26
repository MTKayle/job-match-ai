package com.jobmatch.module.assistant.controller;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@Tag(name = "AI Assistant", description = "Gemini-powered Career Chat, JD Generator, and CV Summary Optimizer")
@RestController
@RequestMapping("/api/v1/ai-assistant")
@RequiredArgsConstructor
public class AiAssistantController {

    private final AiServiceClient aiServiceClient;

    @Operation(summary = "Role-aware AI Career & Hiring Assistant chat powered by Gemini")
    @PostMapping("/chat")
    public ResponseEntity<Map<String, Object>> chat(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> request) {
        Object msgObj = request != null ? request.get("message") : null;
        if (msgObj == null || msgObj.toString().trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "INVALID_REQUEST",
                    "message", "Vui lòng nhập nội dung câu hỏi."
            ));
        }

        Map<String, Object> result = aiServiceClient.assistantChat(enrichWithUserId(request, principal));
        if (result == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                    "error", "AI_SERVICE_UNAVAILABLE",
                    "message", "Trợ lý AI tạm thời không khả dụng. Vui lòng thử lại sau."
            ));
        }
        return ResponseEntity.ok(result);
    }

    @Operation(summary = "Generate a structured Job Description using Gemini AI (Recruiter / Admin)")
    @PostMapping("/generate-jd")
    @PreAuthorize("hasAnyRole('RECRUITER', 'ADMIN')")
    public ResponseEntity<Map<String, Object>> generateJd(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> request) {
        Object titleObj = request != null ? request.get("title") : null;
        if (titleObj == null || titleObj.toString().trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "INVALID_REQUEST",
                    "message", "Vui lòng nhập tiêu đề công việc để AI tạo mô tả."
            ));
        }

        Map<String, Object> result = aiServiceClient.generateJd(enrichWithUserId(request, principal));
        if (result == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                    "error", "AI_SERVICE_UNAVAILABLE",
                    "message", "Dịch vụ AI tạo JD tạm thời không khả dụng. Vui lòng thử lại sau."
            ));
        }
        return ResponseEntity.ok(result);
    }

    @Operation(summary = "Optimize candidate CV professional summary using Gemini AI (Candidate / Admin)")
    @PostMapping("/optimize-cv-summary")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'ADMIN')")
    public ResponseEntity<Map<String, Object>> optimizeCvSummary(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> request) {
        Map<String, Object> result = aiServiceClient.optimizeCvSummary(enrichWithUserId(request, principal));
        if (result == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                    "error", "AI_SERVICE_UNAVAILABLE",
                    "message", "Dịch vụ AI tối ưu CV tạm thời không khả dụng. Vui lòng thử lại sau."
            ));
        }
        return ResponseEntity.ok(result);
    }

    private Map<String, Object> enrichWithUserId(Map<String, Object> raw, UserPrincipal principal) {
        Map<String, Object> payload = raw != null ? new HashMap<>(raw) : new HashMap<>();
        if (principal != null) {
            payload.put("user_id", principal.getId().toString());
        }
        return payload;
    }
}
