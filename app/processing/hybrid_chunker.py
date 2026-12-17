
import hashlib
from app.processing.ast_parser import ASTParser


class HybridChunker:

    def __init__(self, embedding_engine, max_tokens=240):

        self.engine = embedding_engine
        self.parser = ASTParser()

        self.max_tokens = min(
            max_tokens,
            self.engine.model.max_seq_length
        )

    def make_chunk(
        self, document, start, end, content,
        chunk_type="token_aware",
        symbol_name="", part=""
    ):

        identifier = (
            f"{document['file_path']}:"
            f"{start}:{end}:{symbol_name}:"
            f"{part}:{content}"
        )

        chunk = {
            "chunk_id": hashlib.sha256(
                identifier.encode("utf-8")
            ).hexdigest(),
            "file_path": document["file_path"],
            "file_name": document["file_name"],
            "language": document["language"],
            "symbol_name": symbol_name,
            "chunk_type": chunk_type,
            "start_line": start,
            "end_line": end,
            "total_lines": end - start + 1,
            "content": content
        }

        chunk["token_count"] = self.engine.count_tokens(
            self.engine.format_chunk(chunk)
        )

        return chunk

    def split_range(self, document, lines, start, end):

        content = "\n".join(lines[start - 1:end])

        if not content.strip():
            return []

        chunk = self.make_chunk(
            document, start, end, content
        )

        if chunk["token_count"] <= self.max_tokens:
            return [chunk]

        # Recursively split oversized line ranges
        if start < end:

            middle = (start + end) // 2

            return (
                self.split_range(
                    document, lines, start, middle
                )
                +
                self.split_range(
                    document, lines, middle + 1, end
                )
            )

        return self.split_long_line(
            document, start, content
        )

    def split_long_line(
        self, document, line_number, content, part=""
    ):

        if not content.strip():
            return []

        chunk = self.make_chunk(
            document,
            line_number,
            line_number,
            content,
            chunk_type="partial_line",
            part=part
        )

        if chunk["token_count"] <= self.max_tokens:
            return [chunk]

        if len(content) <= 1:
            raise ValueError(
                "Chunk metadata exceeds token budget."
            )

        middle = len(content) // 2

        return (
            self.split_long_line(
                document, line_number,
                content[:middle], part + "0"
            )
            +
            self.split_long_line(
                document, line_number,
                content[middle:], part + "1"
            )
        )

    def chunk_document(self, document):

        lines = document["content"].splitlines()
        chunks = []
        selected = []

        # Extract Python functions and classes
        ast_chunks = self.parser.parse_document(document)

        ast_chunks.sort(
            key=lambda c: (
                c["start_line"], -c["end_line"]
            )
        )

        covered_until = 0

        # Select AST chunks within token budget
        for item in ast_chunks:

            start = item["start_line"]
            end = item["end_line"]

            if start <= covered_until:
                continue

            chunk = self.make_chunk(
                document,
                start,
                end,
                item["content"],
                item["chunk_type"],
                item["symbol_name"]
            )

            if chunk["token_count"] <= self.max_tokens:
                selected.append(chunk)
                covered_until = end

        # Fill gaps between AST chunks
        cursor = 1

        for chunk in selected:

            start = chunk["start_line"]

            if cursor < start:
                chunks.extend(
                    self.split_range(
                        document, lines, cursor, start - 1
                    )
                )

            chunks.append(chunk)

            cursor = chunk["end_line"] + 1

        # Process remaining source code
        if cursor <= len(lines):
            chunks.extend(
                self.split_range(
                    document, lines, cursor, len(lines)
                )
            )

        return chunks

    def chunk_documents(self, documents):

        all_chunks = []

        for document in documents:

            all_chunks.extend(
                self.chunk_document(document)
            )

        return all_chunks
