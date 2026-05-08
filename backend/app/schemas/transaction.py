from pydantic import BaseModel
from datetime import datetime
from typing import Literal

class TransactionCreate(BaseModel):
    date: datetime
    description: str
    amount: float
    category: str
    type: Literal["income", "expense"]

class TransactionResponse(BaseModel):
    id: int
    user_id: int
    date: datetime
    description: str
    amount: float
    category: str
    type: str
    created_at: datetime

    class Config:
        from_attributes = True
