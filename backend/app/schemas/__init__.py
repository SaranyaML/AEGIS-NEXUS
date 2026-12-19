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


class LastLocation(BaseModel):
    name: str = Field(max_length=120)
    full_name: str | None = Field(default=None, max_length=300)
    kind: str | None = Field(default=None, max_length=60)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class JarvisContext(BaseModel):
    last_location: LastLocation | None = None
    last_intent: str | None = Field(default=None, max_length=40)
    watchlist: list[LocationInput] = Field(default_factory=list, max_length=12)


class JarvisRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    context: JarvisContext = Field(default_factory=JarvisContext)
