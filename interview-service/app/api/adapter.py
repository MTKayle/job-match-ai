"""Snapshot data adapter for bridging Java Core and AI engine schemas."""

from __future__ import annotations

from typing import Any


def extract_candidate_name(snapshot_data: dict[str, Any] | None) -> str:
    """Extract candidate name from snapshot data, checking both nested and flat structures."""
    if not snapshot_data or not isinstance(snapshot_data, dict):
        return ""
    cand = snapshot_data.get("candidate")
    if isinstance(cand, dict):
        name = (
            cand.get("candidate_name") or cand.get("candidateName") or cand.get("name")
        )
        if name:
            return str(name).strip()
    return str(
        snapshot_data.get("candidate_name")
        or snapshot_data.get("candidateName")
        or snapshot_data.get("name")
        or ""
    ).strip()


def extract_job_title(snapshot_data: dict[str, Any] | None) -> str:
    """Extract job title from snapshot data, checking both nested and flat structures."""
    if not snapshot_data or not isinstance(snapshot_data, dict):
        return ""
    job = snapshot_data.get("job")
    if isinstance(job, dict):
        title = job.get("job_title") or job.get("jobTitle") or job.get("title")
        if title:
            return str(title).strip()
    return str(
        snapshot_data.get("job_title")
        or snapshot_data.get("jobTitle")
        or snapshot_data.get("title")
        or ""
    ).strip()


def extract_required_skills(snapshot_data: dict[str, Any] | None) -> list[str]:
    """Extract required skills from snapshot data, handling Java Core requirements array."""
    if not snapshot_data or not isinstance(snapshot_data, dict):
        return []
    job = snapshot_data.get("job")
    job_dict = job if isinstance(job, dict) else snapshot_data

    skills: list[str] = []

    # Check Java Core 'requirements' list
    raw_req = job_dict.get("requirements")
    if isinstance(raw_req, list):
        for item in raw_req:
            if isinstance(item, dict):
                # If isRequired is present, include if True; otherwise include by default
                if item.get("isRequired", True):
                    name = (
                        item.get("name")
                        or item.get("skill_name")
                        or item.get("skillName")
                    )
                    if name:
                        skills.append(str(name).strip())
            elif isinstance(item, str):
                skills.append(item.strip())

    # Fallback to standard required_skills / requiredSkills
    alt_req = job_dict.get("required_skills") or job_dict.get("requiredSkills")
    if isinstance(alt_req, list):
        for item in alt_req:
            if isinstance(item, dict):
                name = (
                    item.get("name") or item.get("skill_name") or item.get("skillName")
                )
                if name:
                    skills.append(str(name).strip())
            elif isinstance(item, str):
                skills.append(item.strip())

    # Deduplicate while preserving order
    seen: set[str] = set()
    result: list[str] = []
    for s in skills:
        if s and s not in seen:
            seen.add(s)
            result.append(s)
    return result


def adapt_snapshot_data(snapshot_data: dict[str, Any] | None) -> dict[str, Any]:
    """Adapt Java Core snapshotData into CV and JD context dictionaries for prompt builders and engine."""
    if not snapshot_data or not isinstance(snapshot_data, dict):
        return {
            "cv_context": {
                "candidate_name": "",
                "summary": "",
                "skills": [],
                "experiences": [],
                "projects": [],
                "educations": [],
                "certifications": [],
            },
            "jd_context": {
                "job_title": "",
                "company_name": "",
                "description": "",
                "required_skills": [],
                "preferred_skills": [],
                "job_level": "",
                "job_type": "",
                "min_experience_years": 0,
            },
        }

    cand = snapshot_data.get("candidate")
    c_dict = cand if isinstance(cand, dict) else snapshot_data

    job = snapshot_data.get("job")
    j_dict = job if isinstance(job, dict) else snapshot_data

    candidate_name = extract_candidate_name(snapshot_data)
    job_title = extract_job_title(snapshot_data)
    required_skills = extract_required_skills(snapshot_data)

    # Extract candidate skills
    raw_cand_skills = c_dict.get("skills") or []
    cand_skills: list[str] = []
    if isinstance(raw_cand_skills, list):
        for s in raw_cand_skills:
            if isinstance(s, dict):
                name = s.get("name") or s.get("skill_name")
                if name:
                    cand_skills.append(str(name))
            elif isinstance(s, str):
                cand_skills.append(s)
    elif isinstance(raw_cand_skills, str):
        cand_skills.append(raw_cand_skills)

    # Extract preferred skills
    raw_req = j_dict.get("requirements")
    pref_skills: list[str] = []
    if isinstance(raw_req, list):
        for item in raw_req:
            if isinstance(item, dict) and item.get("isRequired") is False:
                name = item.get("name") or item.get("skill_name")
                if name:
                    pref_skills.append(str(name).strip())

    alt_pref = j_dict.get("preferred_skills") or j_dict.get("preferredSkills")
    if isinstance(alt_pref, list):
        for item in alt_pref:
            if isinstance(item, str):
                pref_skills.append(item.strip())
            elif isinstance(item, dict):
                name = item.get("name") or item.get("skill_name")
                if name:
                    pref_skills.append(str(name).strip())

    certs = c_dict.get("certificates") or c_dict.get("certifications") or []
    cv_context = {
        "candidate_name": candidate_name,
        "summary": str(c_dict.get("summary") or c_dict.get("headline") or ""),
        "skills": cand_skills,
        "experiences": c_dict.get("experiences") if isinstance(c_dict.get("experiences"), list) else [],
        "projects": c_dict.get("projects") if isinstance(c_dict.get("projects"), list) else [],
        "educations": c_dict.get("educations") if isinstance(c_dict.get("educations"), list) else [],
        "certifications": certs if isinstance(certs, list) else [],
    }

    jd_context = {
        "job_title": job_title,
        "company_name": str(
            j_dict.get("company_name")
            or j_dict.get("companyName")
            or j_dict.get("company")
            or ""
        ),
        "description": str(j_dict.get("description") or ""),
        "required_skills": required_skills,
        "preferred_skills": pref_skills,
        "job_level": str(
            j_dict.get("job_level")
            or j_dict.get("jobLevel")
            or j_dict.get("level")
            or ""
        ),
        "job_type": str(j_dict.get("job_type") or j_dict.get("jobType") or ""),
        "min_experience_years": (
            j_dict.get("min_experience_years")
            or j_dict.get("minimumExperienceYears")
            or 0
        ),
    }

    return {
        "cv_context": cv_context,
        "jd_context": jd_context,
    }
