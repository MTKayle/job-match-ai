package com.jobmatch.module.notification.service;

import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationStatus;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class NotificationService {
    
    public void notifyApplicationReceived(Application application) {
        log.info("Notification: Application received for job {} by candidate {}", 
            application.getJob().getId(), application.getCandidate().getId());
    }

    public void notifyStatusUpdated(Application application, ApplicationStatus oldStatus, ApplicationStatus newStatus) {
        log.info("Notification: Application status updated from {} to {} for job {} by candidate {}", 
            oldStatus, newStatus, application.getJob().getId(), application.getCandidate().getId());
    }
}
