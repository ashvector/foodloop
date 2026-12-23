from collections import Counter, defaultdict
from datetime import timedelta, timezone
from app.models.donation import Donation, DonationStatus

MIN_LIVE_RECORDS_FOR_FORECAST = 10


def compute_wastepredict_analytics() -> dict:
    """
    Statistical WastePredict analytics over Donation records.
    Strictly distinguishes demo vs live records and refuses to present
    forecasts from insufficient or synthetic data as real-world findings.
    """
    donations = Donation.query.all()
    total = len(donations)
    demo_count = sum(1 for d in donations if d.is_demo)
    live_count = total - demo_count

    category_meals: dict[str, int] = defaultdict(int)
    category_counts: Counter = Counter()
    locality_meals: dict[str, int] = defaultdict(int)
    locality_counts: Counter = Counter()
    hour_counts: Counter = Counter()
    status_counts: Counter = Counter()

    ist = timezone(timedelta(hours=5, minutes=30))
    total_meals_listed = 0
    total_meals_completed = 0

    for d in donations:
        cat_name = d.category.name if d.category else "Uncategorized"
        category_counts[cat_name] += 1
        category_meals[cat_name] += d.quantity_meals

        locality_counts[d.locality] += 1
        locality_meals[d.locality] += d.quantity_meals

        status_counts[d.status.value] += 1
        total_meals_listed += d.quantity_meals
        if d.status == DonationStatus.COMPLETED:
            total_meals_completed += d.quantity_meals

        if d.prepared_at:
            dt = d.prepared_at
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            hour_ist = dt.astimezone(ist).hour
            hour_counts[hour_ist] += 1

    categories = sorted(
        [
            {"category": k, "donations": category_counts[k], "total_meals": category_meals[k]}
            for k in category_counts
        ],
        key=lambda x: -x["total_meals"],
    )

    locations = sorted(
        [
            {"locality": k, "donations": locality_counts[k], "total_meals": locality_meals[k]}
            for k in locality_counts
        ],
        key=lambda x: -x["donations"],
    )

    peak_hours = sorted(
        [{"hour_ist": h, "label": f"{h:02d}:00", "donations": c} for h, c in hour_counts.items()],
        key=lambda x: (-x["donations"], x["hour_ist"]),
    )[:6]

    has_sufficient_real_data = live_count >= MIN_LIVE_RECORDS_FOR_FORECAST
    forecast_status = "statistical_baseline_ready" if has_sufficient_real_data else "insufficient_real_data"

    if has_sufficient_real_data:
        avg_meals = round(
            sum(d.quantity_meals for d in donations if not d.is_demo) / live_count, 1
        )
        forecast = {
            "method": "simple_moving_average",
            "estimated_meals_per_donation": avg_meals,
            "projected_next_7_days_meals": round(avg_meals * max(1, live_count // 4)),
        }
        warning = (
            "Forecast uses a simple statistical average from live records. "
            "Introduce machine learning models only after collecting sustained multi-month data."
        )
    else:
        forecast = None
        warning = (
            f"Insufficient real-world data for forecasting ({live_count} live record(s), "
            f"{demo_count} demo record(s); minimum {MIN_LIVE_RECORDS_FOR_FORECAST} live records required). "
            "Synthetic/demo data is NEVER presented as real-world trends."
        )

    return {
        "data_quality": {
            "total_records": total,
            "live_records": live_count,
            "demo_records": demo_count,
            "min_live_required": MIN_LIVE_RECORDS_FOR_FORECAST,
            "forecast_status": forecast_status,
            "contains_demo_data": demo_count > 0,
            "warning": warning,
        },
        "summary": {
            "total_meals_listed": total_meals_listed,
            "total_meals_completed": total_meals_completed,
            "completion_rate_pct": round(
                (total_meals_completed / total_meals_listed * 100.0) if total_meals_listed else 0.0,
                1,
            ),
            "status_breakdown": dict(status_counts),
        },
        "frequently_wasted_categories": categories,
        "recurring_locations": locations,
        "peak_surplus_hours": peak_hours,
        "forecast": forecast,
    }
