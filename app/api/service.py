
from threading import Lock
from time import perf_counter
from pathlib import Path

from git import Repo

from app.embeddings.embedding_engine import EmbeddingEngine
from app.vectorstore.qdrant_store import QdrantStore
from app.retrieval.retriever import SemanticRetriever
from app.rag.pipeline import DamonChat

class DamonService:

    def __init__(self):

        self.engine = None
        self.lock = Lock()

    def get_embedding_engine(self):

        if self.engine is None:
            self.engine = EmbeddingEngine()

        return self.engine

    def ask(self, question):

        question = question.strip()

        if not question:
            raise ValueError("Question cannot be empty.")

        start = perf_counter()

        # Serialize access to local Qdrant and GPU
        with self.lock:

            repo_path = Path(
                "repositories/pallets/flask"
            )

            if not repo_path.is_dir():
                raise RuntimeError(
                    "The Flask repository was not found."
                )

            # Identify indexed repository version
            commit_sha = Repo(
                repo_path
            ).head.commit.hexsha

            collection_name = (
                f"pallets_flask_{commit_sha[:12]}"
            )

            # Reuse the embedding model
            engine = self.get_embedding_engine()

            # Connect to the existing vector database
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

                # Initialize RAG pipeline
                chat = DamonChat(retriever)

                # Generate grounded answer
                result = chat.ask(question)

                result["response_time"] = round(
                    perf_counter() - start,
                    3
                )

                return result

            finally:

                store.close()