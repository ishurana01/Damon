
import unittest

from unittest.mock import patch
from fastapi.testclient import TestClient

from app.api.server import app

class TestDamonAPI(unittest.TestCase):

    def setUp(self):

        self.client = TestClient(app)

    def tearDown(self):

        self.client.close()

    def test_health(self):

        response = self.client.get("/health")

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["status"],
            "online"
        )

    def test_empty_question(self):

        response = self.client.post(
            "/chat",
            json={"question": ""}
        )

        self.assertEqual(response.status_code, 422)

    @patch("app.api.server.service.ask")
    def test_chat_response(self, mock_ask):

        mock_ask.return_value = {
            "answer": "Example answer.",
            "sources": [],
            "response_time": 0.5,
            "session_id": "test-session"
        }

        response = self.client.post(
            "/chat",
            json={
                "question": "Explain this function.",
                "repository_id": "test-repo",
                "session_id": "test-session",
                "follow_up": True
            }
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["session_id"],
            "test-session"
        )

        mock_ask.assert_called_once_with(
            question="Explain this function.",
            repository_id="test-repo",
            session_id="test-session",
            follow_up=True
        )

    def test_follow_up_without_session(self):

        response = self.client.post(
            "/chat",
            json={
                "question": "Explain it further.",
                "follow_up": True
            }
        )

        self.assertEqual(response.status_code, 400)

    @patch("app.api.server.service.read_file")
    def test_missing_file(self, mock_read_file):

        mock_read_file.side_effect = FileNotFoundError(
            "Requested source file not found."
        )

        response = self.client.get(
            "/repositories/test-repo/file",
            params={"path": "missing.py"}
        )

        self.assertEqual(response.status_code, 404)

if __name__ == "__main__":
    unittest.main()