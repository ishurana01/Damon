import unittest
from unittest.mock import Mock

from app.retrieval.retriever import SemanticRetriever, rerank_candidates
from app.rag.pipeline import DamonChat, FALLBACK, locate_quote, excerpt_text


def hit(path, content, start=1):
    return {
        "file_path": path,
        "content": content,
        "start_line": start,
        "end_line": start + content.count("\n")
    }


class TestRetrievalOptimization(unittest.TestCase):

    def test_identifier_match_ranks_relevant_file(self):
        results = [
            hit("docs/overview.rst", "The framework has many features."),
            hit("app/main.py", "start the application"),
            hit("app/session_manager.py", "class SessionManager: pass")
        ]
        selected = rerank_candidates("Explain SessionManager", results, 1)
        self.assertEqual(selected[0]["file_path"], "app/session_manager.py")

    def test_duplicates_are_omitted(self):
        example = hit("app/logic.py", "def calculate(): pass")
        other = hit("app/util.py", "calculate a value")
        self.assertEqual(
            len(rerank_candidates("calculate", [example, example, other], 3)), 2
        )

    def test_retriever_searches_broader_candidate_pool(self):
        engine = Mock()
        engine.count_tokens.return_value = 4
        engine.model.max_seq_length = 256
        engine.embed_query.return_value = [0.1, 0.2]
        store = Mock()
        store.search.return_value = [hit("example.py", "def calculate(): pass")]
        result = SemanticRetriever(engine, store).retrieve("calculate", top_k=5)
        store.search.assert_called_once_with(query_vector=[0.1, 0.2], top_k=25)
        self.assertEqual(result["total_results"], 1)
        self.assertEqual(result["candidate_count"], 1)


class TestGroundingOptimization(unittest.TestCase):

    def setUp(self):
        self.retriever = Mock()
        self.code = "def add(a, b):\n    total = a + b\n    return total"
        self.retriever.retrieve.return_value = {
            "results": [hit("math.py", self.code, 10)]
        }
        self.claim = {
            "text": "The function adds two numbers.",
            "source": 1,
            "quote": "total = a + b\n    return total"
        }

    def test_duplicate_claims_removed(self):
        duplicate = dict(self.claim, text=" the function adds two numbers. ")
        chat = DamonChat(self.retriever, Mock(return_value={
            "claims": [self.claim, duplicate]
        }))
        result = chat.ask("What does add do?")
        self.assertEqual(len(result["sources"]), 1)
        self.assertEqual(result["answer"], "The function adds two numbers. [1]")

    def test_whitespace_recovery_uses_actual_source(self):
        modified = dict(self.claim, quote="total = a + b return total")
        chat = DamonChat(self.retriever, Mock(return_value={"claims": [modified]}))
        result = chat.ask("What does add do?")
        self.assertEqual(result["sources"][0]["quote"], self.claim["quote"])
        self.assertEqual(result["sources"][0]["start_line"], 11)
        self.assertEqual(result["sources"][0]["end_line"], 12)

    def test_wrong_tokens_still_rejected(self):
        modified = dict(self.claim, quote="total = a - b")
        chat = DamonChat(self.retriever, Mock(return_value={"claims": [modified]}))
        self.assertEqual(chat.ask("What does add do?")["answer"], FALLBACK)

    def test_empty_claims_abstain(self):
        chat = DamonChat(self.retriever, Mock(return_value={"claims": []}))
        self.assertEqual(chat.ask("Unknown feature")["answer"], FALLBACK)

    def test_follow_up_preserves_main_question(self):
        chat = DamonChat(self.retriever, Mock(return_value={"claims": [self.claim]}))
        chat.ask("Explain add")
        chat.ask("What does it return?", follow_up=True)
        self.retriever.retrieve.assert_called_with(
            query="Explain add\nWhat does it return?", top_k=5
        )
        self.assertEqual(chat.previous, "Explain add")
        chat.reset()
        self.assertEqual(chat.previous, "")

    def test_long_excerpt_keeps_complete_lines(self):
        self.assertEqual(excerpt_text("first\nsecond\nthird", limit=10), "first")

    def test_exact_quote_preserves_whitespace(self):
        self.assertEqual(locate_quote(self.code, "    return total"), (33, "    return total"))


if __name__ == "__main__":
    unittest.main()
