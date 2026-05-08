from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, extract
from datetime import datetime, timedelta
from app.db.database import get_db
from app.db.models import User, Transaction, TransactionType
from app.api.deps import get_current_user

router = APIRouter()

@router.get("/summary")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    total_income = db.query(func.sum(Transaction.amount)).filter(
        Transaction.user_id == current_user.id,
        Transaction.type == TransactionType.INCOME
    ).scalar() or 0

    total_expenses = db.query(func.sum(Transaction.amount)).filter(
        Transaction.user_id == current_user.id,
        Transaction.type == TransactionType.EXPENSE
    ).scalar() or 0

    balance = total_income - total_expenses

    current_month = datetime.now().month
    current_year = datetime.now().year

    monthly_income = db.query(func.sum(Transaction.amount)).filter(
        Transaction.user_id == current_user.id,
        Transaction.type == TransactionType.INCOME,
        extract('month', Transaction.date) == current_month,
        extract('year', Transaction.date) == current_year
    ).scalar() or 0

    monthly_expenses = db.query(func.sum(Transaction.amount)).filter(
        Transaction.user_id == current_user.id,
        Transaction.type == TransactionType.EXPENSE,
        extract('month', Transaction.date) == current_month,
        extract('year', Transaction.date) == current_year
    ).scalar() or 0

    return {
        "total_income": total_income,
        "total_expenses": total_expenses,
        "balance": balance,
        "monthly_income": monthly_income,
        "monthly_expenses": monthly_expenses
    }

@router.get("/spending-by-category")
def get_spending_by_category(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    results = db.query(
        Transaction.category,
        func.sum(Transaction.amount).label('total')
    ).filter(
        Transaction.user_id == current_user.id,
        Transaction.type == TransactionType.EXPENSE
    ).group_by(Transaction.category).all()

    return [{"category": r.category, "amount": r.total} for r in results]

@router.get("/monthly-trend")
def get_monthly_trend(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    six_months_ago = datetime.now() - timedelta(days=180)

    results = db.query(
        extract('year', Transaction.date).label('year'),
        extract('month', Transaction.date).label('month'),
        Transaction.type,
        func.sum(Transaction.amount).label('total')
    ).filter(
        Transaction.user_id == current_user.id,
        Transaction.date >= six_months_ago
    ).group_by('year', 'month', Transaction.type).all()

    trend_data = {}
    for r in results:
        month_key = f"{int(r.year)}-{int(r.month):02d}"
        if month_key not in trend_data:
            trend_data[month_key] = {"month": month_key, "income": 0, "expenses": 0}

        if r.type == TransactionType.INCOME:
            trend_data[month_key]["income"] = r.total
        else:
            trend_data[month_key]["expenses"] = r.total

    return sorted(trend_data.values(), key=lambda x: x['month'])
