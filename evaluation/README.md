Paste this complete Markdown content:
:::writing{variant="document" id="58321"}
# Damon RAG Evaluation

## Objective

Evaluate the retrieval relevance, answer completeness, citation validity, hallucination behavior, and response latency of Damon's RAG pipeline.

## Evaluation Dataset

- Total questions: 10
- Answerable questions: 8
- Unanswerable questions: 2
- Repositories: Damon and Flask
- LLM: Qwen3 4B
- Embedding model: all-MiniLM-L6-v2
- Hardware: NVIDIA GeForce RTX 4050, 6 GB VRAM

## Methodology

Both benchmark runs used the same questions and indexed repository commits. The baseline uses semantic retrieval, while the optimized pipeline uses a larger semantic candidate pool, lexical reranking, expanded context, and improved quotation validation.

## Results

| Metric | Baseline | Optimized |
|---|---:|---:|
| API request success | 100% | 100% |
| Cited source hit rate | 62.5% | 100% |
| Citation validity | 100% | 100% |
| Valid citations | 12/12 | 23/23 |
| Mean latency | 7.325 s | 6.200 s |
| Median latency | 5.825 s | 4.742 s |
| P95 latency | 23.202 s | 17.521 s |
| Manual fact coverage | 50% | 81.25% |

## Improvements

- Cited source hit rate increased by 37.5 percentage points.
- Observed mean response latency decreased by approximately 15.4%.
- Preliminary manually assessed fact coverage improved by 31.25 percentage points.

## Experimental Semantic Verifier

An additional LLM-based claim verification stage was evaluated. The initial implementation rejected all answerable questions. A revised verifier restored some correct answers but failed to prevent an unsupported facial recognition claim.

The experimental verifier was therefore not retained in the main pipeline.

## Limitations

- The evaluation dataset is small and does not represent all possible questions.
- Citation validity checks quotation existence, not complete semantic faithfulness.
- Unsupported claims and hallucinations remain possible.
- Latency measurements are affected by model initialization and system conditions.
- Additional held-out evaluation questions and independent semantic verification are necessary.

## Running the Evaluation

Start the FastAPI backend and Ollama, then execute:

```cmd
python -m evaluation.evaluator --label optimized
```

Reports are saved as timestamped JSON files in the results directory.
:::