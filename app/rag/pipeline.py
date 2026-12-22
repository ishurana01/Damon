
import re

from .llm import generate


FALLBACK = (
    "I couldn't verify an answer from "
    "the retrieved excerpts."
)


def excerpt_text(content, limit=1400):
    """Prefer complete lines when limiting a long excerpt."""
    if len(content) <= limit:
        return content
    shortened = content[:limit]
    boundary = shortened.rfind("\n")
    return shortened[:boundary] if boundary > 0 else shortened


def locate_quote(code, quote):
    """Recover the exact original substring even if whitespace was changed."""
    if not quote.strip():
        return None
    offset = code.find(quote)
    if offset >= 0:
        return offset, code[offset:offset + len(quote)]

    # Allow changes in whitespace only, never changes in the source tokens.
    pattern = r"\s+".join(re.escape(part) for part in quote.split())
    match = re.search(pattern, code)
    if match is None:
        return None
    return match.start(), match.group(0)


def claim_key(text):
    """Normalize superficial punctuation and case for exact-claim dedup."""
    return " ".join(text.casefold().split()).rstrip(".!?")


class DamonChat:

    def __init__(self, retriever, generator=generate):

        self.retriever = retriever
        self.generator = generator
        self.previous = ""

    def ask(self, question, follow_up=False):

        question = question.strip()

        if not question:
            raise ValueError("Enter a question.")

        # Step 1: Handle conversational context
        prior = self.previous if follow_up else ""

        if follow_up and not prior:
            raise ValueError(
                "Ask a supported first question "
                "before a follow-up."
            )

        query = (
            f"{prior}\n{question}"
            if prior else question
        )

        # Step 2: Retrieve relevant chunks
        retrieval = self.retriever.retrieve(
            query=query,
            top_k=5
        )

        hits = retrieval["results"]

        # Step 3: Assemble LLM context
        excerpts = {}

        for i, hit in enumerate(hits, 1):

            code = excerpt_text(hit["content"])

            if code.strip():

                excerpts[i] = {
                    "id": i,
                    "file": hit["file_path"],
                    "content": code
                }

        result = {
            "answer": FALLBACK,
            "sources": []
        }

        if not excerpts:
            return result

        # Step 4: Generate an answer
        context = {
            "previous_question": prior,
            "question": question,
            "excerpts": list(excerpts.values())
        }

        response = self.generator(context)

        claims = (
            response.get("claims")
            if isinstance(response, dict)
            else None
        )

        if not isinstance(claims, list):
            return result

        # Step 5: Validate generated citations
        answer_lines = []
        seen_claims = set()

        for claim in claims[:4]:

            if not isinstance(claim, dict):
                continue

            source_id = claim.get("source")
            quote = claim.get("quote")
            text = claim.get("text")

            # Verify source ID
            if (
                type(source_id) is not int
                or source_id not in excerpts
            ):
                continue

            # Verify explanation and quotation
            if (
                not isinstance(text, str)
                or not text.strip()
                or not isinstance(quote, str)
                or not quote.strip()
            ):
                continue

            code = excerpts[source_id]["content"]

            # Locate the exact quotation
            located = locate_quote(code, quote)
            if located is None:
                continue
            offset, quote = located

            hit = hits[source_id - 1]

            # Calculate original source line numbers
            start_line = (
                hit["start_line"]
                + code[:offset].count("\n")
            )

            end_line = (
                start_line + quote.count("\n")
            )

            if end_line > hit["end_line"]:
                continue

            key = claim_key(text)
            if not key or key in seen_claims:
                continue
            seen_claims.add(key)

            # Save verified source metadata
            result["sources"].append({
                "file_path": hit["file_path"],
                "start_line": start_line,
                "end_line": end_line,
                "quote": quote
            })

            citation_id = len(result["sources"])

            answer_lines.append(
                f"{text.strip()} [{citation_id}]"
            )

        # Step 6: Assemble final answer
        if answer_lines:

            result["answer"] = "\n".join(
                answer_lines
            )

            # Remember the latest supported main question
            if not follow_up:
                self.previous = question

        return result

    def reset(self):

        self.previous = ""
