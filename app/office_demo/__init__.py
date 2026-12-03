from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from .api import router

def register_office_demo(app: FastAPI):
    """Register before any catch-all '/' static mount."""
    app.include_router(router)
    app.mount('/office-demo', StaticFiles(directory=Path(__file__).parent/'ui', html=True), name='office-demo')

    @app.middleware('http')
    async def office_headers(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith(('/office-demo', '/api/office/v1')):
            response.headers['X-Content-Type-Options'] = 'nosniff'
            response.headers['Referrer-Policy'] = 'no-referrer'
            response.headers['Cache-Control'] = 'no-store'
            response.headers['Content-Security-Policy'] = (
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                "font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; "
                "base-uri 'self'; frame-ancestors 'none'; form-action 'self'")
        return response
