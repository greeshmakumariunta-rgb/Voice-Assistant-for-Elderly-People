import tempfile
import unittest
from pathlib import Path

from app import create_app


class ReminderApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database = str(Path(self.temp_dir.name) / "test.sqlite3")
        self.client = create_app({"TESTING": True, "DATABASE": self.database}).test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_create_list_and_delete_reminder(self):
        response = self.client.post(
            "/api/reminders",
            json={"title": "Take medicine", "remind_at": "2027-01-02T08:30"},
        )
        self.assertEqual(response.status_code, 201)
        reminder = response.get_json()
        self.assertEqual(reminder["title"], "Take medicine")
        self.assertEqual(self.client.get("/api/reminders").get_json(), [reminder])

        deleted = self.client.delete(f"/api/reminders/{reminder['id']}")
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual(self.client.get("/api/reminders").get_json(), [])

    def test_rejects_invalid_reminders(self):
        response = self.client.post(
            "/api/reminders",
            json={"title": "  ", "remind_at": "not-a-date"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("error", response.get_json())

    def test_homepage_renders(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"KindVoice", response.data)


if __name__ == "__main__":
    unittest.main()
