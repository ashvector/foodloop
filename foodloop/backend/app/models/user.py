import enum
from datetime import datetime, timezone
from app.extensions import db


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserRole(str, enum.Enum):
    DONOR = "donor"
    NGO = "ngo"
    VOLUNTEER = "volunteer"
    ADMIN = "admin"


class VerificationStatus(str, enum.Enum):
    PENDING = "pending"
    UNDER_REVIEW = "under_review"
    VERIFIED = "verified"
    REJECTED = "rejected"
    SUSPENDED = "suspended"


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(150), nullable=False)
    phone = db.Column(db.String(30), nullable=True)
    role = db.Column(db.Enum(UserRole), nullable=False, index=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    donor_profile = db.relationship(
        "DonorProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    ngo_profile = db.relationship(
        "NGOProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    volunteer_profile = db.relationship(
        "VolunteerProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    notifications = db.relationship(
        "Notification", back_populates="user", cascade="all, delete-orphan"
    )

    def to_dict(self, include_private: bool = False) -> dict:
        data = {
            "id": self.id,
            "full_name": self.full_name,
            "role": self.role.value,
            "is_active": self.is_active,
            "is_demo": self.is_demo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_private:
            data["email"] = self.email
            data["phone"] = self.phone
        return data


class Organisation(db.Model):
    __tablename__ = "organisations"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200), nullable=False, index=True)
    org_type = db.Column(db.String(50), nullable=False)  # restaurant, hotel, bakery, catering, ngo, community_partner
    registration_number = db.Column(db.String(100), nullable=True, index=True)
    fssai_license_number = db.Column(db.String(50), nullable=True)
    address_line = db.Column(db.String(255), nullable=False)
    locality = db.Column(db.String(120), nullable=False, index=True)
    city = db.Column(db.String(100), nullable=False, default="Bhubaneswar", index=True)
    state = db.Column(db.String(100), nullable=False, default="Odisha")
    pincode = db.Column(db.String(12), nullable=True)
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    verification_status = db.Column(
        db.Enum(VerificationStatus),
        nullable=False,
        default=VerificationStatus.PENDING,
        index=True,
    )
    verified_at = db.Column(db.DateTime(timezone=True), nullable=True)
    verified_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    verification_notes = db.Column(db.Text, nullable=True)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    def to_dict(self, include_private: bool = False) -> dict:
        data = {
            "id": self.id,
            "name": self.name,
            "org_type": self.org_type,
            "locality": self.locality,
            "city": self.city,
            "state": self.state,
            "verification_status": self.verification_status.value,
            "is_demo": self.is_demo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_private:
            data.update(
                {
                    "address_line": self.address_line,
                    "pincode": self.pincode,
                    "registration_number": self.registration_number,
                    "fssai_license_number": self.fssai_license_number,
                    "latitude": self.latitude,
                    "longitude": self.longitude,
                    "verified_at": self.verified_at.isoformat() if self.verified_at else None,
                    "verification_notes": self.verification_notes,
                }
            )
        return data
