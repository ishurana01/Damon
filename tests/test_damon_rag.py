
import unittest
from unittest.mock import Mock

from app.rag.pipeline import DamonChat, FALLBACK

class TestDamonRAG(unittest.TestCase):

    def setUp(self):

        self.retriever = Mock()

        self.retriever.retrieve.return_value = {
            "results": [
                {
                    "file_path": "calculator.py",
                    "start_line": 10,
                    "end_line": 12,
                    "content": (
                        "def add(a, b):\n"
                        "    total = a + b\n"
                        "    return total"
                    )
                }
            ]
        }

        self.generator = Mock()

        self.generator.return_value = {
            "claims": [
                {
                    "text": "The function adds two numbers.",
                    "source": 1,
                    "quote": "total = a + b"
                }
            ]
        }

        self.chat = DamonChat(
            self.retriever,
            self.generator
        )

    def test_valid_citation(self):

        result = self.chat.ask("What does add do?")

        self.assertEqual(len(result["sources"]), 1)
        self.assertEqual(
            result["sources"][0]["start_line"], 11
        )
        self.assertIn("[1]", result["answer"])

    def test_invalid_source(self):

        self.generator.return_value["claims"][0]["source"] = 99

        result = self.chat.ask("Explain add.")

        self.assertEqual(result["sources"], [])
        self.assertEqual(result["answer"], FALLBACK)

    def test_invalid_quote(self):

        self.generator.return_value["claims"][0]["quote"] = (
            "return a - b"
        )

        result = self.chat.ask("Explain add.")

        self.assertEqual(result["sources"], [])
        self.assertEqual(result["answer"], FALLBACK)

    def test_no_retrieved_chunks(self):

        self.retriever.retrieve.return_value = {
            "results": []
        }

        result = self.chat.ask("Explain this repository.")

        self.assertEqual(result["answer"], FALLBACK)
        self.generator.assert_not_called()

    def test_empty_question(self):

        with self.assertRaises(ValueError):
            self.chat.ask("")

    def test_follow_up(self):

        self.chat.ask("What does add do?")

        self.chat.ask(
            "What does it return?",
            follow_up=True
        )

        self.retriever.retrieve.assert_called_with(
            query="What does add do?\nWhat does it return?",
            top_k=5
        )

    def test_reset_memory(self):

        self.chat.ask("What does add do?")

        self.chat.reset()

        self.assertEqual(self.chat.previous, "")

if __name__ == "__main__":
    unittest.main()