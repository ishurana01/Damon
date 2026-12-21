
from pydantic import BaseModel, Field



class ChatRequest(BaseModel):

    question: str = Field(
        min_length=1,
        max_length=1000
    )

    repository_id: str | None = None

    session_id: str | None = Field(
        default=None,
        min_length=1,
        max_length=64
    )

    follow_up: bool = False



class SourceReference(BaseModel):

    file_path: str
    start_line: int
    end_line: int
    quote: str


class ChatResponse(BaseModel):

    answer: str
    sources: list[SourceReference]
    response_time: float
    session_id: str



class IndexRequest(BaseModel):

    repository_url: str = Field(
        min_length=1,
        max_length=300
    )


class RepositoryResponse(BaseModel):

    repository_id: str
    repository_name: str
    repository_url: str
    commit_sha: str
    total_files: int
    total_lines: int
    total_chunks: int
    collection_name: str

class FileInfo(BaseModel):

    file_path: str
    file_name: str
    language: str
    total_lines: int
    size_bytes: int

class FileContent(FileInfo):

    content: str