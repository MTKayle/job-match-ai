package com.jobmatch.module.candidate.service;

import com.jobmatch.core.exception.BadRequestException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

@Slf4j
@Service
public class LocalStorageService implements StorageService {

    private final Path baseStoragePath;
    private static final long MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

    public LocalStorageService(@Value("${app.storage.local-dir:./uploads}") String storageDir) {
        this.baseStoragePath = Paths.get(storageDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.baseStoragePath);
        } catch (IOException e) {
            throw new IllegalStateException("Could not create storage directory: " + this.baseStoragePath, e);
        }
    }

    @Override
    public String store(MultipartFile file, UUID candidateId) throws IOException {
        if (file.isEmpty()) {
            throw new BadRequestException("Uploaded file is empty", "FILE_EMPTY");
        }

        if (file.getSize() > MAX_FILE_SIZE) {
            throw new BadRequestException("File size exceeds maximum limit of 10MB", "FILE_TOO_LARGE");
        }

        String contentType = file.getContentType();
        if (contentType == null || !contentType.equalsIgnoreCase("application/pdf")) {
            throw new BadRequestException("Only PDF files are supported", "INVALID_FILE_TYPE");
        }

        String originalFilename = StringUtils.cleanPath(
                file.getOriginalFilename() != null ? file.getOriginalFilename() : "document.pdf"
        );

        String objectKey = "cvs/" + candidateId + "/" + UUID.randomUUID() + "_" + originalFilename;
        Path targetLocation = this.baseStoragePath.resolve(objectKey).normalize();

        // Security check: prevent directory traversal
        if (!targetLocation.startsWith(this.baseStoragePath)) {
            throw new BadRequestException("Invalid file path", "INVALID_FILE_PATH");
        }

        Files.createDirectories(targetLocation.getParent());
        Files.copy(file.getInputStream(), targetLocation, StandardCopyOption.REPLACE_EXISTING);

        log.info("Stored file successfully at objectKey: {}", objectKey);
        return objectKey;
    }

    @Override
    public byte[] load(String objectKey) throws IOException {
        Path filePath = this.baseStoragePath.resolve(objectKey).normalize();
        if (!Files.exists(filePath) || !filePath.startsWith(this.baseStoragePath)) {
            throw new BadRequestException("File not found at: " + objectKey, "FILE_NOT_FOUND");
        }
        return Files.readAllBytes(filePath);
    }

    @Override
    public void delete(String objectKey) {
        try {
            Path filePath = this.baseStoragePath.resolve(objectKey).normalize();
            if (filePath.startsWith(this.baseStoragePath)) {
                Files.deleteIfExists(filePath);
                log.info("Deleted file at: {}", objectKey);
            }
        } catch (IOException e) {
            log.warn("Failed to delete file at {}: {}", objectKey, e.getMessage());
        }
    }
}
