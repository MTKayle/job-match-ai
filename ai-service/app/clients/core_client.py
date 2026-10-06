import httpx
import logging
from uuid import UUID
from fastapi import HTTPException
from app.core.config import settings
from app.clients.schemas import CandidateAiContext, JobAiContext

logger = logging.getLogger(__name__)

class CoreClient:
    def __init__(self):
        self.base_url = settings.java_core_url.rstrip("/")
        self.headers = {"X-Internal-Key": settings.ai_internal_key}
        self.timeout = httpx.Timeout(10.0, connect=5.0)

    async def get_candidate_ai_context(self, candidate_id: UUID) -> CandidateAiContext:
        url = f"{self.base_url}/internal/candidates/{candidate_id}/ai-context"
        
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.get(url, headers=self.headers)
                
            if response.status_code == 404:
                raise HTTPException(status_code=404, detail="Candidate not found in Core Service")
            if response.status_code == 401 or response.status_code == 403:
                logger.error("Core API Authentication failed")
                raise HTTPException(status_code=500, detail="Internal Core API authentication failed")
                
            response.raise_for_status()
            
            data = response.json()
            return CandidateAiContext(**data)
            
        except httpx.RequestError as exc:
            logger.error(f"Failed to connect to Core API: {exc}")
            raise HTTPException(status_code=503, detail="Core API is unavailable")

    async def get_job_ai_context(self, job_id: UUID) -> JobAiContext:
        url = f"{self.base_url}/internal/jobs/{job_id}/ai-context"
        
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.get(url, headers=self.headers)
                
            if response.status_code == 404:
                raise HTTPException(status_code=404, detail="Job not found in Core Service")
            if response.status_code == 501:
                raise HTTPException(status_code=501, detail="Job module not yet available in Java Core")
            if response.status_code == 401 or response.status_code == 403:
                logger.error("Core API Authentication failed")
                raise HTTPException(status_code=500, detail="Internal Core API authentication failed")
                
            response.raise_for_status()
            
            data = response.json()
            return JobAiContext(**data)
            
        except httpx.RequestError as exc:
            logger.error(f"Failed to connect to Core API: {exc}")
            raise HTTPException(status_code=503, detail="Core API is unavailable")
