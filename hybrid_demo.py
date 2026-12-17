
from pathlib import Path
from collections import Counter

from app.ingestion.file_reader import FileReader
from app.processing.hybrid_chunker import HybridChunker
from app.embeddings.embedding_engine import EmbeddingEngine

def main():

    repo_path = Path("repositories/pallets/flask")

    reader = FileReader()
    documents = reader.read_repository(repo_path)

    engine = EmbeddingEngine()

    chunker = HybridChunker(
        engine,
        max_tokens=240
    )

    chunks = chunker.chunk_documents(documents)

    print("\n" + "=" * 60)
    print("DAMON - HYBRID CHUNKING ANALYSIS")
    print("=" * 60)

    print(f"Total documents: {len(documents)}")
    print(f"Total chunks: {len(chunks)}")

    if not chunks:
        print("No chunks generated.")
        return

    token_counts = [
        chunk["token_count"]
        for chunk in chunks
    ]

    print(f"Minimum tokens: {min(token_counts)}")
    print(f"Maximum tokens: {max(token_counts)}")

    average = sum(token_counts) / len(token_counts)

    print(f"Average tokens: {average:.2f}")

    print("\nChunk Type Distribution")
    print("-" * 40)

    counts = Counter(
        chunk["chunk_type"]
        for chunk in chunks
    )

    for chunk_type, count in counts.items():
        print(f"{chunk_type}: {count}")

    oversized = [
        chunk for chunk in chunks
        if chunk["token_count"] > chunker.max_tokens
    ]

    print(f"\nOversized chunks: {len(oversized)}")

    assert not oversized, "Token limit exceeded!"

    # Preview one Python function
    sample = next(
        (chunk for chunk in chunks
         if chunk["chunk_type"] == "function"),
        chunks[0]
    )

    print("\nSample Chunk")
    print("-" * 40)

    print(f"File: {sample['file_path']}")
    print(f"Symbol: {sample['symbol_name']}")
    print(f"Start line: {sample['start_line']}")
    print(f"End line: {sample['end_line']}")
    print(f"Token count: {sample['token_count']}")

    print("\nSource Code:")
    print(sample["content"])

    # Test actual repository embeddings
    embedded_chunks = engine.embed_chunks(chunks[:5])

    print("\nEmbedding Verification")
    print("-" * 40)

    print(f"Embedded chunks: {len(embedded_chunks)}")
    print(
        "Vector dimensions:",
        len(embedded_chunks[0]["embedding"])
    )

    assert all(
        len(chunk["embedding"]) == engine.dimension
        for chunk in embedded_chunks
    )

    print("\nHybrid chunking completed successfully!")

if __name__ == "__main__":
    main()