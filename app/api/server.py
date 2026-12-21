
import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.api.schemas import ChatRequest, ChatResponse
from app.api.service import DamonService
from app.api.schemas import IndexRequest, RepositoryResponse
from app.api.schemas import FileInfo, FileContent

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
            question=request.question,
            repository_id=request.repository_id,
            session_id=request.session_id,
            follow_up=request.follow_up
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

@app.post(
    "/repositories/index",
    response_model=RepositoryResponse
)
def index_repository(request: IndexRequest):

    try:

        return service.index_repository(
            request.repository_url
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        ) from error

    except Exception as error:

        logger.exception(
            "Repository indexing failed."
        )

        raise HTTPException(
            status_code=500,
            detail="Repository indexing failed."
        ) from error

@app.get(
    "/repositories",
    response_model=list[RepositoryResponse]
)
def list_repositories():

    with service.lock:
        return service.registry.list_all()

@app.get(
    "/repositories/{repository_id}/stats",
    response_model=RepositoryResponse
)
def repository_stats(repository_id: str):

    with service.lock:

        repository = service.registry.get(
            repository_id
        )

        if not repository:

            raise HTTPException(
                status_code=404,
                detail="Repository not found."
            )

        return repository

@app.get(
    "/repositories/{repository_id}/files",
    response_model=list[FileInfo]
)
def repository_files(repository_id: str):

    try:

        return service.list_files(
            repository_id
        )

    except FileNotFoundError as error:

        raise HTTPException(
            status_code=404,
            detail=str(error)
        ) from error

    except RuntimeError as error:

        raise HTTPException(
            status_code=409,
            detail=str(error)
        ) from error

@app.get(
    "/repositories/{repository_id}/file",
    response_model=FileContent
)
def repository_file(
    repository_id: str,
    path: str
):

    try:

        return service.read_file(
            repository_id,
            path
        )

    except FileNotFoundError as error:

        raise HTTPException(
            status_code=404,
            detail=str(error)
        ) from error

    except RuntimeError as error:

        raise HTTPException(
            status_code=409,
            detail=str(error)
        ) from error