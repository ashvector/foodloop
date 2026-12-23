from app.extensions import db
from app.models.user import utcnow


class MatchingRecommendation(db.Model):
    __tablename__ = "matching_recommendations"

    id = db.Column(db.Integer, primary_key=True)
    donation_id = db.Column(db.Integer, db.ForeignKey("donations.id"), nullable=False, index=True)
    ngo_profile_id = db.Column(db.Integer, db.ForeignKey("ngo_profiles.id"), nullable=False, index=True)
    distance_km = db.Column(db.Float, nullable=True)
    deterministic_score = db.Column(db.Float, nullable=False, default=0.0)
    ai_rank_score = db.Column(db.Float, nullable=True)
    final_score = db.Column(db.Float, nullable=False, default=0.0)
    eligibility_passed = db.Column(db.Boolean, nullable=False, default=True)
    explanation = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    donation = db.relationship("Donation", back_populates="recommendations")
    ngo = db.relationship("NGOProfile")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "donation_id": self.donation_id,
            "ngo_profile_id": self.ngo_profile_id,
            "ngo_name": self.ngo.organisation.name if self.ngo and self.ngo.organisation else None,
            "distance_km": self.distance_km,
            "deterministic_score": self.deterministic_score,
            "ai_rank_score": self.ai_rank_score,
            "final_score": self.final_score,
            "eligibility_passed": self.eligibility_passed,
            "explanation": self.explanation,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class CollectionAssignment(db.Model):
    __tablename__ = "collection_assignments"

    id = db.Column(db.Integer, primary_key=True)
    donation_id = db.Column(db.Integer, db.ForeignKey("donations.id"), unique=True, nullable=False)
    volunteer_profile_id = db.Column(
        db.Integer, db.ForeignKey("volunteer_profiles.id"), nullable=True, index=True
    )
    assigned_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    status = db.Column(db.String(40), nullable=False, default="open")  # open, assigned, picked_up, delivered, cancelled
    assigned_at = db.Column(db.DateTime(timezone=True), nullable=True)
    picked_up_at = db.Column(db.DateTime(timezone=True), nullable=True)
    delivered_at = db.Column(db.DateTime(timezone=True), nullable=True)
    notes = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    donation = db.relationship("Donation", back_populates="assignment")
    volunteer = db.relationship("VolunteerProfile")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "donation_id": self.donation_id,
            "volunteer_profile_id": self.volunteer_profile_id,
            "volunteer_name": self.volunteer.user.full_name
            if self.volunteer and self.volunteer.user
            else None,
            "status": self.status,
            "assigned_at": self.assigned_at.isoformat() if self.assigned_at else None,
            "picked_up_at": self.picked_up_at.isoformat() if self.picked_up_at else None,
            "delivered_at": self.delivered_at.isoformat() if self.delivered_at else None,
            "notes": self.notes,
        }


class DeliveryConfirmation(db.Model):
    __tablename__ = "delivery_confirmations"

    id = db.Column(db.Integer, primary_key=True)
    donation_id = db.Column(db.Integer, db.ForeignKey("donations.id"), unique=True, nullable=False)
    received_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    meals_received = db.Column(db.Integer, nullable=False)
    meals_distributed = db.Column(db.Integer, nullable=False, default=0)
    condition_notes = db.Column(db.Text, nullable=True)
    received_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    distributed_at = db.Column(db.DateTime(timezone=True), nullable=True)

    donation = db.relationship("Donation", back_populates="delivery_confirmation")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "donation_id": self.donation_id,
            "meals_received": self.meals_received,
            "meals_distributed": self.meals_distributed,
            "condition_notes": self.condition_notes,
            "received_at": self.received_at.isoformat() if self.received_at else None,
            "distributed_at": self.distributed_at.isoformat() if self.distributed_at else None,
        }
