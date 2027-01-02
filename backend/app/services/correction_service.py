"""Reversing a verification together with what else it did in Reknir."""

from __future__ import annotations

from datetime import date

from sqlalchemy.orm import Session

from app.models.user import User
from app.models.verification import Verification
from app.services import fixed_asset_service, ledger_service, year_end_closing_service


def suggested_date(db: Session, verification: Verification) -> date:
    """The day a verification should be corrected on, unless someone chooses another.

    A correction belongs to the period in which the error is found, but to the old one as long as
    the work with it is not finished (BFNAR 2013:2, points 2.17-2.18). Within a fiscal year that is
    today: the VAT of an earlier month may be declared without anyone having locked it. In an earlier
    year that is still open it is the day of the verification, or the first open day after it, since
    both years would otherwise get the wrong result. Raises ValueError if it may not be reversed.
    """
    fixed = year_end_closing_service.check_reversal(db, verification, None)
    if fixed is not None:
        return fixed
    today = date.today()
    if verification.transaction_date >= today:
        return verification.transaction_date
    year = verification.fiscal_year
    if year.end_date >= today or year.is_closed:
        return today
    day = ledger_service.first_open_day(db, verification.company_id, verification.transaction_date)
    return day if day <= year.end_date else today


def reverse(
    db: Session,
    verification: Verification,
    user: User | None,
    *,
    transaction_date: date | None = None,
    description: str | None = None,
) -> Verification:
    """The verification that cancels this one, on ``suggested_date`` if no date is given.

    Raises ValueError if it may not be reversed. Does not commit.
    """
    when = transaction_date or suggested_date(db, verification)
    year_end_closing_service.check_reversal(db, verification, when)
    if when < verification.transaction_date:
        raise ValueError(
            f"Rättelsen kan inte dateras före verifikationen, som har datumet {verification.transaction_date}"
        )
    reversal = ledger_service.create_reversal(db, verification, user, description=description, transaction_date=when)
    year_end_closing_service.undo_cutoff(db, verification, user)
    # Cancelled within its own year, the disposal or vinstdisposition never happened.
    # A reversal in a later year is a correction there; the earlier year keeps its history.
    if reversal.fiscal_year_id == verification.fiscal_year_id:
        fixed_asset_service.undo_disposal(db, verification.id)
        year_end_closing_service.undo_appropriation(db, verification.id, user)
    db.flush()
    return reversal
