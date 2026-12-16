
import hashlib

class CodeChunker:

    def __init__(self, chunk_size=50, overlap=10):

        if chunk_size <= 0:
            raise ValueError("Chunk size must be positive.")

        if overlap < 0 or overlap >= chunk_size:
            raise ValueError(
                "Overlap must be between 0 and chunk size."
            )

        self.chunk_size = chunk_size
        self.overlap = overlap
        self.step_size = chunk_size - overlap

    def chunk_document(self, document):

        lines = document["content"].splitlines()
        chunks = []

        for start in range(0, len(lines), self.step_size):

            end = min(
                start + self.chunk_size,
                len(lines)
            )

            chunk_content = "\n".join(lines[start:end])

            if chunk_content.strip():

                identifier = (
                    f'{document["file_path"]}:'
                    f'{start + 1}:{end}:{chunk_content}'
                )

                chunk_id = hashlib.sha256(
                    identifier.encode("utf-8")
                ).hexdigest()

                chunk = {
                    "chunk_id": chunk_id,
                    "file_path": document["file_path"],
                    "file_name": document["file_name"],
                    "language": document["language"],
                    "start_line": start + 1,
                    "end_line": end,
                    "content": chunk_content,
                    "total_lines": end - start,
                    "chunk_type": "fixed_size"
                }

                chunks.append(chunk)

            if end == len(lines):
                break

        return chunks

    def chunk_documents(self, documents):

        all_chunks = []

        for document in documents:

            document_chunks = self.chunk_document(document)

            all_chunks.extend(document_chunks)

        return all_chunks