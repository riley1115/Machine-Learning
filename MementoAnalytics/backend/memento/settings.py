import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    tolerance: int = 100
    warning: int = 2500
    critical: int = 15000
    repeat_days: int = 7
    ml_min_history: int = 10
    z_threshold: float = 2.5

    def __post_init__(self):
        if not 0 <= self.tolerance <= self.warning <= self.critical or self.critical == 0:
            raise ValueError("Thresholds must satisfy 0 <= tolerance <= warning <= critical, with a positive critical threshold")
        if self.repeat_days < 1 or self.ml_min_history < 2 or self.z_threshold <= 0:
            raise ValueError("History settings must be positive and ML needs at least two prior periods")


def settings() -> Settings:
    defaults = Settings()
    return Settings(
        tolerance=int(os.getenv("MEMENTO_TOLERANCE_CENTAVOS", defaults.tolerance)),
        warning=int(os.getenv("MEMENTO_WARNING_CENTAVOS", defaults.warning)),
        critical=int(os.getenv("MEMENTO_CRITICAL_CENTAVOS", defaults.critical)),
        repeat_days=int(os.getenv("MEMENTO_REPEAT_DAYS", defaults.repeat_days)),
        ml_min_history=int(os.getenv("MEMENTO_ML_MIN_HISTORY", defaults.ml_min_history)),
        z_threshold=float(os.getenv("MEMENTO_Z_THRESHOLD", defaults.z_threshold)),
    )
