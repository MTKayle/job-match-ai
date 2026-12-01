from uuid import UUID

from pydantic import BaseModel, Field


class CandidateProfileSchema(BaseModel):
    headline: str | None = None
    location: str | None = None
    summary: str | None = None


class SkillSchema(BaseModel):
    name: str
    proficiency: str | None = None
    yearsExperience: int | None = None


class ExperienceSchema(BaseModel):
    position: str
    company: str
    description: str | None = None


class EducationSchema(BaseModel):
    degree: str
    field: str | None = None
    institution: str


class LanguageSchema(BaseModel):
    name: str
    proficiency: str


class CertificateSchema(BaseModel):
    name: str
    issuer: str | None = None


class CandidateAiContext(BaseModel):
    candidateId: UUID
    profile: CandidateProfileSchema | None = None
    skills: list[SkillSchema] = Field(default_factory=list)
    experiences: list[ExperienceSchema] = Field(default_factory=list)
    education: list[EducationSchema] = Field(default_factory=list)
    languages: list[LanguageSchema] = Field(default_factory=list)
    certificates: list[CertificateSchema] = Field(default_factory=list)


class JobRequirementSchema(BaseModel):
    category: str
    name: str
    minimumYears: int | None = None
    minimumProficiency: str | None = None
    isRequired: bool


class JobAiContext(BaseModel):
    jobId: UUID
    title: str
    description: str
    location: str | None = None
    requirements: list[JobRequirementSchema] = Field(default_factory=list)
