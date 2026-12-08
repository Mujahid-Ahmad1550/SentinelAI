from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import require
from app.db.models import User
from app.services.windy_webcams import search_webcams

router = APIRouter(prefix="/webcams", tags=["webcams"])


@router.get("/public")
async def public_webcams(
    country: Annotated[str, Query(pattern=r"^[A-Za-z]{2}$")] = "IN",
    limit: Annotated[int, Query(ge=1, le=50)] = 24,
    _: User = Depends(require("View live cameras")),
):
    return await search_webcams(country.upper(), limit)
