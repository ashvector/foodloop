import math
from datetime import datetime, timezone
from app.extensions import db
from app.models.donation import Donation
from app.models.matching import MatchingRecommendation
from app.models.profiles import NGOProfile
from app.models.user import Organisation, VerificationStatus
from app.services.state_machine import is_eligible_for_matching


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two coordinates in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def compute_smart_matches(donation: Donation, persist: bool = True) -> dict:
    """
    Deterministic eligibility & FSSAI safety checks first, followed by transparent
    weighted ranking (distance, capacity fit, category compatibility, storage capability,
    and deadline urgency).
    """
    eligible, reason = is_eligible_for_matching(donation)
    if not eligible:
        return {
            "eligible": False,
            "ineligible_reason": reason,
            "matches": [],
        }

    ngos = (
        NGOProfile.query.join(Organisation)
        .filter(
            Organisation.verification_status == VerificationStatus.VERIFIED,
            NGOProfile.accepting_donations.is_(True),
        )
        .all()
    )

    cat_slug = donation.category.slug if donation.category else None
    storage_val = donation.storage_condition.value
    now = datetime.now(timezone.utc)
    deadline = donation.pickup_deadline
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    hours_left = max(0.0, (deadline - now).total_seconds() / 3600.0)

    ranked_results = []
    for ngo in ngos:
        org = ngo.organisation
        reasons_pass: list[str] = []
        disqualifiers: list[str] = []

        # 1. Capacity check
        avail_cap = ngo.available_capacity
        if avail_cap < donation.quantity_meals:
            disqualifiers.append(
                f"Insufficient capacity ({avail_cap} meals available vs {donation.quantity_meals} needed)."
            )
        else:
            reasons_pass.append(f"Has {avail_cap} meals capacity available")

        # 2. Category compatibility
        supported_cats = set(ngo.supported_categories or [])
        if cat_slug and supported_cats and cat_slug not in supported_cats:
            disqualifiers.append(f"Does not currently accept '{cat_slug}' category.")
        elif cat_slug:
            reasons_pass.append(f"Supports '{cat_slug}'")

        # 3. Storage compatibility
        storage_caps = set(ngo.storage_capabilities or [])
        if storage_caps and storage_val not in storage_caps:
            disqualifiers.append(f"Lacks required '{storage_val}' storage capability.")
        else:
            reasons_pass.append(f"Compatible with '{storage_val}' handling")

        # 4. Geographic distance
        distance_km = None
        if (
            donation.latitude is not None
            and donation.longitude is not None
            and org.latitude is not None
            and org.longitude is not None
        ):
            distance_km = haversine_km(
                donation.latitude, donation.longitude, org.latitude, org.longitude
            )
            if distance_km > ngo.service_radius_km:
                disqualifiers.append(
                    f"Outside service radius ({distance_km} km vs {ngo.service_radius_km} km max)."
                )
            else:
                reasons_pass.append(f"{distance_km} km away (within {ngo.service_radius_km} km radius)")
        else:
            reasons_pass.append(f"Located in {org.locality}")

        is_match = len(disqualifiers) == 0

        # Deterministic score (0–100)
        score = 0.0
        if is_match:
            # Distance component (max 40 pts)
            if distance_km is not None:
                dist_score = max(0.0, 40.0 * (1.0 - distance_km / max(1.0, ngo.service_radius_km)))
            else:
                dist_score = 22.0 if org.locality.lower() == donation.locality.lower() else 12.0

            # Capacity fit component (max 25 pts): prefers right-sized capacity without waste
            ratio = donation.quantity_meals / max(1, avail_cap)
            cap_score = 25.0 * (0.6 + 0.4 * min(1.0, ratio))

            # Category + storage match (20 pts)
            compat_score = 20.0

            # Urgency readiness (max 15 pts): higher bonus for closer NGOs when deadline < 3h
            if hours_left <= 3.0 and distance_km is not None and distance_km <= 5.0:
                urgency_score = 15.0
            elif hours_left <= 3.0:
                urgency_score = 8.0
            else:
                urgency_score = 10.0

            score = round(min(100.0, dist_score + cap_score + compat_score + urgency_score), 1)
            explanation = "Verified partner • " + " • ".join(reasons_pass) + "."
        else:
            explanation = "Ineligible: " + " ".join(disqualifiers)

        ranked_results.append(
            {
                "ngo_profile": ngo,
                "distance_km": distance_km,
                "deterministic_score": score,
                "final_score": score,
                "eligibility_passed": is_match,
                "explanation": explanation,
            }
        )

    # Sort eligible first, then highest score, then shortest distance
    ranked_results.sort(
        key=lambda x: (
            0 if x["eligibility_passed"] else 1,
            -x["final_score"],
            x["distance_km"] if x["distance_km"] is not None else 9999.0,
        )
    )

    if persist:
        MatchingRecommendation.query.filter_by(donation_id=donation.id).delete()
        for item in ranked_results:
            rec = MatchingRecommendation(
                donation_id=donation.id,
                ngo_profile_id=item["ngo_profile"].id,
                distance_km=item["distance_km"],
                deterministic_score=item["deterministic_score"],
                ai_rank_score=None,
                final_score=item["final_score"],
                eligibility_passed=item["eligibility_passed"],
                explanation=item["explanation"],
            )
            db.session.add(rec)
        db.session.commit()

    return {
        "eligible": True,
        "ineligible_reason": None,
        "hours_until_deadline": round(hours_left, 1),
        "matches": [
            {
                "ngo_profile_id": r["ngo_profile"].id,
                "ngo_name": r["ngo_profile"].organisation.name,
                "locality": r["ngo_profile"].organisation.locality,
                "city": r["ngo_profile"].organisation.city,
                "available_capacity": r["ngo_profile"].available_capacity,
                "operating_hours": r["ngo_profile"].operating_hours,
                "distance_km": r["distance_km"],
                "deterministic_score": r["deterministic_score"],
                "final_score": r["final_score"],
                "eligibility_passed": r["eligibility_passed"],
                "explanation": r["explanation"],
                "is_demo": r["ngo_profile"].organisation.is_demo,
            }
            for r in ranked_results
        ],
    }
