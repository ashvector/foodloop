from datetime import datetime, timedelta, timezone
from app.models.donation import Donation, DonationStatus
from app.models.user import Organisation, VerificationStatus
from app.services.ai.gemini_client import get_gemini_model
from app.services.matching import compute_smart_matches


def build_operational_summary() -> dict:
    """
    RescueAgent scans active donations and pending verifications to flag operational
    risks and propose next actions. Every consequential action requires human approval.
    """
    now = datetime.now(timezone.utc)
    urgent_cutoff = now + timedelta(hours=2)

    active = Donation.query.filter(
        Donation.status.in_(
            [
                DonationStatus.AVAILABLE,
                DonationStatus.ACCEPTED,
                DonationStatus.COLLECTION_ASSIGNED,
                DonationStatus.PICKED_UP,
            ]
        )
    ).all()

    approaching_deadlines = []
    unassigned_accepted = []
    proposed_actions = []

    for d in active:
        deadline = d.pickup_deadline
        if deadline.tzinfo is None:
            deadline = deadline.replace(tzinfo=timezone.utc)
        mins_left = int((deadline - now).total_seconds() / 60)

        if d.status in {DonationStatus.AVAILABLE, DonationStatus.ACCEPTED} and deadline <= urgent_cutoff:
            suggested_ngos = []
            if d.status == DonationStatus.AVAILABLE:
                match_res = compute_smart_matches(d, persist=False)
                suggested_ngos = [
                    m["ngo_name"] for m in match_res["matches"] if m["eligibility_passed"]
                ][:2]
            approaching_deadlines.append(
                {
                    "donation_id": d.id,
                    "title": d.title,
                    "locality": d.locality,
                    "status": d.status.value,
                    "minutes_until_deadline": max(0, mins_left),
                    "suggested_ngos": suggested_ngos,
                }
            )
            proposed_actions.append(
                {
                    "action_type": "escalate_deadline",
                    "donation_id": d.id,
                    "label": f"Review urgent deadline for '{d.title}' ({max(0, mins_left)} min left)",
                    "recommendation": (
                        f"Notify top eligible NGOs: {', '.join(suggested_ngos)}."
                        if suggested_ngos
                        else "Confirm pickup timing or mark expired if past safe window."
                    ),
                    "requires_human_approval": True,
                }
            )

        if d.status == DonationStatus.ACCEPTED and d.assignment is None:
            unassigned_accepted.append(
                {
                    "donation_id": d.id,
                    "title": d.title,
                    "locality": d.locality,
                    "accepted_ngo_name": d.accepted_by_ngo.organisation.name
                    if d.accepted_by_ngo and d.accepted_by_ngo.organisation
                    else None,
                }
            )
            proposed_actions.append(
                {
                    "action_type": "notify_volunteers",
                    "donation_id": d.id,
                    "label": f"Assign volunteer for '{d.title}' ({d.locality})",
                    "recommendation": "Alert nearby available volunteers with insulated bags.",
                    "requires_human_approval": True,
                }
            )

    pending_orgs = Organisation.query.filter_by(
        verification_status=VerificationStatus.PENDING
    ).count()

    mode = "offline_fallback"
    summary_text = (
        f"Monitoring {len(active)} active donation(s): "
        f"{len(approaching_deadlines)} approaching pickup deadline (<=2h), "
        f"{len(unassigned_accepted)} accepted donation(s) awaiting volunteer assignment, "
        f"and {pending_orgs} organisation(s) pending verification."
    )

    model = get_gemini_model()
    if model is not None:
        try:
            prompt = (
                "Write a concise 2-sentence operational coordination briefing for FoodLoop "
                "dispatchers based strictly on these facts (do not invent numbers or claim "
                f"any action was executed automatically): {summary_text}"
            )
            resp = model.generate_content(prompt)
            if resp.text:
                summary_text = resp.text.strip()
                mode = "gemini"
        except Exception:
            pass

    return {
        "mode": mode,
        "summary": summary_text,
        "approaching_deadlines": approaching_deadlines,
        "unassigned_accepted": unassigned_accepted,
        "pending_verifications": pending_orgs,
        "proposed_actions": proposed_actions,
        "human_approval_notice": (
            "RescueAgent only surfaces recommendations. A human coordinator must approve "
            "before accepting donations, assigning volunteers, or sending escalations."
        ),
    }
