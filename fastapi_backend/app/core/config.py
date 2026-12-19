from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    DATABASE_URL: str
    EXPERIENCES_ADMIN_KEY: SecretStr | None = None

    model_config = SettingsConfigDict(
        env_file=(".env.experiences.local", ".env"),
        extra="ignore"
    )

settings = Settings()