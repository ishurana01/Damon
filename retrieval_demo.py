
from pathlib import Path
from git import Repo

from app.embeddings.embedding_engine import EmbeddingEngine
from app.vectorstore.qdrant_store import QdrantStore
from app.retrieval.retriever import SemanticRetriever

def main():

    print("=" * 60)
    print("       DAMON - SEMANTIC CODE SEARCH")
    print("=" * 60)

    # Identify the indexed repository version
    repo_path = Path("repositories/pallets/flask")

    commit_sha = Repo(repo_path).head.commit.hexsha

    collection_name = (
        f"pallets_flask_{commit_sha[:12]}"
    )

    # Initialize embedding model
    engine = EmbeddingEngine()

    # Connect to the existing vector database
    store = QdrantStore(
        collection_name=collection_name,
        vector_size=engine.dimension
    )

    try:

        total_vectors = store.count_points()

        print(f"\nRepository: pallets/flask")
        print(f"Indexed vectors: {total_vectors}")
        print(f"Device: {engine.device}")

        if total_vectors == 0:
            print("Repository is not indexed.")
            print("Run vector_demo.py first.")
            return

        # Initialize semantic retriever
        retriever = SemanticRetriever(
            embedding_engine=engine,
            vector_store=store
        )

        print("\nDamon is ready!")
        print("Ask questions about the Flask repository.")
        print("Type 'exit' to quit.")

        # Interactive search loop
        while True:

            query = input("\nYou: ").strip()

            if query.lower() in {"exit", "quit"}:
                print("\nDamon session closed.")
                break

            if not query:
                continue

            try:

                response = retriever.retrieve(
                    query=query,
                    top_k=5
                )

            except ValueError as error:
                print(f"Error: {error}")
                continue

            print("\n" + "=" * 60)
            print("SEMANTIC SEARCH RESULTS")
            print("=" * 60)

            print(
                f"Results: {response['total_results']}"
            )

            print(
                f"Retrieval time: "
                f"{response['retrieval_time']} seconds"
            )

            for rank, result in enumerate(
                response["results"], start=1
            ):

                print("\n" + "-" * 60)

                print(f"Rank: {rank}")
                print(
                    f"Similarity: "
                    f"{result['score']:.4f}"
                )

                print(f"File: {result['file_path']}")

                print(
                    f"Symbol: "
                    f"{result.get('symbol_name') or 'N/A'}"
                )

                print(
                    f"Lines: {result['start_line']}"
                    f"-{result['end_line']}"
                )

                print(
                    f"Chunk type: {result['chunk_type']}"
                )

                print("\nSource Code:")
                print(result["content"][:1000])

    finally:

        store.close()

if __name__ == "__main__":
    main()