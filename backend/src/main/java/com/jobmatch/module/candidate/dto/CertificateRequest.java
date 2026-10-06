package com.jobmatch.module.candidate.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CertificateRequest {

    @NotBlank(message = "Certificate name is required")
    @Size(max = 255, message = "Name must not exceed 255 characters")
    private String name;

    @Size(max = 255, message = "Issuer must not exceed 255 characters")
    private String issuer;

    private LocalDate issuedOn;

    private LocalDate expiryDate;

    @Size(max = 255, message = "Credential ID must not exceed 255 characters")
    private String credentialId;

    @Size(max = 1024, message = "Credential URL must not exceed 1024 characters")
    private String credentialUrl;
}
