from app.extensions import db
from app.models.user import utcnow


class DonorProfile(db.Model):
    __tablename__ = "donor_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    organisation_id = db.Column(db.Integer, db.ForeignKey("organisations.id"), nullable=False, index=True)
    business_category = db.Column(db.String(60), nullable=False, default="restaurant")  # restaurant, hotel, bakery, catering
    default_pickup_instructions = db.Column(db.Text, nullable=True)
    fssai_declaration_accepted = db.Column(db.Boolean, nullable=False, default=False)
    total_donations_count = db.Column(db.Integer, nullable=False, default=0)
    total_meals_donated = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user = db.relationship("User", back_populates="donor_profile")
    organisation = db.relationship("Organisation")

    def to_dict(self, include_private: bool = False) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "business_category": self.business_category,
            "default_pickup_instructions": self.default_pickup_instructions if include_private else None,
            "fssai_declaration_accepted": self.fssai_declaration_accepted,
            "total_donations_count": self.total_donations_count,
            "total_meals_donated": self.total_meals_donated,
            "organisation": self.organisation.to_dict(include_private=include_private)
            if self.organisation
            else None,
        }


class NGOProfile(db.Model):
    __tablename__ = "ngo_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    organisation_id = db.Column(db.Integer, db.ForeignKey("organisations.id"), nullable=False, index=True)
    collection_capacity_meals = db.Column(db.Integer, nullable=False, default=50)
    current_reserved_meals = db.Column(db.Integer, nullable=False, default=0)
    supported_categories = db.Column(db.JSON, nullable=False, default=list)
    storage_capabilities = db.Column(db.JSON, nullable=False, default=list)  # ambient, chilled, hot_insulated
    service_radius_km = db.Column(db.Float, nullable=False, default=10.0)
    operating_hours = db.Column(db.String(120), nullable=True, default="08:00-21:00")
    accepting_donations = db.Column(db.Boolean, nullable=False, default=True)
    total_meals_received = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user = db.relationship("User", back_populates="ngo_profile")
    organisation = db.relationship("Organisation")

    @property
    def available_capacity(self) -> int:
        return max(0, self.collection_capacity_meals - self.current_reserved_meals)

    def to_dict(self, include_private: bool = False) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "collection_capacity_meals": self.collection_capacity_meals,
            "current_reserved_meals": self.current_reserved_meals,
            "available_capacity": self.available_capacity,
            "supported_categories": self.supported_categories or [],
            "storage_capabilities": self.storage_capabilities or [],
            "service_radius_km": self.service_radius_km,
            "operating_hours": self.operating_hours,
            "accepting_donations": self.accepting_donations,
            "total_meals_received": self.total_meals_received,
            "organisation": self.organisation.to_dict(include_private=include_private)
            if self.organisation
            else None,
        }


class VolunteerProfile(db.Model):
    __tablename__ = "volunteer_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    vehicle_type = db.Column(db.String(40), nullable=False, default="two_wheeler")  # bicycle, two_wheeler, car, van
    locality = db.Column(db.String(120), nullable=False, default="Bhubaneswar")
    city = db.Column(db.String(100), nullable=False, default="Bhubaneswar")
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    is_available = db.Column(db.Boolean, nullable=False, default=True)
    has_insulated_bag = db.Column(db.Boolean, nullable=False, default=False)
    completed_collections = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user = db.relationship("User", back_populates="volunteer_profile")

    def to_dict(self, include_private: bool = False) -> dict:
        data = {
            "id": self.id,
            "user_id": self.user_id,
            "vehicle_type": self.vehicle_type,
            "locality": self.locality,
            "city": self.city,
            "is_available": self.is_available,
            "has_insulated_bag": self.has_insulated_bag,
            "completed_collections": self.completed_collections,
        }
        if include_private:
            data["latitude"] = self.latitude
            data["longitude"] = self.longitude
        return data
