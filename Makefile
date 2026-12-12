# Regenerate the OpenAPI schema and the shared TypeScript types after any API change.
contract:
	cd backend && uv run python -m scripts.export_openapi ../frontend/shared/openapi.json
	cd frontend/shared && npm install --no-audit --no-fund --silent && npm run -s gen
