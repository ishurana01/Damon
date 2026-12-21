
from threading import Lock
from time import perf_counter
from pathlib import Path

from git import Repo

from app.embeddings.embedding_engine import EmbeddingEngine
from app.vectorstore.qdrant_store import QdrantStore
from app.retrieval.retriever import SemanticRetriever
from app.rag.pipeline import DamonChat

import hashlib
import re
from urllib.parse import urlparse

from app.ingestion.repository_loader import RepositoryLoader
from app.ingestion.file_reader import FileReader
from app.processing.hybrid_chunker import HybridChunker
from app.api.registry import RepositoryRegistry
from uuid import uuid4
class DamonService:

    
    def __init__(self):

        self.engine = None
        self.lock = Lock()
        self.registry = RepositoryRegistry()
        self.sessions = {}


    def get_embedding_engine(self):

        if self.engine is None:
            self.engine = EmbeddingEngine()

        return self.engine
    
    def index_repository(self, repository_url):

        # Validate the supported GitHub URL format
        parsed = urlparse(repository_url.strip())

        if (
            parsed.scheme != "https"
            or parsed.netloc != "github.com"
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("Enter a valid GitHub HTTPS URL.")

        parts = parsed.path.strip("/").split("/")

        if len(parts) != 2:
            raise ValueError("Enter a repository URL.")

        owner, name = parts
        name = name.removesuffix(".git")

        for part in (owner, name):

            if (
                not re.fullmatch(
                    r"[A-Za-z0-9_.-]+", part
                )
                or part.endswith(".")
                or part in {".", ".."}
            ):
                raise ValueError("Invalid repository name.")

        owner, name = owner.lower(), name.lower()

        # Normalize the repository URL
        repository_url = (
            f"https://github.com/{owner}/{name}"
        )

        with self.lock:

            # Step 1: Clone or reuse repository
            loader = RepositoryLoader()

            repo_path = loader.clone_repository(
                repository_url
            )

            repo = Repo(repo_path)

            if repo.is_dirty(untracked_files=True):
                raise ValueError(
                    "The downloaded repository has local changes."
                )

            commit_sha = repo.head.commit.hexsha

            # Step 2: Generate repository version ID
            identity = (
                f"{owner}/{name}:{commit_sha}:"
                "minilm-hybrid-v1"
            )

            repository_id = hashlib.sha256(
                identity.encode("utf-8")
            ).hexdigest()[:32]

            collection_name = (
                f"damon_{repository_id}"
            )

            engine = self.get_embedding_engine()

            store = QdrantStore(
                collection_name=collection_name,
                vector_size=engine.dimension
            )

            try:

                # Step 3: Reuse a completed index
                existing = self.registry.get(
                    repository_id
                )

                if (
                    existing
                    and store.count_points()
                    == existing["total_chunks"]
                ):
                    return existing

                # Step 4: Extract source files
                documents = FileReader().read_repository(
                    repo_path
                )

                # Step 5: Generate token-aware chunks
                chunker = HybridChunker(
                    engine,
                    max_tokens=240
                )

                chunks = chunker.chunk_documents(
                    documents
                )

                if not chunks:
                    raise ValueError(
                        "No indexable source code found."
                    )

                # Step 6: Embed and store chunks
                batch_size = 100

                for start in range(
                    0, len(chunks), batch_size
                ):

                    batch = chunks[
                        start:start + batch_size
                    ]

                    embedded = engine.embed_chunks(
                        batch
                    )

                    store.store_chunks(embedded)

                total = store.count_points()

                if total != len(chunks):
                    raise RuntimeError(
                        "Stored vector count mismatch."
                    )

                # Step 7: Register completed indexing
                metadata = {
                    "repository_id": repository_id,
                    "repository_name": f"{owner}/{name}",
                    "repository_url": repository_url,
                    "commit_sha": commit_sha,
                    "total_files": len(documents),
                    "total_lines": sum(
                        doc["total_lines"]
                        for doc in documents
                    ),
                    "total_chunks": total,
                    "collection_name": collection_name
                }

                self.registry.add(metadata)

                return metadata

            finally:

                store.close()

    
    
    def ask(
        self,
        question,
        repository_id=None,
        session_id=None,
        follow_up=False
    ):

        question = question.strip()

        if not question:
            raise ValueError("Question cannot be empty.")

        if follow_up and not session_id:
            raise ValueError(
                "A session ID is required for follow-up questions."
            )

        active_session = session_id or uuid4().hex

        start = perf_counter()

        with self.lock:

            # Step 1: Select repository
            if repository_id is not None:

                repository = self.registry.get(
                    repository_id
                )

                if not repository:
                    raise ValueError(
                        "Unknown repository ID."
                    )

                collection_name = (
                    repository["collection_name"]
                )

            else:

                repo_path = Path(
                    "repositories/pallets/flask"
                )

                if not repo_path.is_dir():
                    raise RuntimeError(
                        "Default repository was not found."
                    )

                commit_sha = Repo(
                    repo_path
                ).head.commit.hexsha

                collection_name = (
                    f"pallets_flask_{commit_sha[:12]}"
                )

            # Keep sessions separate for each repository
            session_key = (
                collection_name,
                active_session
            )

            previous_question = self.sessions.get(
                session_key, ""
            )

            if follow_up and not previous_question:
                raise ValueError(
                    "No previous question found in this session."
                )

            # Step 2: Initialize AI components
            engine = self.get_embedding_engine()

            store = QdrantStore(
                collection_name=collection_name,
                vector_size=engine.dimension
            )

            try:

                if store.count_points() == 0:
                    raise RuntimeError(
                        "Repository is not indexed."
                    )

                retriever = SemanticRetriever(
                    embedding_engine=engine,
                    vector_store=store
                )

                # Step 3: Restore conversation context
                chat = DamonChat(retriever)

                chat.previous = previous_question

                # Step 4: Generate response
                result = chat.ask(
                    question,
                    follow_up=follow_up
                )

                # Step 5: Preserve conversation context
                if chat.previous:

                    self.sessions[session_key] = (
                        chat.previous
                    )

                    # Limit memory usage
                    if len(self.sessions) > 100:
                        oldest = next(iter(self.sessions))
                        self.sessions.pop(oldest)

                # Step 6: Return API response
                result["session_id"] = active_session

                result["response_time"] = round(
                    perf_counter() - start,
                    3
                )

                return result

            finally:

                store.close()

    
    def get_repository_documents(self, repository_id):

        with self.lock:

            repository = self.registry.get(
                repository_id
            )

            if not repository:
                raise FileNotFoundError(
                    "Repository not found."
                )

            root = Path("repositories").resolve()

            repo_path = (
                root / repository["repository_name"]
            ).resolve()

            # Prevent access outside repository storage
            if not repo_path.is_relative_to(root):
                raise ValueError(
                    "Invalid repository path."
                )

            if not repo_path.is_dir():
                raise FileNotFoundError(
                    "Repository directory not found."
                )

            repo = Repo(repo_path)

            # Verify the indexed version is still available
            if (
                repo.head.commit.hexsha
                != repository["commit_sha"]
                or repo.is_dirty(untracked_files=True)
            ):
                raise RuntimeError(
                    "Repository has changed since indexing."
                )

            return FileReader().read_repository(
                repo_path
            )

    def list_files(self, repository_id):

        documents = self.get_repository_documents(
            repository_id
        )

        files = []

        for document in documents:

            metadata = {
                key: value
                for key, value in document.items()
                if key != "content"
            }

            files.append(metadata)

        return sorted(
            files,
            key=lambda item: item["file_path"]
        )

    def read_file(self, repository_id, file_path):

        documents = self.get_repository_documents(
            repository_id
        )

        for document in documents:

            if document["file_path"] == file_path:
                return document

        raise FileNotFoundError(
            "Requested source file not found."
        )