package com.jobmatch.module.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminSystemHealthResponse {
    private String checkedAt;
    private List<ServiceHealthItem> services;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ServiceHealthItem {
        private String key;
        private String name;
        private Integer port;
        private String status;
        private long latencyMs;
        private String detail;
    }
}
