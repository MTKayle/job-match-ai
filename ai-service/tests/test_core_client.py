import pytest
import httpx
from uuid import uuid4
from fastapi import HTTPException
from unittest.mock import AsyncMock, patch, MagicMock

from app.clients.core_client import CoreClient
from app.clients.schemas import CandidateAiContext, JobAiContext

@pytest.fixture
def mock_httpx_client():
    with patch("app.clients.core_client.httpx.AsyncClient") as mock_client:
        mock_instance = AsyncMock()
        # Mock context manager
        mock_client.return_value.__aenter__.return_value = mock_instance
        yield mock_instance

@pytest.mark.asyncio
async def test_get_candidate_success(mock_httpx_client):
    candidate_id = uuid4()
    
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = {
        "candidateId": str(candidate_id),
        "profile": {"headline": "Test Engineer"},
        "skills": [{"name": "Python", "proficiency": "Expert"}],
        "experiences": [],
        "education": [],
        "languages": [],
        "certificates": []
    }
    mock_httpx_client.get.return_value = mock_response
    
    client = CoreClient()
    result = await client.get_candidate_ai_context(candidate_id)
    
    assert isinstance(result, CandidateAiContext)
    assert result.candidateId == candidate_id
    assert result.profile.headline == "Test Engineer"
    assert len(result.skills) == 1
    
@pytest.mark.asyncio
async def test_get_candidate_not_found(mock_httpx_client):
    candidate_id = uuid4()
    
    mock_response = MagicMock()
    mock_response.status_code = 404
    mock_httpx_client.get.return_value = mock_response
    
    client = CoreClient()
    
    with pytest.raises(HTTPException) as exc_info:
        await client.get_candidate_ai_context(candidate_id)
        
    assert exc_info.value.status_code == 404

@pytest.mark.asyncio
async def test_get_candidate_unauthorized(mock_httpx_client):
    candidate_id = uuid4()
    
    mock_response = MagicMock()
    mock_response.status_code = 401
    mock_httpx_client.get.return_value = mock_response
    
    client = CoreClient()
    
    with pytest.raises(HTTPException) as exc_info:
        await client.get_candidate_ai_context(candidate_id)
        
    assert exc_info.value.status_code == 500
    assert "authentication failed" in exc_info.value.detail.lower()

@pytest.mark.asyncio
async def test_get_job_success(mock_httpx_client):
    job_id = uuid4()
    
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = {
        "jobId": str(job_id),
        "title": "Software Engineer",
        "description": "Backend role",
        "requirements": []
    }
    mock_httpx_client.get.return_value = mock_response
    
    client = CoreClient()
    result = await client.get_job_ai_context(job_id)
    
    assert isinstance(result, JobAiContext)
    assert result.title == "Software Engineer"
