package com.jobmatch.module.candidate;

import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.module.candidate.service.LocalStorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.nio.file.Path;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LocalStorageServiceTest {

    @TempDir
    Path tempDir;

    private LocalStorageService storageService;
    private UUID candidateId;

    @BeforeEach
    void setUp() {
        storageService = new LocalStorageService(tempDir.toString());
        candidateId = UUID.randomUUID();
    }

    @Test
    @DisplayName("store: saves valid PDF and returns object key")
    void store_ValidPdf() throws IOException {
        MockMultipartFile file = new MockMultipartFile(
                "file", "my_resume.pdf", "application/pdf", "%PDF-1.4 dummy content".getBytes()
        );

        String objectKey = storageService.store(file, candidateId);

        assertThat(objectKey).startsWith("cvs/" + candidateId + "/");
        assertThat(objectKey).endsWith("_my_resume.pdf");

        byte[] loaded = storageService.load(objectKey);
        assertThat(new String(loaded)).isEqualTo("%PDF-1.4 dummy content");
    }

    @Test
    @DisplayName("store: throws BadRequestException when file is empty")
    void store_EmptyFile() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "empty.pdf", "application/pdf", new byte[0]
        );

        assertThatThrownBy(() -> storageService.store(file, candidateId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("empty");
    }

    @Test
    @DisplayName("store: throws BadRequestException when file is not PDF")
    void store_InvalidContentType() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "resume.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx content".getBytes()
        );

        assertThatThrownBy(() -> storageService.store(file, candidateId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Only PDF");
    }

    @Test
    @DisplayName("store: throws BadRequestException when file size exceeds 10MB")
    void store_FileSizeExceeded() {
        byte[] largeBytes = new byte[11 * 1024 * 1024]; // 11MB
        MockMultipartFile file = new MockMultipartFile(
                "file", "large.pdf", "application/pdf", largeBytes
        );

        assertThatThrownBy(() -> storageService.store(file, candidateId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("maximum limit");
    }

    @Test
    @DisplayName("delete: deletes stored file")
    void delete_Success() throws IOException {
        MockMultipartFile file = new MockMultipartFile(
                "file", "temp.pdf", "application/pdf", "content".getBytes()
        );
        String objectKey = storageService.store(file, candidateId);

        storageService.delete(objectKey);

        assertThatThrownBy(() -> storageService.load(objectKey))
                .isInstanceOf(BadRequestException.class);
    }
}
