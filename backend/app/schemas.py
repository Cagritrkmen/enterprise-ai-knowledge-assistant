"""Pydantic models that define the shape of API responses."""

from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    environment: str


class VersionResponse(BaseModel):
    version: str
    python_version: str
