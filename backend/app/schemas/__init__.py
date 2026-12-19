"""Request models (validated by Pydantic)."""

from pydantic import BaseModel, Field, model_validator


class LocationInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def both_or_neither(self):
        if (self.lat is None) != (self.lon is None):
            raise ValueError("Provide both lat and lon, or neither.")
        return self


class BatchRiskRequest(BaseModel):
    locations: list[LocationInput] = Field(min_length=1, max_length=12)
