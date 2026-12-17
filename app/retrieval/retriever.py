
from time import perf_counter


class SemanticRetriever:

    def __init__(self, embedding_engine, vector_store):

        self.engine = embedding_engine
        self.store = vector_store

    def retrieve(self, query, top_k=5):

        query = query.strip()

        if not query:
            raise ValueError("Query cannot be empty.")

        if top_k <= 0:
            raise ValueError("Top-K must be positive.")

        if self.engine.count_tokens(query) > self.engine.model.max_seq_length:
            raise ValueError("Query exceeds the model token limit.")

        start_time = perf_counter()

        # Convert the question into a vector
        query_vector = self.engine.embed_query(query)

        # Search the vector database
        results = self.store.search(
            query_vector=query_vector,
            top_k=top_k
        )

        elapsed = perf_counter() - start_time

        return {
            "query": query,
            "total_results": len(results),
            "retrieval_time": round(elapsed, 4),
            "results": results
        }
