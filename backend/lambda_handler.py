"""AWS Lambda function URL entry point for the portfolio's FastAPI app."""

from mangum import Mangum

from .main import app

handler = Mangum(app, lifespan="on")
