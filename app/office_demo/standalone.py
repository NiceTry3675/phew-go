from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from . import register_office_demo

app = FastAPI(title='스칼라 가상 업무 데이터', version='3.1.0')
register_office_demo(app)

@app.get('/')
def root():
    return RedirectResponse('/office-demo/')

@app.get('/healthz')
def health():
    return {'status':'ok'}
