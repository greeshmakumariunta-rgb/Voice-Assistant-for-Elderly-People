from contextlib import contextmanager
import sqlite3
import uuid
from datetime import datetime
from pathlib import Path

from flask import Flask, jsonify, render_template, request


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_mapping(DATABASE=str(Path(app.instance_path) / "assistant.sqlite3"))
    if test_config:
        app.config.update(test_config)
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)

    @contextmanager
    def connect_db():
        connection = sqlite3.connect(app.config["DATABASE"])
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    with connect_db() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS reminders (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                remind_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )

    @app.get("/")
    def home():
        return render_template("index.html")

    @app.get("/api/reminders")
    def list_reminders():
        with connect_db() as connection:
            rows = connection.execute(
                "SELECT id, title, remind_at FROM reminders ORDER BY remind_at"
            ).fetchall()
        return jsonify([dict(row) for row in rows])

    @app.post("/api/reminders")
    def create_reminder():
        payload = request.get_json(silent=True) or {}
        title = payload.get("title")
        remind_at = payload.get("remind_at")
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 120:
            return jsonify(error="Please enter a reminder between 1 and 120 characters."), 400
        if not isinstance(remind_at, str):
            return jsonify(error="Please choose a reminder date and time."), 400
        try:
            parsed_time = datetime.fromisoformat(remind_at)
        except ValueError:
            return jsonify(error="Please enter a valid date and time."), 400

        reminder = {
            "id": str(uuid.uuid4()),
            "title": title.strip(),
            "remind_at": parsed_time.isoformat(timespec="minutes"),
            "created_at": datetime.now().isoformat(timespec="seconds"),
        }
        with connect_db() as connection:
            connection.execute(
                "INSERT INTO reminders (id, title, remind_at, created_at) VALUES (?, ?, ?, ?)",
                (reminder["id"], reminder["title"], reminder["remind_at"], reminder["created_at"]),
            )
        return jsonify({key: reminder[key] for key in ("id", "title", "remind_at")}), 201

    @app.delete("/api/reminders/<reminder_id>")
    def delete_reminder(reminder_id):
        with connect_db() as connection:
            cursor = connection.execute("DELETE FROM reminders WHERE id = ?", (reminder_id,))
        if cursor.rowcount == 0:
            return jsonify(error="Reminder not found."), 404
        return "", 204

    return app


app = create_app()


if __name__ == "__main__":
    app.run(debug=True)
