from fastapi import FastAPI

from app.admin.router import router as admin_router
from app.api.router import router
from app.auth.router import router as auth_router
from app.core.config import settings
from app.core.cors import add_cors
from app.maps.router import router as maps_router
from app.shipments.router import router as shipments_router

app = FastAPI(title=settings.app_name)
add_cors(app, settings.cors_origins)
app.include_router(router)
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(maps_router)
app.include_router(shipments_router)
