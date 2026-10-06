package com.jobmatch.module.candidate.service;

import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

public interface StorageService {

    /**
     * Stores an uploaded file and returns the unique object key.
     */
    String store(MultipartFile file, UUID candidateId) throws IOException;

    /**
     * Loads file content by object key.
     */
    byte[] load(String objectKey) throws IOException;

    /**
     * Deletes stored file by object key.
     */
    void delete(String objectKey);
}
