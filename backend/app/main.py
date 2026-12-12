from fastapi import FastAPI

app = FastAPI(title="kaeribin API")


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
