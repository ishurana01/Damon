
from time import perf_counter
from git import Repo

from app.embeddings.embedding_engine import EmbeddingEngine
from app.vectorstore.qdrant_store import QdrantStore
from app.retrieval.retriever import SemanticRetriever
from app.rag.pipeline import DamonChat

def main():

    print("=" * 60)
    print("     DAMON - AI CODEBASE INTELLIGENCE COPILOT")
    print("=" * 60)

    # Identify indexed repository version
    repo_path = "repositories/pallets/flask"

    commit_sha = Repo(
        repo_path
    ).head.commit.hexsha

    collection_name = (
        f"pallets_flask_{commit_sha[:12]}"
    )

    # Initialize existing components
    engine = EmbeddingEngine()

    store = QdrantStore(
        collection_name=collection_name,
        vector_size=engine.dimension
    )

    try:

        total_vectors = store.count_points()

        print(f"\nRepository: pallets/flask")
        print(f"Indexed vectors: {total_vectors}")
        print("LLM: Qwen3 4B")
        print(f"Embedding device: {engine.device}")

        if not total_vectors:

            print("No existing indexed vectors found.")
            print("Check the Day 3 collection name.")
            return

        retriever = SemanticRetriever(
            embedding_engine=engine,
            vector_store=store
        )

        chat = DamonChat(retriever)

        print("\nDamon is ready!")
        print("Ask questions about Flask.")
        print("Use /follow QUESTION for follow-up questions.")
        print("Use /reset to clear conversation memory.")
        print("Type exit to quit.")

        while True:

            question = input("\nYou: ").strip()

            if question.lower() in {"exit", "quit"}:

                print("\nDamon session closed.")
                break

            if question == "/reset":

                chat.reset()
                print("Conversation memory cleared.")
                continue

            if not question:
                continue

            follow_up = question.startswith(
                "/follow "
            )

            if follow_up:

                question = question.removeprefix(
                    "/follow "
                ).strip()

            print("\nDamon is thinking...")

            start = perf_counter()

            try:

                result = chat.ask(
                    question,
                    follow_up=follow_up
                )

            except (ValueError, RuntimeError) as error:

                print(f"Error: {error}")
                continue

            elapsed = perf_counter() - start

            print("\nDamon:")
            print("=" * 60)

            print(result["answer"])

            if result["sources"]:

                print("\nVerified Sources")
                print("-" * 60)

                for index, source in enumerate(
                    result["sources"], start=1
                ):

                    print(
                        f"\n[{index}] "
                        f"{source['file_path']}:"
                        f"{source['start_line']}-"
                        f"{source['end_line']}"
                    )

                    print(source["quote"])

            print(
                f"\nTotal response time: "
                f"{elapsed:.2f} seconds"
            )

    finally:

        store.close()

if __name__ == "__main__":
    main()