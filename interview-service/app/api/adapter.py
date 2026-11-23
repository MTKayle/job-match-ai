"""Snapshot data adapter for bridging Java Core and AI engine schemas."""

from __future__ import annotations

from typing import Any


def extract_candidate_name(snapshot_data: dict[str, Any] | None) -> str:
    """Extract candidate name from snapshot data, checking both nested and flat structures."""
    if not snapshot_data or not isinstance(snapshot_data, dict):
        return ""
    # 1. Check cv (modern standardized schema)
    cv = snapshot_data.get("cv")
    if isinstance(cv, dict):
        name = cv.get("candidate_name") or cv.get("full_name") or cv.get("name")
        if name:
            return str(name).strip()
    # 2. Check candidate (legacy backward compatibility)
    cand = snapshot_data.get("candidate")
    if isinstance(cand, dict):
        name = (
            cand.get("candidate_name") or cand.get("candidateName") or cand.get("name")
        )
        if name:
            return str(name).strip()
    # 3. Flat root structure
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
    """Adapt Java Core snapshotData into CV, Candidate Profile, and JD context dictionaries for prompt builders and engine."""
    empty_cv_context = {
        "candidate_name": "",
        "summary": "",
        "skills": [],
        "experiences": [],
        "projects": [],
        "educations": [],
        "certifications": [],
        "filename": "",
    }
    empty_jd_context = {
        "job_title": "",
        "company_name": "",
        "description": "",
        "required_skills": [],
        "preferred_skills": [],
        "job_level": "",
        "job_type": "",
        "min_experience_years": 0,
    }

    if not snapshot_data or not isinstance(snapshot_data, dict):
        return {
            "cv_context": empty_cv_context,
            "candidate_context": empty_cv_context,
            "jd_context": empty_jd_context,
            "has_cv": False,
        }

    cand = snapshot_data.get("candidate")
    cv_dict = snapshot_data.get("cv") if isinstance(snapshot_data.get("cv"), dict) else None

    # Determine fallback dictionary for candidate profile if candidate block is omitted
    if isinstance(cand, dict):
        c_dict = cand
    elif cv_dict is not None:
        c_dict = cv_dict
    else:
        c_dict = snapshot_data

    job = snapshot_data.get("job")
    j_dict = job if isinstance(job, dict) else snapshot_data

    candidate_name = extract_candidate_name(snapshot_data)
    job_title = extract_job_title(snapshot_data)
    required_skills = extract_required_skills(snapshot_data)

    # Determine CV presence: explicitly check hasCv/has_cv/withoutCv
    has_cv_flag = snapshot_data.get("hasCv")
    if has_cv_flag is None:
        has_cv_flag = snapshot_data.get("has_cv")

    if has_cv_flag is False or snapshot_data.get("withoutCv") is True:
        has_cv = False
    elif has_cv_flag is True:
        has_cv = True
    else:
        # Fallback heuristic for legacy mocks: True only if cv dict exists or candidate skills are provided
        has_cv = bool(
            cv_dict
            or (isinstance(cand, dict) and (cand.get("skills") or cand.get("experiences")))
        )

    # Extract candidate platform profile skills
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

    certs = c_dict.get("certificates") or c_dict.get("certifications") or []
    cert_list = certs if isinstance(certs, list) else []

    candidate_context = {
        "candidate_name": candidate_name,
        "summary": str(c_dict.get("summary") or c_dict.get("headline") or ""),
        "skills": cand_skills,
        "experiences": c_dict.get("experiences") if isinstance(c_dict.get("experiences"), list) else [],
        "projects": c_dict.get("projects") if isinstance(c_dict.get("projects"), list) else [],
        "educations": c_dict.get("educations") if isinstance(c_dict.get("educations"), list) else [],
        "certifications": cert_list,
    }

    # Extract CV context (isolated from Candidate Profile)
    if not has_cv:
        cv_context = {
            "candidate_name": candidate_name,
            "summary": "",
            "skills": [],
            "experiences": [],
            "projects": [],
            "educations": [],
            "certifications": [],
            "filename": "",
        }
    else:
        cv_dict = snapshot_data.get("cv")
        if isinstance(cv_dict, dict):
            # Parse CV specific skills
            raw_cv_skills = cv_dict.get("skills") or []
            cv_skills: list[str] = []
            if isinstance(raw_cv_skills, list):
                for s in raw_cv_skills:
                    if isinstance(s, dict):
                        name = s.get("name") or s.get("skill_name")
                        if name:
                            cv_skills.append(str(name))
                    elif isinstance(s, str):
                        cv_skills.append(str(s))
                if not cv_skills and cand_skills:
                    cv_skills = list(cand_skills)
            elif isinstance(raw_cv_skills, str):
                cv_skills = [raw_cv_skills]
            else:
                cv_skills = list(cand_skills)

            cv_summary = str(cv_dict.get("summary") or candidate_context["summary"])
            raw_exps = cv_dict.get("experiences")
            source_exps = raw_exps if isinstance(raw_exps, list) else candidate_context["experiences"]
            cv_experiences: list[dict[str, Any]] = []
            for e in source_exps:
                if isinstance(e, dict):
                    cv_experiences.append({
                        "company": str(e.get("company") or "").strip(),
                        "title": str(e.get("title") or "").strip(),
                        "description": str(e.get("description") or "").strip(),
                        "start_date": str(e.get("start_date") or "").strip() if e.get("start_date") is not None else None,
                        "end_date": str(e.get("end_date") or "").strip() if e.get("end_date") is not None else None,
                        "skills_used": [str(s).strip() for s in (e.get("skills_used") or e.get("technologies") or []) if s],
                    })

            raw_projs = cv_dict.get("projects")
            source_projs = raw_projs if isinstance(raw_projs, list) else candidate_context["projects"]
            cv_projects: list[dict[str, Any]] = []
            for p in source_projs:
                if isinstance(p, dict):
                    cv_projects.append({
                        "name": str(p.get("name") or "").strip(),
                        "role": str(p.get("role") or "").strip() if p.get("role") is not None else None,
                        "description": str(p.get("description") or "").strip(),
                        "technologies": [str(t).strip() for t in (p.get("technologies") or []) if t],
                        "url": str(p.get("url") or "").strip() if p.get("url") is not None else None,
                    })

            cv_edus = cv_dict.get("educations")
            cv_educations = cv_edus if isinstance(cv_edus, list) else candidate_context["educations"]
            cv_fname = str(cv_dict.get("originalFilename") or cv_dict.get("filename") or "")

            cv_context = {
                "candidate_name": candidate_name,
                "summary": cv_summary,
                "skills": cv_skills,
                "experiences": cv_experiences,
                "projects": cv_projects,
                "educations": cv_educations,
                "certifications": cert_list,
                "filename": cv_fname,
            }
        else:
            # Fallback to candidate profile data when no explicit CV object is in snapshot
            cv_context = dict(candidate_context)
            cv_context["filename"] = ""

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

    exp_min = (
        j_dict.get("experience_min")
        if j_dict.get("experience_min") is not None
        else (
            j_dict.get("experienceMin")
            if j_dict.get("experienceMin") is not None
            else (
                j_dict.get("min_experience_years")
                if j_dict.get("min_experience_years") is not None
                else j_dict.get("minimumExperienceYears")
            )
        )
    )
    exp_max = (
        j_dict.get("experience_max")
        if j_dict.get("experience_max") is not None
        else j_dict.get("experienceMax")
    )

    raw_level = str(
        j_dict.get("job_level")
        or j_dict.get("jobLevel")
        or j_dict.get("level")
        or ""
    )

    from app.ai.scenario_resolver import ScenarioResolver
    resolved_level = ScenarioResolver.resolve_level(
        level=raw_level,
        exp_min=exp_min,
        exp_max=exp_max,
        title=job_title,
    )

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
        "job_level": resolved_level,
        "job_type": str(j_dict.get("job_type") or j_dict.get("jobType") or ""),
        "min_experience_years": exp_min if exp_min is not None else 0,
        "max_experience_years": exp_max if exp_max is not None else (exp_min if exp_min is not None else 0),
        "experience_min": exp_min if exp_min is not None else 0,
        "experience_max": exp_max if exp_max is not None else (exp_min if exp_min is not None else 0),
    }

    return {
        "cv_context": cv_context,
        "candidate_context": candidate_context,
        "jd_context": jd_context,
        "has_cv": has_cv,
    }
