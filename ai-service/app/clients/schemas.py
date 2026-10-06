from pydantic import BaseModel, Field
from typing import List, Optional
from uuid import UUID

class CandidateProfileSchema(BaseModel):
    headline: Optional[str] = None
    location: Optional[str] = None
    summary: Optional[str] = None

class SkillSchema(BaseModel):
    name: str
    proficiency: Optional[str] = None
    yearsExperience: Optional[int] = None

class ExperienceSchema(BaseModel):
    position: str
    company: str
    description: Optional[str] = None

class EducationSchema(BaseModel):
    degree: str
    field: Optional[str] = None
    institution: str

class LanguageSchema(BaseModel):
    name: str
    proficiency: str

class CertificateSchema(BaseModel):
    name: str
    issuer: Optional[str] = None

class CandidateAiContext(BaseModel):
    candidateId: UUID
    profile: Optional[CandidateProfileSchema] = None
    skills: List[SkillSchema] = Field(default_factory=list)
    experiences: List[ExperienceSchema] = Field(default_factory=list)
    education: List[EducationSchema] = Field(default_factory=list)
    languages: List[LanguageSchema] = Field(default_factory=list)
    certificates: List[CertificateSchema] = Field(default_factory=list)

class JobRequirementSchema(BaseModel):
    category: str
    name: str
    minimumYears: Optional[int] = None
    minimumProficiency: Optional[str] = None
    isRequired: bool

class JobAiContext(BaseModel):
    jobId: UUID
    title: str
    description: str
    location: Optional[str] = None
    requirements: List[JobRequirementSchema] = Field(default_factory=list)
