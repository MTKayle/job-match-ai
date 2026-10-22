"""AI service layer – extractors, embeddings, matching, explanations, and interview engine."""

from __future__ import annotations

from app.ai.cv_extractor import CVExtractedData, CVExtractor
from app.ai.embedding_service import EmbeddingService
from app.ai.explanation_generator import ExplanationGenerator, make_explanation_generator
from app.ai.interview_engine import (
    AnswerEvaluation,
    InterviewEngine,
    InterviewQuestion,
    InterviewSessionContext,
    InterviewStage,
    InterviewSummary,
    QaExchange,
    QuestionType,
    RecommendationLevel,
    make_interview_engine,
)
from app.ai.jd_extractor import JDExtractedData, JDExtractor
from app.ai.match_calculator import (
    CandidateInsightResult,
    MatchCalculator,
    RecruiterScreeningResult,
    RiskAnalysis,
    SuggestedInterviewQuestion,
    make_match_calculator,
)

__all__ = [
    "CandidateInsightResult",
    "RecruiterScreeningResult",
    "RiskAnalysis",
    "SuggestedInterviewQuestion",
    "CVExtractor",
    "CVExtractedData",
    "EmbeddingService",
    "ExplanationGenerator",
    "make_explanation_generator",
    "JDExtractor",
    "JDExtractedData",
    "MatchCalculator",
    "make_match_calculator",
    "InterviewEngine",
    "make_interview_engine",
    "InterviewQuestion",
    "AnswerEvaluation",
    "InterviewSessionContext",
    "InterviewSummary",
    "InterviewStage",
    "QuestionType",
    "RecommendationLevel",
    "QaExchange",
]
