package com.jobmatch.module.application.dto;

import com.jobmatch.module.application.entity.ApplicationStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.ZonedDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApplicationStatusHistoryResponse {
    private UUID id;
    private UUID applicationId;
    private ApplicationStatus fromStatus;
    private ApplicationStatus toStatus;
    private UUID changedById;
    private String changedByName;
    private String note;
    private ZonedDateTime createdAt;
}
