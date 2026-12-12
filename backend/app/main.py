from fastapi import FastAPI

from app.admin.router import router as admin_router
from app.api.router import router
from app.auth.router import router as auth_router
from app.core.config import settings

app = FastAPI(title=settings.app_name)
app.include_router(router)
app.include_router(auth_router)
app.include_router(admin_router)
