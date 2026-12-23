"""Seed clearly labelled DEMO data for FoodLoop development around Bhubaneswar, Odisha."""

from datetime import datetime, timedelta, timezone
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import (
    Donation,
    DonationStatus,
    DonorProfile,
    FoodCategory,
    NGOProfile,
    Notification,
    Organisation,
    StorageCondition,
    User,
    UserRole,
    VerificationStatus,
    VolunteerProfile,
)

DEMO_PASSWORD = "DemoPassword123!"


def seed_all():
    app = create_app()
    with app.app_context():
        db.create_all()

        categories_data = [
            ("cooked-meals", "Cooked Meals", "Freshly prepared rice, dal, curries, or tiffin packets.", 4, True),
            ("bakery", "Bakery & Bread", "Unsold breads, buns, cakes, and packaged baked items.", 24, False),
            ("packaged-dry", "Packaged Dry Goods", "Sealed dry rations, biscuits, grains, and staples.", 72, False),
            ("produce", "Fresh Produce", "Fruits and vegetables suitable for kitchen use.", 24, False),
            ("beverages-dairy", "Dairy & Beverages", "Chilled dairy items and sealed beverages.", 6, True),
        ]
        categories: dict[str, FoodCategory] = {}
        for slug, name, desc, shelf_hours, temp_ctrl in categories_data:
            cat = FoodCategory.query.filter_by(slug=slug).first()
            if not cat:
                cat = FoodCategory(
                    slug=slug,
                    name=name,
                    description=desc,
                    default_shelf_life_hours=shelf_hours,
                    requires_temperature_control=temp_ctrl,
                )
                db.session.add(cat)
            categories[slug] = cat
        db.session.flush()

        # Demo Admin
        if not User.query.filter_by(email="admin@foodloop.demo").first():
            db.session.add(
                User(
                    email="admin@foodloop.demo",
                    password_hash=generate_password_hash(DEMO_PASSWORD),
                    full_name="Demo Platform Admin",
                    role=UserRole.ADMIN,
                    is_demo=True,
                )
            )

        # Demo Donor
        donor_user = User.query.filter_by(email="donor@foodloop.demo").first()
        if not donor_user:
            donor_org = Organisation(
                name="[DEMO] Kalinga Spice Kitchen",
                org_type="restaurant",
                fssai_license_number="DEMO-FSSAI-2202600001",
                address_line="Plot 14, Janpath Road, Saheed Nagar (Demo Address)",
                locality="Saheed Nagar",
                city="Bhubaneswar",
                state="Odisha",
                pincode="751007",
                latitude=20.2896,
                longitude=85.8453,
                verification_status=VerificationStatus.VERIFIED,
                is_demo=True,
            )
            db.session.add(donor_org)
            db.session.flush()

            donor_user = User(
                email="donor@foodloop.demo",
                password_hash=generate_password_hash(DEMO_PASSWORD),
                full_name="Demo Kitchen Manager",
                phone="+91-00000-00001",
                role=UserRole.DONOR,
                is_demo=True,
            )
            db.session.add(donor_user)
            db.session.flush()

            donor_profile = DonorProfile(
                user_id=donor_user.id,
                organisation_id=donor_org.id,
                business_category="restaurant",
                default_pickup_instructions="Side service entrance near loading bay.",
                fssai_declaration_accepted=True,
                total_donations_count=2,
                total_meals_donated=65,
            )
            db.session.add(donor_profile)
            db.session.flush()

            now = datetime.now(timezone.utc)
            db.session.add_all(
                [
                    Donation(
                        donor_profile_id=donor_profile.id,
                        category_id=categories["cooked-meals"].id,
                        title="[DEMO] 25 Vegetarian Rice & Dal Meal Boxes",
                        description="Freshly packed vegetarian lunch surplus from corporate buffet. Demo record.",
                        quantity_meals=25,
                        estimated_weight_kg=9.5,
                        is_vegetarian=True,
                        allergens=["gluten", "dairy"],
                        storage_condition=StorageCondition.HOT_INSULATED,
                        packaging_notes="Sealed food-grade biodegradable containers.",
                        prepared_at=now - timedelta(hours=1),
                        pickup_deadline=now + timedelta(hours=3),
                        donor_safety_declaration=True,
                        pickup_address=donor_org.address_line,
                        locality="Saheed Nagar",
                        city="Bhubaneswar",
                        latitude=20.2896,
                        longitude=85.8453,
                        status=DonationStatus.AVAILABLE,
                        is_demo=True,
                    ),
                    Donation(
                        donor_profile_id=donor_profile.id,
                        category_id=categories["bakery"].id,
                        title="[DEMO] 40 Whole-Wheat Sandwich Loaves & Buns",
                        description="End-of-day bakery surplus kept in clean sealed crates. Demo record.",
                        quantity_meals=40,
                        estimated_weight_kg=12.0,
                        is_vegetarian=True,
                        allergens=["gluten"],
                        storage_condition=StorageCondition.AMBIENT,
                        packaging_notes="Individually wrapped.",
                        prepared_at=now - timedelta(hours=2),
                        pickup_deadline=now + timedelta(hours=8),
                        donor_safety_declaration=True,
                        pickup_address=donor_org.address_line,
                        locality="Saheed Nagar",
                        city="Bhubaneswar",
                        latitude=20.2896,
                        longitude=85.8453,
                        status=DonationStatus.AVAILABLE,
                        is_demo=True,
                    ),
                ]
            )

        # Demo NGO #1 (Verified, Kharavel Nagar — close to Saheed Nagar)
        if not User.query.filter_by(email="ngo@foodloop.demo").first():
            ngo_org = Organisation(
                name="[DEMO] Bhubaneswar Annadanam Trust",
                org_type="ngo",
                registration_number="DEMO-NGO-OD-2026-01",
                address_line="Lane 4, Unit 3, Kharavel Nagar (Demo Address)",
                locality="Kharavel Nagar",
                city="Bhubaneswar",
                state="Odisha",
                pincode="751001",
                latitude=20.2758,
                longitude=85.8414,
                verification_status=VerificationStatus.VERIFIED,
                is_demo=True,
            )
            db.session.add(ngo_org)
            db.session.flush()

            ngo_user = User(
                email="ngo@foodloop.demo",
                password_hash=generate_password_hash(DEMO_PASSWORD),
                full_name="Demo NGO Coordinator",
                phone="+91-00000-00002",
                role=UserRole.NGO,
                is_demo=True,
            )
            db.session.add(ngo_user)
            db.session.flush()

            db.session.add(
                NGOProfile(
                    user_id=ngo_user.id,
                    organisation_id=ngo_org.id,
                    collection_capacity_meals=120,
                    current_reserved_meals=0,
                    supported_categories=["cooked-meals", "bakery", "packaged-dry"],
                    storage_capabilities=["ambient", "hot_insulated"],
                    service_radius_km=12.0,
                    operating_hours="07:00-22:00",
                    accepting_donations=True,
                    total_meals_received=0,
                )
            )
            db.session.add(
                Notification(
                    user_id=ngo_user.id,
                    title="Welcome to FoodLoop (Demo)",
                    message="Your demo NGO workspace is verified so you can test accepting eligible donations.",
                    category="verification",
                )
            )

        # Demo NGO #2 (Verified, Patia — further away, for SmartMatch ranking comparison)
        if not User.query.filter_by(email="ngo2@foodloop.demo").first():
            ngo_org2 = Organisation(
                name="[DEMO] Kalinga Seva Foundation",
                org_type="ngo",
                registration_number="DEMO-NGO-OD-2026-02",
                address_line="KIIT Road, Patia (Demo Address)",
                locality="Patia",
                city="Bhubaneswar",
                state="Odisha",
                pincode="751024",
                latitude=20.3533,
                longitude=85.8266,
                verification_status=VerificationStatus.VERIFIED,
                is_demo=True,
            )
            db.session.add(ngo_org2)
            db.session.flush()

            ngo_user2 = User(
                email="ngo2@foodloop.demo",
                password_hash=generate_password_hash(DEMO_PASSWORD),
                full_name="Demo Patia NGO Lead",
                phone="+91-00000-00004",
                role=UserRole.NGO,
                is_demo=True,
            )
            db.session.add(ngo_user2)
            db.session.flush()

            db.session.add(
                NGOProfile(
                    user_id=ngo_user2.id,
                    organisation_id=ngo_org2.id,
                    collection_capacity_meals=60,
                    current_reserved_meals=0,
                    supported_categories=["cooked-meals", "bakery", "produce"],
                    storage_capabilities=["ambient", "hot_insulated", "chilled"],
                    service_radius_km=15.0,
                    operating_hours="08:00-21:00",
                    accepting_donations=True,
                    total_meals_received=0,
                )
            )

        # Demo Volunteer
        if not User.query.filter_by(email="volunteer@foodloop.demo").first():
            vol_user = User(
                email="volunteer@foodloop.demo",
                password_hash=generate_password_hash(DEMO_PASSWORD),
                full_name="Demo Rescue Volunteer",
                phone="+91-00000-00003",
                role=UserRole.VOLUNTEER,
                is_demo=True,
            )
            db.session.add(vol_user)
            db.session.flush()

            db.session.add(
                VolunteerProfile(
                    user_id=vol_user.id,
                    vehicle_type="two_wheeler",
                    locality="Patia",
                    city="Bhubaneswar",
                    latitude=20.3533,
                    longitude=85.8266,
                    is_available=True,
                    has_insulated_bag=True,
                )
            )

        # Demo Pending Organisation for Admin verification queue
        if not Organisation.query.filter_by(name="[DEMO] Jaydev Community Kitchen").first():
            db.session.add(
                Organisation(
                    name="[DEMO] Jaydev Community Kitchen",
                    org_type="ngo",
                    registration_number="DEMO-NGO-OD-PENDING",
                    address_line="Jaydev Vihar Square (Demo Address)",
                    locality="Jaydev Vihar",
                    city="Bhubaneswar",
                    state="Odisha",
                    pincode="751013",
                    verification_status=VerificationStatus.PENDING,
                    is_demo=True,
                )
            )

        db.session.commit()
        print("Seeded FoodLoop demo data successfully.")


if __name__ == "__main__":
    seed_all()
