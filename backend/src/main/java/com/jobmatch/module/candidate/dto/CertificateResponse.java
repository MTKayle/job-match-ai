package com.jobmatch.module.candidate.dto;

import com.jobmatch.module.candidate.entity.Certificate;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CertificateResponse {

    private UUID id;
    private String name;
    private String issuer;
    private LocalDate issuedOn;
    private LocalDate expiryDate;
    private String credentialId;
    private String credentialUrl;

    public static CertificateResponse fromEntity(Certificate cert) {
        return CertificateResponse.builder()
                .id(cert.getId())
                .name(cert.getName())
                .issuer(cert.getIssuer())
                .issuedOn(cert.getIssuedOn())
                .expiryDate(cert.getExpiryDate())
                .credentialId(cert.getCredentialId())
                .credentialUrl(cert.getCredentialUrl())
                .build();
    }
}
