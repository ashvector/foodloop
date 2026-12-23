import enum
from app.extensions import db
from app.models.user import utcnow


class DonationStatus(str, enum.Enum):
    DRAFT = "draft"
    PENDING_REVIEW = "pending_review"
    AVAILABLE = "available"
    RESERVED = "reserved"
    ACCEPTED = "accepted"
    COLLECTION_ASSIGNED = "collection_assigned"
    PICKED_UP = "picked_up"
    DELIVERED = "delivered"
    COMPLETED = "completed"
    EXPIRED = "expired"
    CANCELLED = "cancelled"
    REJECTED = "rejected"


class StorageCondition(str, enum.Enum):
    AMBIENT = "ambient"
    CHILLED = "chilled"
    HOT_INSULATED = "hot_insulated"
    FROZEN = "frozen"


class FoodCategory(db.Model):
    __tablename__ = "food_categories"

    id = db.Column(db.Integer, primary_key=True)
    slug = db.Column(db.String(60), unique=True, nullable=False, index=True)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.String(255), nullable=True)
    default_shelf_life_hours = db.Column(db.Integer, nullable=False, default=4)
    requires_temperature_control = db.Column(db.Boolean, nullable=False, default=False)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "slug": self.slug,
            "name": self.name,
            "description": self.description,
            "default_shelf_life_hours": self.default_shelf_life_hours,
            "requires_temperature_control": self.requires_temperature_control,
        }


class Donation(db.Model):
    __tablename__ = "donations"
    __table_args__ = (
        db.CheckConstraint("quantity_meals > 0", name="ck_donations_positive_quantity"),
    )

    id = db.Column(db.Integer, primary_key=True)
    donor_profile_id = db.Column(db.Integer, db.ForeignKey("donor_profiles.id"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("food_categories.id"), nullable=False, index=True)
    accepted_by_ngo_id = db.Column(db.Integer, db.ForeignKey("ngo_profiles.id"), nullable=True, index=True)

    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, nullable=True)
    quantity_meals = db.Column(db.Integer, nullable=False)
    estimated_weight_kg = db.Column(db.Float, nullable=True)
    is_vegetarian = db.Column(db.Boolean, nullable=False, default=True)
    allergens = db.Column(db.JSON, nullable=False, default=list)
    storage_condition = db.Column(
        db.Enum(StorageCondition), nullable=False, default=StorageCondition.AMBIENT
    )
    packaging_notes = db.Column(db.String(255), nullable=True)

    # FSSAI food safety fields
    prepared_at = db.Column(db.DateTime(timezone=True), nullable=False)
    pickup_deadline = db.Column(db.DateTime(timezone=True), nullable=False, index=True)
    donor_safety_declaration = db.Column(db.Boolean, nullable=False, default=False)
    ai_assisted_entry = db.Column(db.Boolean, nullable=False, default=False)
    ai_fields_reviewed_by_human = db.Column(db.Boolean, nullable=False, default=True)

    # Location privacy: public shows locality; exact address only to authorized parties
    pickup_address = db.Column(db.String(255), nullable=False)
    locality = db.Column(db.String(120), nullable=False, index=True)
    city = db.Column(db.String(100), nullable=False, default="Bhubaneswar", index=True)
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)

    status = db.Column(
        db.Enum(DonationStatus),
        nullable=False,
        default=DonationStatus.DRAFT,
        index=True,
    )
    status_reason = db.Column(db.String(255), nullable=True)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    donor = db.relationship("DonorProfile")
    category = db.relationship("FoodCategory")
    accepted_by_ngo = db.relationship("NGOProfile")
    images = db.relationship(
        "DonationImage", back_populates="donation", cascade="all, delete-orphan"
    )
    recommendations = db.relationship(
        "MatchingRecommendation", back_populates="donation", cascade="all, delete-orphan"
    )
    assignment = db.relationship(
        "CollectionAssignment", back_populates="donation", uselist=False, cascade="all, delete-orphan"
    )
    delivery_confirmation = db.relationship(
        "DeliveryConfirmation", back_populates="donation", uselist=False, cascade="all, delete-orphan"
    )

    def to_dict(self, include_private_location: bool = False) -> dict:
        data = {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "category": self.category.to_dict() if self.category else None,
            "quantity_meals": self.quantity_meals,
            "estimated_weight_kg": self.estimated_weight_kg,
            "is_vegetarian": self.is_vegetarian,
            "allergens": self.allergens or [],
            "storage_condition": self.storage_condition.value,
            "packaging_notes": self.packaging_notes,
            "prepared_at": self.prepared_at.isoformat() if self.prepared_at else None,
            "pickup_deadline": self.pickup_deadline.isoformat() if self.pickup_deadline else None,
            "donor_safety_declaration": self.donor_safety_declaration,
            "ai_assisted_entry": self.ai_assisted_entry,
            "ai_fields_reviewed_by_human": self.ai_fields_reviewed_by_human,
            "locality": self.locality,
            "city": self.city,
            "status": self.status.value,
            "status_reason": self.status_reason,
            "donor_organisation": self.donor.organisation.name
            if self.donor and self.donor.organisation
            else None,
            "accepted_ngo_name": self.accepted_by_ngo.organisation.name
            if self.accepted_by_ngo and self.accepted_by_ngo.organisation
            else None,
            "images": [img.to_dict() for img in self.images],
            "is_demo": self.is_demo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_private_location:
            data["pickup_address"] = self.pickup_address
            data["latitude"] = self.latitude
            data["longitude"] = self.longitude
        return data


class DonationImage(db.Model):
    __tablename__ = "donation_images"

    id = db.Column(db.Integer, primary_key=True)
    donation_id = db.Column(db.Integer, db.ForeignKey("donations.id"), nullable=False, index=True)
    file_path = db.Column(db.String(255), nullable=False)
    original_filename = db.Column(db.String(255), nullable=True)
    mime_type = db.Column(db.String(80), nullable=True)
    ai_vision_notes = db.Column(db.JSON, nullable=True)
    uploaded_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    donation = db.relationship("Donation", back_populates="images")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "file_path": self.file_path,
            "original_filename": self.original_filename,
            "mime_type": self.mime_type,
            "ai_vision_notes": self.ai_vision_notes,
            "uploaded_at": self.uploaded_at.isoformat() if self.uploaded_at else None,
        }
