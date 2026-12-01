
from flask import Flask, request, jsonify, session
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
import sqlite3

app = Flask(__name__)
app.secret_key = "taskflow_dev_secret_change_before_deploy"

CORS(app, supports_credentials=True)

DATABASE = "tasks.db"


def get_db_connection():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


# Create users and tasks tables
def init_db():
    connection = get_db_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL
        )
    """)

    connection.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            date TEXT,
            status TEXT NOT NULL DEFAULT 'pending'
        )
    """)

    # Add user_id to existing tasks table if needed
    columns = [
        row["name"]
        for row in connection.execute("PRAGMA table_info(tasks)").fetchall()
    ]

    if "user_id" not in columns:
        connection.execute("ALTER TABLE tasks ADD COLUMN user_id INTEGER")

    connection.commit()
    connection.close()


# Home
@app.route("/")
def home():
    return "TaskFlow Backend is running!"


# Signup
@app.route("/api/signup", methods=["POST"])
def signup():
    data = request.get_json()

    username = data.get("username", "").strip()
    password = data.get("password", "")

    if not username or not password:
        return jsonify({"error": "Username and password required"}), 400

    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400

    connection = get_db_connection()

    try:
        hashed_password = generate_password_hash(password)

        connection.execute(
            "INSERT INTO users (username, password) VALUES (?, ?)",
            (username, hashed_password)
        )

        connection.commit()

        return jsonify({"message": "Account created successfully"}), 201

    except sqlite3.IntegrityError:
        return jsonify({"error": "Username already exists"}), 409

    finally:
        connection.close()


# Login
@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json()

    username = data.get("username", "").strip()
    password = data.get("password", "")

    connection = get_db_connection()

    user = connection.execute(
        "SELECT * FROM users WHERE username = ?", (username,)
    ).fetchone()

    connection.close()

    if user and check_password_hash(user["password"], password):
        session.clear()
        session["user_id"] = user["id"]
        session["username"] = user["username"]

        return jsonify({
            "message": "Login successful",
            "username": user["username"]
        })

    return jsonify({"error": "Invalid username or password"}), 401


# Check login
@app.route("/api/me", methods=["GET"])
def me():
    if "user_id" not in session:
        return jsonify({"error": "Not logged in"}), 401

    return jsonify({"username": session["username"]})


# Logout
@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Logged out"})


# Get tasks belonging to logged-in user
@app.route("/api/tasks", methods=["GET"])
def get_tasks():
    if "user_id" not in session:
        return jsonify({"error": "Login required"}), 401

    connection = get_db_connection()

    tasks = connection.execute(
        "SELECT * FROM tasks WHERE user_id = ? ORDER BY id DESC",
        (session["user_id"],)
    ).fetchall()

    connection.close()

    return jsonify([dict(task) for task in tasks])


# Add task
@app.route("/api/tasks", methods=["POST"])
def add_task():
    if "user_id" not in session:
        return jsonify({"error": "Login required"}), 401

    data = request.get_json()

    if not data or not data.get("title", "").strip():
        return jsonify({"error": "Task title is required"}), 400

    title = data["title"].strip()
    description = data.get("description", "")
    date = data.get("date", "")
    status = data.get("status", "pending")

    if status not in ["pending", "progress", "completed"]:
        return jsonify({"error": "Invalid status"}), 400

    connection = get_db_connection()

    cursor = connection.execute("""
        INSERT INTO tasks (title, description, date, status, user_id)
        VALUES (?, ?, ?, ?, ?)
    """, (title, description, date, status, session["user_id"]))

    connection.commit()

    task = connection.execute(
        "SELECT * FROM tasks WHERE id = ?", (cursor.lastrowid,)
    ).fetchone()

    connection.close()

    return jsonify(dict(task)), 201


# Update task belonging to user
@app.route("/api/tasks/<int:task_id>", methods=["PUT"])
def update_task(task_id):
    if "user_id" not in session:
        return jsonify({"error": "Login required"}), 401

    data = request.get_json()

    if not data or not data.get("title", "").strip():
        return jsonify({"error": "Task title is required"}), 400

    status = data.get("status", "pending")

    if status not in ["pending", "progress", "completed"]:
        return jsonify({"error": "Invalid status"}), 400

    connection = get_db_connection()

    task = connection.execute(
        "SELECT * FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"])
    ).fetchone()

    if task is None:
        connection.close()
        return jsonify({"error": "Task not found"}), 404

    connection.execute("""
        UPDATE tasks
        SET title = ?, description = ?, date = ?, status = ?
        WHERE id = ? AND user_id = ?
    """, (
        data["title"].strip(),
        data.get("description", ""),
        data.get("date", ""),
        status,
        task_id,
        session["user_id"]
    ))

    connection.commit()

    updated_task = connection.execute(
        "SELECT * FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"])
    ).fetchone()

    connection.close()

    return jsonify(dict(updated_task))


# Delete task belonging to user
@app.route("/api/tasks/<int:task_id>", methods=["DELETE"])
def delete_task(task_id):
    if "user_id" not in session:
        return jsonify({"error": "Login required"}), 401

    connection = get_db_connection()

    task = connection.execute(
        "SELECT * FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"])
    ).fetchone()

    if task is None:
        connection.close()
        return jsonify({"error": "Task not found"}), 404

    connection.execute(
        "DELETE FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"])
    )

    connection.commit()
    connection.close()

    return jsonify({"message": "Task deleted successfully"})


if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)
