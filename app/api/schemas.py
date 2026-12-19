
from pydantic import BaseModel, Field

class ChatRequest(BaseModel):

    question: str = Field(
        min_length=1,
        max_length=1000
    )

class SourceReference(BaseModel):

    file_path: str
    start_line: int
    end_line: int
    quote: str

class ChatResponse(BaseModel):

    answer: str
    sources: list[SourceReference]
    response_time: float