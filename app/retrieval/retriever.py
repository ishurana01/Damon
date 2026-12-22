"""Semantic search followed by lightweight lexical reranking."""

import math
import re
from collections import Counter
from time import perf_counter


STOP_WORDS = frozenset("""
a an and are as at be been by can could did do does for from had has have
how i in is it its me of on or our should that the their them there these
they this those to was were what when where which who why will with would
you your
""".split())


def search_terms(text):
    """Split identifiers, paths and prose into comparable tokens."""
    text = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", str(text))
    text = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", text)
    terms = set()
    for word in re.findall(r"[a-z0-9]+", text.lower()):
        if len(word) < 2 or word in STOP_WORDS:
            continue
        # Lightweight singularization, not a full linguistic stemmer.
        if len(word) > 4 and word.endswith("ies"):
            word = word[:-3] + "y"
        elif len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us", "is")):
            word = word[:-1]
        terms.add(word)
    return terms


def rerank_candidates(query, candidates, top_k):
    """Combine dense rank and weighted keyword/path coverage.

    This reranks only dense candidates; it is not an independent BM25 search.
    """
    if not candidates:
        return []
    query_terms = search_terms(query)
    if not query_terms:
        return candidates[:top_k]

    indexed = []
    frequencies = Counter()
    for rank, hit in enumerate(candidates):
        content = search_terms(hit.get("content", ""))
        path = search_terms(
            str(hit.get("file_path", "")) + " " +
            str(hit.get("symbol_name", ""))
        )
        frequencies.update(query_terms & (content | path))
        indexed.append((rank, hit, content, path))

    weights = {
        term: 1.0 + math.log((len(candidates) + 1) / (frequencies[term] + 1))
        for term in query_terms
    }
    total_weight = sum(weights.values())
    ranked = []

    for rank, hit, content, path in indexed:
        lexical = sum(
            weights[term] * (
                1.0 if term in path else
                0.75 if term in content else 0.0
            )
            for term in sorted(query_terms)
        ) / total_weight

        dense_rank_score = 1.0 / (1.0 + 0.08 * rank)
        score = 0.55 * dense_rank_score + 0.45 * lexical
        ranked.append((score, rank, hit))

    ranked.sort(key=lambda item: (-item[0], item[1]))

    # Identical excerpts provide no additional evidence.
    selected = []
    seen = set()
    for _, _, hit in ranked:
        key = (
            hit.get("file_path"),
            hit.get("start_line"),
            hit.get("end_line"),
            hit.get("content")
        )
        if key in seen:
            continue
        seen.add(key)
        selected.append(hit)
        if len(selected) == top_k:
            break

    return selected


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

        query_vector = self.engine.embed_query(query)

        # Broaden recall before selecting the final context.
        candidate_k = max(top_k, min(50, top_k * 5))
        candidates = self.store.search(
            query_vector=query_vector,
            top_k=candidate_k
        )

        results = rerank_candidates(query, candidates, top_k)

        elapsed = perf_counter() - start_time

        return {
            "query": query,
            "total_results": len(results),
            "candidate_count": len(candidates),
            "retrieval_time": round(elapsed, 4),
            "results": results
        }
