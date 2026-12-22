import math
from statistics import mean, median


def normalize_text(text):
    """Normalize whitespace for quotation comparison."""
    return " ".join(text.split())


def safe_rate(successful, total):
    """Calculate a percentage without division by zero."""

    if total == 0:
        return None

    return round((successful / total) * 100, 2)


def cited_source_hit(expected_sources, actual_sources):
    """Check whether at least one expected source was cited."""

    if not expected_sources:
        return None

    expected = {
        path.replace("\\", "/")
        for path in expected_sources
    }

    actual = {
        source["file_path"].replace("\\", "/")
        for source in actual_sources
    }

    return bool(expected.intersection(actual))


def citation_is_valid(source, file_content):
    """Verify a quotation against the specified source lines."""

    start_line = source.get("start_line")
    end_line = source.get("end_line")
    quote = source.get("quote", "")

    if not isinstance(start_line, int):
        return False

    if not isinstance(end_line, int):
        return False

    if not isinstance(quote, str) or not quote.strip():
        return False

    lines = file_content.splitlines()

    if start_line < 1:
        return False

    if end_line < start_line:
        return False

    if end_line > len(lines):
        return False

    cited_content = "\n".join(
        lines[start_line - 1:end_line]
    )

    normalized_quote = normalize_text(quote)
    normalized_content = normalize_text(cited_content)

    return normalized_quote in normalized_content


def latency_statistics(response_times):
    """Calculate latency statistics using seconds."""

    if not response_times:
        return {
            "count": 0,
            "mean": None,
            "median": None,
            "minimum": None,
            "maximum": None,
            "p95": None
        }

    ordered = sorted(response_times)

    p95_index = math.ceil(0.95 * len(ordered)) - 1

    return {
        "count": len(ordered),
        "mean": round(mean(ordered), 3),
        "median": round(median(ordered), 3),
        "minimum": round(min(ordered), 3),
        "maximum": round(max(ordered), 3),
        "p95": round(ordered[p95_index], 3)
    }


def fact_coverage(covered_facts, total_facts):
    """Calculate completeness using reviewed expected facts."""

    return safe_rate(covered_facts, total_facts)


def abstention_accuracy(correct_abstentions, total_unanswerable):
    """Calculate correct refusal rate for unanswerable questions."""

    return safe_rate(correct_abstentions, total_unanswerable)