
from pathlib import Path
from time import perf_counter
from git import Repo

from app.ingestion.file_reader import FileReader
from app.processing.hybrid_chunker import HybridChunker
from app.embeddings.embedding_engine import EmbeddingEngine
from app.vectorstore.qdrant_store import QdrantStore

def main():

    start_time = perf_counter()

    # Step 1: Read repository
    repo_path = Path("repositories/pallets/flask")

    documents = FileReader().read_repository(
        repo_path
    )

    print(f"Documents: {len(documents)}")

    # Step 2: Load embedding model
    engine = EmbeddingEngine()

    # Step 3: Generate chunks
    chunker = HybridChunker(
        engine,
        max_tokens=240
    )

    chunks = chunker.chunk_documents(documents)

    print(f"Total chunks: {len(chunks)}")

    if not chunks:
        print("No chunks available.")
        return

    # Step 4: Generate all embeddings
    print("\nGenerating repository embeddings...")

    embedding_start = perf_counter()

    embedded_chunks = engine.embed_chunks(
        chunks
    )

    embedding_time = (
        perf_counter() - embedding_start
    )

    print(
        f"Embedding time: "
        f"{embedding_time:.2f} seconds"
    )

    # Step 5: Create repository-specific collection
    commit_sha = Repo(repo_path).head.commit.hexsha

    collection_name = (
        f"pallets_flask_{commit_sha[:12]}"
    )

    store = QdrantStore(
        collection_name=collection_name,
        vector_size=engine.dimension
    )

    try:

        # Step 6: Store embeddings
        print("\nStoring vectors in Qdrant...")

        stored = store.store_chunks(
            embedded_chunks
        )

        total = store.count_points()

        print(f"Uploaded vectors: {stored}")
        print(f"Stored vectors: {total}")

        assert total == len(chunks), (
            "Stored vector count mismatch."
        )

        # Step 7: Display indexing report
        print("\n" + "=" * 60)
        print("DAMON - INDEXING REPORT")
        print("=" * 60)

        print(f"Repository: pallets/flask")
        print(f"Collection: {collection_name}")
        print(f"Documents: {len(documents)}")
        print(f"Chunks: {len(chunks)}")
        print(f"Stored vectors: {total}")
        print(f"Dimensions: {engine.dimension}")
        print(f"Device: {engine.device}")

        elapsed = perf_counter() - start_time

        print(
            f"Total indexing time: "
            f"{elapsed:.2f} seconds"
        )

        print("\nIndexing completed successfully!")

    finally:

        store.close()

if __name__ == "__main__":
    main()