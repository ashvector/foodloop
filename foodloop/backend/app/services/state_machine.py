from datetime import datetime, timezone
from app.models.donation import Donation, DonationStatus

# Strict directed graph of allowed donation lifecycle transitions.
# Prevents invalid state jumps and protects FSSAI traceability.
ALLOWED_TRANSITIONS: dict[DonationStatus, set[DonationStatus]] = {
    DonationStatus.DRAFT: {
        DonationStatus.PENDING_REVIEW,
        DonationStatus.AVAILABLE,
        DonationStatus.CANCELLED,
    },
    DonationStatus.PENDING_REVIEW: {
        DonationStatus.AVAILABLE,
        DonationStatus.REJECTED,
        DonationStatus.CANCELLED,
    },
    DonationStatus.AVAILABLE: {
        DonationStatus.RESERVED,
        DonationStatus.ACCEPTED,
        DonationStatus.EXPIRED,
        DonationStatus.CANCELLED,
        DonationStatus.REJECTED,
    },
    DonationStatus.RESERVED: {
        DonationStatus.ACCEPTED,
        DonationStatus.AVAILABLE,
        DonationStatus.EXPIRED,
        DonationStatus.CANCELLED,
    },
    DonationStatus.ACCEPTED: {
        DonationStatus.COLLECTION_ASSIGNED,
        DonationStatus.AVAILABLE,
        DonationStatus.EXPIRED,
        DonationStatus.CANCELLED,
    },
    DonationStatus.COLLECTION_ASSIGNED: {
        DonationStatus.PICKED_UP,
        DonationStatus.ACCEPTED,
        DonationStatus.EXPIRED,
        DonationStatus.CANCELLED,
    },
    DonationStatus.PICKED_UP: {
        DonationStatus.DELIVERED,
        DonationStatus.CANCELLED,
    },
    DonationStatus.DELIVERED: {
        DonationStatus.COMPLETED,
    },
    DonationStatus.COMPLETED: set(),
    DonationStatus.EXPIRED: set(),
    DonationStatus.CANCELLED: set(),
    DonationStatus.REJECTED: set(),
}

TERMINAL_STATUSES = {
    DonationStatus.COMPLETED,
    DonationStatus.EXPIRED,
    DonationStatus.CANCELLED,
    DonationStatus.REJECTED,
}


def can_transition(current: DonationStatus, target: DonationStatus) -> bool:
    return target in ALLOWED_TRANSITIONS.get(current, set())


def is_past_deadline(pickup_deadline: datetime | None) -> bool:
    if pickup_deadline is None:
        return True
    now = datetime.now(timezone.utc)
    if pickup_deadline.tzinfo is None:
        pickup_deadline = pickup_deadline.replace(tzinfo=timezone.utc)
    return pickup_deadline <= now


def is_eligible_for_matching(donation: Donation) -> tuple[bool, str | None]:
    """Deterministic FSSAI-aligned eligibility checks before matching or acceptance."""
    if donation.status not in {DonationStatus.AVAILABLE, DonationStatus.RESERVED}:
        return False, f"Donation status '{donation.status.value}' is not eligible for matching."
    if not donation.donor_safety_declaration:
        return False, "Donor food safety responsibility declaration has not been accepted."
    if donation.ai_assisted_entry and not donation.ai_fields_reviewed_by_human:
        return False, "AI-assisted fields must be reviewed and confirmed by a human first."
    if is_past_deadline(donation.pickup_deadline):
        return False, "Pickup deadline has passed; donation cannot be matched or redistributed."
    if donation.quantity_meals <= 0:
        return False, "Donation quantity must be greater than zero."
    return True, None


def validate_transition(donation: Donation, target: DonationStatus) -> tuple[bool, str | None]:
    if not can_transition(donation.status, target):
        return (
            False,
            f"Invalid transition from '{donation.status.value}' to '{target.value}'.",
        )
    if target in {DonationStatus.AVAILABLE, DonationStatus.RESERVED, DonationStatus.ACCEPTED}:
        if not donation.donor_safety_declaration:
            return False, "Cannot publish or accept without donor safety declaration."
        if is_past_deadline(donation.pickup_deadline):
            return False, "Pickup deadline has passed. Mark donation as expired instead."
    return True, None
