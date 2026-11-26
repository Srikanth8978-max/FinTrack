"""Business logic and computational services for FinTrack calculations."""

from datetime import date
import calendar
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, Any, List

TWOPLACES = Decimal("0.01")


def calculate_simple_interest(
    principal: Decimal,
    rate: Decimal,
    rate_period: str,
    duration_months: int,
) -> Dict[str, Any]:
    """
    Calculate Simple Interest and Total Repayment using exact Decimal arithmetic.
    
    Formula:
      - Monthly rate: Interest = (Principal * Rate * duration_months) / 100
      - Annual rate:  Interest = (Principal * Rate * duration_months) / (100 * 12)
      - Total Repayment = Principal + Interest
      
    Currency amounts are rounded to two decimal places using ROUND_HALF_UP.
    """
    # Quantize principal to 2 decimal places
    p = principal.quantize(TWOPLACES, rounding=ROUND_HALF_UP)
    r = rate
    t_months = Decimal(duration_months)

    period_normalized = str(rate_period).lower().strip()

    if period_normalized == "monthly":
        interest_raw = (p * r * t_months) / Decimal("100")
    elif period_normalized == "annual":
        interest_raw = (p * r * t_months) / Decimal("1200")
    else:
        raise ValueError(f"Invalid rate_period: '{rate_period}'. Expected 'monthly' or 'annual'.")

    interest = interest_raw.quantize(TWOPLACES, rounding=ROUND_HALF_UP)
    total_repayment = p + interest

    # Decimal-safe string formatting
    return {
        "principal": f"{p:.2f}",
        "rate": str(r),
        "rate_period": period_normalized,
        "duration_months": duration_months,
        "interest": f"{interest:.2f}",
        "total_repayment": f"{total_repayment:.2f}",
    }


def calculate_compound_interest(
    principal: Decimal,
    rate: Decimal,
    compounding_frequency: str,
    duration_months: int,
) -> Dict[str, Any]:
    """
    Calculate Compound Interest and Total Repayment using exact Decimal arithmetic.

    Formula:
      A = P * (1 + r / (100 * n)) ** (n * t)
      where:
        P = principal amount
        r = annual interest rate percentage
        n = number of times interest compounds per year
            (monthly=12, quarterly=4, half-yearly=2, yearly=1)
        t = duration in years (duration_months / 12)
        Interest = A - P

    Currency amounts are rounded to two decimal places using ROUND_HALF_UP.
    """
    p = principal.quantize(TWOPLACES, rounding=ROUND_HALF_UP)
    r = rate
    t_months = Decimal(duration_months)

    freq_normalized = str(compounding_frequency).lower().strip()

    freq_map = {
        "monthly": Decimal("12"),
        "quarterly": Decimal("4"),
        "half-yearly": Decimal("2"),
        "semi-annually": Decimal("2"),
        "yearly": Decimal("1"),
        "annually": Decimal("1"),
    }

    if freq_normalized not in freq_map:
        raise ValueError(
            f"Invalid compounding_frequency: '{compounding_frequency}'. "
            "Expected 'monthly', 'quarterly', 'half-yearly', or 'yearly'."
        )

    n = freq_map[freq_normalized]

    if r == Decimal("0"):
        total_repayment = p
        interest = Decimal("0.00")
    else:
        base = Decimal("1") + (r / Decimal("100")) / n
        exponent = (n * t_months) / Decimal("12")
        a_raw = p * (base ** exponent)
        total_repayment = a_raw.quantize(TWOPLACES, rounding=ROUND_HALF_UP)
        interest = (total_repayment - p).quantize(TWOPLACES, rounding=ROUND_HALF_UP)

    if r == r.to_integral():
        rate_str = str(int(r))
    else:
        s = f"{r:f}".rstrip("0").rstrip(".")
        rate_str = s if s else "0"

    return {
        "principal": f"{p:.2f}",
        "rate": rate_str,
        "compounding_frequency": freq_normalized,
        "duration_months": duration_months,
        "interest": f"{interest:.2f}",
        "total_repayment": f"{total_repayment:.2f}",
    }


def is_last_day_of_month(d: date) -> bool:
    """Check if given date is the final calendar day of its month."""
    _, last_day = calendar.monthrange(d.year, d.month)
    return d.day == last_day


def add_calendar_months(base_date: date, months_to_add: int) -> date:
    """
    Add an exact number of calendar months to a date adhering to standard financial
    calendar conventions.
    
    Convention:
      - If base_date falls on the final day of its month (e.g. 31 Jan, 28/29 Feb),
        subsequent due dates align with the final calendar day of target months
        (e.g., 28 Feb, 31 Mar, 30 Apr).
      - If base_date does not fall on the final day, the day number is preserved,
        clamping to the target month's maximum days if needed (e.g., 30 Jan -> 28 Feb).
    """
    total_months = (base_date.year * 12 + base_date.month - 1) + months_to_add
    target_year = total_months // 12
    target_month = (total_months % 12) + 1
    _, max_target_day = calendar.monthrange(target_year, target_month)

    if is_last_day_of_month(base_date):
        target_day = max_target_day
    else:
        target_day = min(base_date.day, max_target_day)

    return date(target_year, target_month, target_day)


def validate_and_calculate_duration_months(start_date: date, end_date: date) -> int:
    """
    Validate that end_date is an exact whole number of calendar months after start_date.
    Raises ValueError with an informative explanation if the duration does not match.
    """
    if end_date <= start_date:
        raise ValueError("Loan end date must be after loan start date.")

    nominal_months = (end_date.year - start_date.year) * 12 + (end_date.month - start_date.month)
    if nominal_months <= 0:
        raise ValueError("Loan end date must be at least 1 calendar month after the start date.")

    expected_end_date = add_calendar_months(start_date, nominal_months)
    if end_date != expected_end_date:
        raise ValueError(
            f"Loan end date ({end_date.strftime('%d-%m-%Y')}) must be an exact whole number of "
            f"calendar months from start date ({start_date.strftime('%d-%m-%Y')}). "
            f"For a {nominal_months}-month term, expected end date is {expected_end_date.strftime('%d-%m-%Y')}."
        )

    return nominal_months


def calculate_emi_schedule(
    loan_purpose: str,
    start_date: date,
    end_date: date,
    principal: Decimal,
    interest_rate: Decimal,
    rate_period: str,
) -> Dict[str, Any]:
    """
    Calculate Reducing Balance EMI and the complete month-by-month payment schedule.
    
    Formula:
      - Monthly rate r:
          If rate_period == 'annual': r = interest_rate / (12 * 100)
          If rate_period == 'monthly': r = interest_rate / 100
      - If r == 0:
          EMI = Principal / duration_months
      - If r > 0:
          EMI = Principal * r * ((1 + r)^n) / (((1 + r)^n) - 1)
          
    Rounding Convention:
      - All currency values are rounded to 2 decimal places using ROUND_HALF_UP.
      - In each scheduled month k (1 <= k < n):
          Monthly Interest = round(Opening_Principal * r, 2)
          Principal Component = EMI - Monthly Interest
          Closing Principal = Opening_Principal - Principal Component
      - Final instalment adjustment:
          In the final month n, the principal component is set exactly to the remaining
          opening principal (Principal Component = Opening_Principal). The final EMI
          is adjusted to (Opening_Principal + Final Interest) so that the closing
          principal reaches exactly 0.00 without floating point or rounding drift.
    """
    duration_months = validate_and_calculate_duration_months(start_date, end_date)
    p = principal.quantize(TWOPLACES, rounding=ROUND_HALF_UP)
    r_val = interest_rate
    n = duration_months

    period_normalized = str(rate_period).lower().strip()
    if period_normalized == "annual":
        monthly_r = r_val / Decimal("1200")
    elif period_normalized == "monthly":
        monthly_r = r_val / Decimal("100")
    else:
        raise ValueError(f"Invalid rate_period: '{rate_period}'. Expected 'monthly' or 'annual'.")

    if monthly_r == Decimal("0"):
        base_emi = (p / Decimal(n)).quantize(TWOPLACES, rounding=ROUND_HALF_UP)
    else:
        factor = (Decimal("1") + monthly_r) ** n
        emi_raw = p * monthly_r * factor / (factor - Decimal("1"))
        base_emi = emi_raw.quantize(TWOPLACES, rounding=ROUND_HALF_UP)

    schedule = []
    current_opening = p
    total_interest_accum = Decimal("0.00")
    total_repayment_accum = Decimal("0.00")

    for k in range(1, n + 1):
        due_date = add_calendar_months(start_date, k)

        if monthly_r == Decimal("0"):
            interest_k = Decimal("0.00")
        else:
            interest_k = (current_opening * monthly_r).quantize(TWOPLACES, rounding=ROUND_HALF_UP)

        if k < n:
            principal_k = base_emi - interest_k
            if principal_k > current_opening:
                principal_k = current_opening
            emi_k = base_emi
            closing_k = (current_opening - principal_k).quantize(TWOPLACES, rounding=ROUND_HALF_UP)
        else:
            # Final instalment: adjust principal component to clear remaining principal exactly
            principal_k = current_opening
            emi_k = principal_k + interest_k
            closing_k = Decimal("0.00")

        total_interest_accum += interest_k
        total_repayment_accum += emi_k

        schedule.append({
            "instalment_number": k,
            "due_date": due_date.isoformat(),
            "opening_principal": f"{current_opening:.2f}",
            "emi_amount": f"{emi_k:.2f}",
            "interest_component": f"{interest_k:.2f}",
            "principal_component": f"{principal_k:.2f}",
            "closing_principal": f"{closing_k:.2f}",
            "is_paid": False,
            "paid_at": None,
        })

        current_opening = closing_k

    if r_val == r_val.to_integral():
        rate_str = str(int(r_val))
    else:
        s = f"{r_val:f}".rstrip("0").rstrip(".")
        rate_str = s if s else "0"

    return {
        "loan_purpose": loan_purpose.strip(),
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "principal": f"{p:.2f}",
        "interest_rate": rate_str,
        "rate_period": period_normalized,
        "duration_months": duration_months,
        "monthly_emi": f"{base_emi:.2f}",
        "total_interest": f"{total_interest_accum:.2f}",
        "total_repayment": f"{total_repayment_accum:.2f}",
        "payment_schedule": schedule,
    }
