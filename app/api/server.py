
import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.api.schemas import ChatRequest, ChatResponse
from app.api.service import DamonService

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Damon API",
    description="AI-powered Codebase Intelligence Copilot",
    version="1.0.0"
)

service = DamonService()

# Allow requests from our future React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"]
)

@app.get("/")
def root():

    return {
        "application": "Damon",
        "message": "Welcome to Damon API",
        "version": "1.0.0"
    }

@app.get("/health")
def health():

    return {
        "status": "online",
        "service": "Damon API"
    }

@app.post(
    "/chat",
    response_model=ChatResponse
)
def chat(request: ChatRequest):

    try:

        return service.ask(
            request.question
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        ) from error

    except RuntimeError as error:

        raise HTTPException(
            status_code=503,
            detail=str(error)
        ) from error

    except Exception as error:

        logger.exception(
            "Damon request failed."
        )

        raise HTTPException(
            status_code=500,
            detail="Internal server error."
        ) from error