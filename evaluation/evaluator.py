import argparse
import json
import time

from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from evaluation.metrics import (
    safe_rate,
    cited_source_hit,
    citation_is_valid,
    latency_statistics
)

BASE_URL = "http://127.0.0.1:8000"

EVALUATION_DIR = Path(__file__).resolve().parent
DATASET_PATH = EVALUATION_DIR / "dataset.json"
RESULTS_DIR = EVALUATION_DIR / "results"

def api_request(endpoint, payload=None):

    data = None
    headers = {}

    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    request = Request(
        BASE_URL + endpoint,
        data=data,
        headers=headers,
        method="POST" if payload is not None else "GET"
    )

    with urlopen(request, timeout=300) as response:
        return json.loads(
            response.read().decode("utf-8")
        )

def load_dataset():

    with open(DATASET_PATH, encoding="utf-8") as file:
        return json.load(file)

def load_repositories():

    repositories = api_request("/repositories")

    return {
        repo["repository_name"].lower(): repo
        for repo in repositories
    }

def get_source_file(repository_id, file_path):

    query = urlencode({"path": file_path})

    endpoint = (
        f"/repositories/{repository_id}/file?{query}"
    )

    response = api_request(endpoint)

    return response["content"]

def evaluate_question(case, repository, file_cache):

    repository_id = repository["repository_id"]

    start = time.perf_counter()

    response = api_request(
        "/chat",
        {
            "question": case["question"],
            "repository_id": repository_id,
            "session_id": None,
            "follow_up": False
        }
    )

    elapsed = round(time.perf_counter() - start, 3)

    answer = response.get("answer", "")
    sources = response.get("sources") or []

    source_hit = cited_source_hit(
        case["expected_sources"],
        sources
    )

    verified_citations = []
    valid_count = 0
    checked_count = 0

    for source in sources:

        path = source["file_path"]
        cache_key = (repository_id, path)

        try:
            if cache_key not in file_cache:
                file_cache[cache_key] = get_source_file(
                    repository_id,
                    path
                )

            is_valid = citation_is_valid(
                source,
                file_cache[cache_key]
            )

            checked_count += 1

            if is_valid:
                valid_count += 1

            verified_citations.append({
                **source,
                "valid": is_valid
            })

        except Exception as error:

            verified_citations.append({
                **source,
                "valid": None,
                "verification_error": str(error)
            })

    return {
        "id": case["id"],
        "repository": case["repository"],
        "commit_sha": repository["commit_sha"],
        "category": case["category"],
        "question": case["question"],
        "answerable": case["answerable"],
        "expected_facts": case["expected_facts"],
        "expected_sources": case["expected_sources"],
        "answer": answer,
        "sources": verified_citations,
        "source_hit": source_hit,
        "total_citations": len(sources),
        "checked_citations": checked_count,
        "valid_citations": valid_count,
        "response_time": elapsed,
        "backend_response_time": response.get("response_time"),
        "manual_review": {
            "correct": None,
            "covered_facts": None,
            "faithful": None,
            "hallucinated": None,
            "correct_abstention": None
        },
        "status": "success"
    }

def generate_summary(results):

    successful = [
        item for item in results
        if item["status"] == "success"
    ]

    answerable = [
        item for item in successful
        if item["answerable"]
    ]

    source_hits = [
        item for item in answerable
        if item["source_hit"] is True
    ]

    total_citations = sum(
        item["total_citations"]
        for item in successful
    )

    checked_citations = sum(
        item["checked_citations"]
        for item in successful
    )

    valid_citations = sum(
        item["valid_citations"]
        for item in successful
    )

    response_times = [
        item["response_time"]
        for item in successful
    ]

    return {
        "total_questions": len(results),
        "successful_requests": len(successful),
        "failed_requests": len(results) - len(successful),

        "answerable_questions_evaluated": len(answerable),
        "source_hits": len(source_hits),

        "cited_source_hit_rate": safe_rate(
            len(source_hits),
            len(answerable)
        ),

        "total_citations": total_citations,
        "checked_citations": checked_citations,
        "valid_citations": valid_citations,
        "unverified_citations": (
            total_citations - checked_citations
        ),

        "citation_validity": safe_rate(
            valid_citations,
            checked_citations
        ),

        "citation_verification_coverage": safe_rate(
            checked_citations,
            total_citations
        ),

        "latency_seconds": latency_statistics(
            response_times
        )
    }

def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--label",
        choices=["baseline", "optimized"],
        default="baseline"
    )

    args = parser.parse_args()

    dataset = load_dataset()
    repositories = load_repositories()

    missing_repositories = {
        case["repository"]
        for case in dataset
        if case["repository"].lower() not in repositories
    }

    if missing_repositories:
        raise RuntimeError(
            f"Repositories not indexed: {missing_repositories}"
        )

    results = []
    file_cache = {}

    print("\nDamon RAG Evaluation")
    print("=" * 55)
    print(f"Evaluation: {args.label}")
    print(f"Questions: {len(dataset)}")

    for number, case in enumerate(dataset, start=1):

        print(
            f"\n[{number}/{len(dataset)}] "
            f"{case['question']}",
            flush=True
        )

        repository = repositories[
            case["repository"].lower()
        ]

        try:

            result = evaluate_question(
                case,
                repository,
                file_cache
            )

            results.append(result)

            print(f"Answer: {result['answer']}")
            print(f"Source hit: {result['source_hit']}")
            print(
                f"Valid citations: "
                f"{result['valid_citations']}/"
                f"{result['checked_citations']}"
            )
            print(
                f"Response time: "
                f"{result['response_time']} seconds"
            )

        except Exception as error:

            print(f"Evaluation failed: {error}")

            results.append({
                **case,
                "status": "failed",
                "error": str(error)
            })

    summary = generate_summary(results)

    timestamp = datetime.now().strftime(
        "%Y%m%d_%H%M%S"
    )

    report = {
        "evaluation": args.label,
        "timestamp": datetime.now().isoformat(),
        "summary": summary,
        "results": results
    }

    RESULTS_DIR.mkdir(exist_ok=True)

    output_path = RESULTS_DIR / (
        f"{args.label}_{timestamp}.json"
    )

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(
            report,
            file,
            indent=4,
            ensure_ascii=False
        )

    print("\n" + "=" * 55)
    print("EVALUATION SUMMARY")
    print("=" * 55)

    print(json.dumps(summary, indent=4))

    print(f"\nReport saved to: {output_path}")

if __name__ == "__main__":
    main()