"""
Safe one-time production database initializer.
Creates tables and core food_categories WITHOUT seeding [DEMO] organisations or donations.
Optionally creates the initial admin account when ADMIN_EMAIL and ADMIN_PASSWORD are set.
"""

import os
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import FoodCategory, User, UserRole

CATEGORIES = [
    ("cooked-meals", "Cooked Meals", "Freshly prepared rice, dal, curries, or tiffin packets.", 4, True),
    ("bakery", "Bakery & Bread", "Unsold breads, buns, cakes, and packaged baked items.", 24, False),
    ("packaged-dry", "Packaged Dry Goods", "Sealed dry rations, biscuits, grains, and staples.", 72, False),
    ("produce", "Fresh Produce", "Fruits and vegetables suitable for kitchen use.", 24, False),
    ("beverages-dairy", "Dairy & Beverages", "Chilled dairy items and sealed beverages.", 6, True),
]


def init_production():
    env = os.getenv("FLASK_ENV", "production")
    app = create_app(env)
    with app.app_context():
        db.create_all()

        for slug, name, desc, shelf_hours, temp_ctrl in CATEGORIES:
            if not FoodCategory.query.filter_by(slug=slug).first():
                db.session.add(
                    FoodCategory(
                        slug=slug,
                        name=name,
                        description=desc,
                        default_shelf_life_hours=shelf_hours,
                        requires_temperature_control=temp_ctrl,
                    )
                )

        admin_email = (os.getenv("ADMIN_EMAIL") or "").strip().lower()
        admin_password = os.getenv("ADMIN_PASSWORD") or ""
        if admin_email and admin_password and not User.query.filter_by(email=admin_email).first():
            db.session.add(
                User(
                    email=admin_email,
                    password_hash=generate_password_hash(admin_password),
                    full_name=os.getenv("ADMIN_FULL_NAME", "FoodLoop Admin"),
                    role=UserRole.ADMIN,
                    is_demo=False,
                )
            )
            print(f"Created initial admin account: {admin_email}")

        db.session.commit()
        print("Production database schema and food categories ready (no demo data seeded).")


if __name__ == "__main__":
    init_production()
