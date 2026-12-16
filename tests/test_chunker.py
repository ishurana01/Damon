
import unittest

from app.processing.chunker import CodeChunker

class TestCodeChunker(unittest.TestCase):

    def setUp(self):

        self.document = {
            "file_path": "example.py",
            "file_name": "example.py",
            "language": "py",
            "content": "\n".join(
                f"Line {i}" for i in range(1, 151)
            )
        }

    def test_chunk_count(self):

        chunker = CodeChunker(50, 10)
        chunks = chunker.chunk_document(self.document)

        self.assertEqual(len(chunks), 4)

    def test_line_numbers(self):

        chunker = CodeChunker(50, 10)
        chunks = chunker.chunk_document(self.document)

        self.assertEqual(chunks[0]["start_line"], 1)
        self.assertEqual(chunks[0]["end_line"], 50)

        self.assertEqual(chunks[1]["start_line"], 41)
        self.assertEqual(chunks[1]["end_line"], 90)

    def test_overlap(self):

        chunker = CodeChunker(50, 10)
        chunks = chunker.chunk_document(self.document)

        first = chunks[0]["content"].splitlines()
        second = chunks[1]["content"].splitlines()

        self.assertEqual(first[-10:], second[:10])

    def test_empty_document(self):

        chunker = CodeChunker()

        document = self.document.copy()
        document["content"] = ""

        self.assertEqual(
            chunker.chunk_document(document), []
        )

    def test_invalid_configuration(self):

        with self.assertRaises(ValueError):
            CodeChunker(50, 60)

    def test_stable_chunk_ids(self):

        chunker = CodeChunker()

        first = chunker.chunk_document(self.document)
        second = chunker.chunk_document(self.document)

        self.assertEqual(
            first[0]["chunk_id"],
            second[0]["chunk_id"]
        )

if __name__ == "__main__":
    unittest.main()
    