from pydantic import BaseModel
from datetime import datetime
from typing import Literal

class GoalCreate(BaseModel):
    name: str
    target_amount: float
    current_amount: float = 0.0
    deadline: datetime

class GoalUpdate(BaseModel):
    name: str | None = None
    target_amount: float | None = None
    current_amount: float | None = None
    deadline: datetime | None = None
    status: Literal["active", "completed", "cancelled"] | None = None

class GoalResponse(BaseModel):
    id: int
    user_id: int
    name: str
    target_amount: float
    current_amount: float
    deadline: datetime
    status: str
    created_at: datetime

    class Config:
        from_attributes = True
