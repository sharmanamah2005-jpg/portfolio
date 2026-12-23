import os
import secrets
from datetime import datetime
from pathlib import Path

from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import dotenv_values, load_dotenv
from werkzeug.security import generate_password_hash, check_password_hash

load_dotenv(Path(__file__).with_name(".env"), override=True)
admin_config = dotenv_values(Path(__file__).with_name(".env"))

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})
admin_tokens = {}
ENV_FILE = Path(__file__).with_name(".env")
MAX_ADMINS = 3


def database_connection():
    import mysql.connector

    return mysql.connector.connect(
        host=os.getenv("MYSQL_HOST", "localhost"),
        port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.getenv("MYSQL_USER", "root"),
        password=os.getenv("MYSQL_PASSWORD", ""),
        database=os.getenv("MYSQL_DATABASE", "namah_portfolio"),
    )


def save_contact(name, email, message):
    connection = database_connection()
    try:
        cursor = connection.cursor()
        cursor.execute(
            """
            INSERT INTO contact_messages (name, email, message, created_at)
            VALUES (%s, %s, %s, %s)
            """,
            (name, email, message, datetime.now()),
        )
        connection.commit()
    finally:
        cursor.close()
        connection.close()


def admin_authorized():
    authorization = request.headers.get("Authorization", "")
    token = authorization.removeprefix("Bearer ").strip()
    return bool(token and token in admin_tokens)


def ensure_admin_table():
    try:
        connection = database_connection()
        cursor = connection.cursor()
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS admins (
              id INT UNSIGNED NOT NULL AUTO_INCREMENT,
              username VARCHAR(100) NOT NULL UNIQUE,
              password_hash VARCHAR(255) NOT NULL,
              recovery_key_hash VARCHAR(255) NOT NULL,
              role VARCHAR(20) NOT NULL DEFAULT 'admin',
              created_at DATETIME NOT NULL,
              PRIMARY KEY (id)
            ) ENGINE=InnoDB
            """
        )
        cursor.execute("SELECT COUNT(*) FROM admins")
        count = cursor.fetchone()[0]
        if count == 0:
            username = str(admin_config.get("ADMIN_USERNAME") or "admin")
            password = str(admin_config.get("ADMIN_PASSWORD") or "12345678")
            recovery_key = str(admin_config.get("ADMIN_RECOVERY_KEY") or "change-this-recovery-key")
            cursor.execute(
                "INSERT INTO admins (username, password_hash, recovery_key_hash, role, created_at) VALUES (%s, %s, %s, 'owner', %s)",
                (username, generate_password_hash(password), generate_password_hash(recovery_key), datetime.now()),
            )
        connection.commit()
        cursor.close()
        connection.close()
    except Exception as error:
        app.logger.error("Could not initialize admin accounts table: %s", error)


ensure_admin_table()


def update_env_values(values):
    lines = ENV_FILE.read_text(encoding="utf-8").splitlines() if ENV_FILE.exists() else []
    for key, value in values.items():
        updated = False
        safe_value = str(value).replace("\n", " ").strip()
        for index, line in enumerate(lines):
            if line.startswith(f"{key}="):
                lines[index] = f"{key}={safe_value}"
                updated = True
                break
        if not updated:
            lines.append(f"{key}={safe_value}")
    ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")
    os.environ.update({key: str(value) for key, value in values.items()})
    admin_config.update({key: str(value) for key, value in values.items()})


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.post("/api/contact")
def contact():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip()
    message = str(data.get("message", "")).strip()

    if not name or not email or not message:
        return jsonify({"error": "Name, email and message are required."}), 400
    if len(name) > 100 or len(email) > 200 or len(message) > 5000:
        return jsonify({"error": "One or more fields are too long."}), 400

    try:
        save_contact(name, email, message)
        return jsonify({"success": True}), 201
    except Exception as error:
        app.logger.error("Could not save contact message: %s", error)
        return jsonify({"error": "Database unavailable."}), 503


@app.post("/api/admin/login")
def admin_login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", "")).strip()
    try:
        connection = database_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, username, password_hash, role FROM admins WHERE username = %s",
            (username,),
        )
        account = cursor.fetchone()
        cursor.close()
        connection.close()
    except Exception as error:
        app.logger.error("Could not verify admin login: %s", error)
        return jsonify({"error": "Database unavailable."}), 503

    if not account or not check_password_hash(account["password_hash"], password):
        return jsonify({"error": "Invalid username or password."}), 401

    token = secrets.token_urlsafe(32)
    admin_tokens[token] = account
    return jsonify({"token": token, "username": account["username"], "role": account["role"]})


@app.post("/api/admin/credentials")
def change_admin_credentials():
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401

    data = request.get_json(silent=True) or {}
    authorization = request.headers.get("Authorization", "")
    token = authorization.removeprefix("Bearer ").strip()
    account = admin_tokens[token]
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", "")).strip()
    recovery_key = str(data.get("recovery_key", "")).strip()
    if len(username) < 3 or len(password) < 8:
        return jsonify({"error": "Username must be at least 3 characters and password at least 8 characters."}), 400
    if len(recovery_key) < 8:
        return jsonify({"error": "Recovery key must be at least 8 characters."}), 400

    try:
        connection = database_connection()
        cursor = connection.cursor()
        cursor.execute(
            "SELECT id FROM admins WHERE username = %s AND id <> %s",
            (username, account["id"]),
        )
        if cursor.fetchone():
            cursor.close()
            connection.close()
            return jsonify({"error": "That username is already in use."}), 409
        cursor.execute(
            "UPDATE admins SET username = %s, password_hash = %s, recovery_key_hash = %s WHERE id = %s",
            (username, generate_password_hash(password), generate_password_hash(recovery_key), account["id"]),
        )
        connection.commit()
        cursor.close()
        connection.close()
        if account["role"] == "owner":
            update_env_values({
                "ADMIN_USERNAME": username,
                "ADMIN_PASSWORD": password,
                "ADMIN_RECOVERY_KEY": recovery_key,
            })
        admin_tokens.clear()
        return jsonify({"success": True})
    except Exception as error:
        app.logger.error("Could not update admin credentials: %s", error)
        return jsonify({"error": "Could not update credentials."}), 400


@app.post("/api/admin/forgot-password")
def forgot_admin_password():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    recovery_key = str(data.get("recovery_key", "")).strip()
    new_password = str(data.get("new_password", "")).strip()
    if len(new_password) < 8:
        return jsonify({"error": "New password must be at least 8 characters."}), 400
    try:
        connection = database_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, recovery_key_hash FROM admins WHERE username = %s",
            (username,),
        )
        account = cursor.fetchone()
        if not account or not check_password_hash(account["recovery_key_hash"], recovery_key):
            cursor.close()
            connection.close()
            return jsonify({"error": "Username or recovery key is incorrect."}), 401
        cursor.execute(
            "UPDATE admins SET password_hash = %s WHERE id = %s",
            (generate_password_hash(new_password), account["id"]),
        )
        connection.commit()
        cursor.close()
        connection.close()
        admin_tokens.clear()
        return jsonify({"success": True})
    except Exception as error:
        app.logger.error("Could not reset admin password: %s", error)
        return jsonify({"error": "Username or recovery key is incorrect."}), 401


@app.get("/api/admin/accounts")
def list_admin_accounts():
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401
    authorization = request.headers.get("Authorization", "")
    token = authorization.removeprefix("Bearer ").strip()
    if admin_tokens[token]["role"] != "owner":
        return jsonify({"error": "Only the owner can manage admin accounts."}), 403
    try:
        connection = database_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, username, role, created_at FROM admins ORDER BY id ASC")
        accounts = cursor.fetchall()
        cursor.close()
        connection.close()
        return jsonify({
            "accounts": [
                {
                    **account,
                    "created_at": account["created_at"].isoformat() if account["created_at"] else None,
                }
                for account in accounts
            ],
            "limit": MAX_ADMINS,
        })
    except Exception as error:
        app.logger.error("Could not load admin accounts: %s", error)
        return jsonify({"error": "Database unavailable."}), 503


@app.post("/api/admin/accounts")
def create_admin_account():
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401
    authorization = request.headers.get("Authorization", "")
    token = authorization.removeprefix("Bearer ").strip()
    if admin_tokens[token]["role"] != "owner":
        return jsonify({"error": "Only the owner can create admin accounts."}), 403

    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", "")).strip()
    recovery_key = str(data.get("recovery_key", "")).strip()
    if len(username) < 3 or len(password) < 8 or len(recovery_key) < 8:
        return jsonify({"error": "Username must have 3 characters and password/recovery key 8 characters."}), 400

    try:
        connection = database_connection()
        cursor = connection.cursor()
        cursor.execute("SELECT COUNT(*) FROM admins")
        count = cursor.fetchone()[0]
        if count >= MAX_ADMINS:
            cursor.close()
            connection.close()
            return jsonify({"error": "Maximum of 3 admin accounts reached."}), 409
        cursor.execute(
            """
            INSERT INTO admins (username, password_hash, recovery_key_hash, role, created_at)
            VALUES (%s, %s, %s, 'admin', %s)
            """,
            (username, generate_password_hash(password), generate_password_hash(recovery_key), datetime.now()),
        )
        connection.commit()
        cursor.close()
        connection.close()
        return jsonify({"success": True}), 201
    except Exception as error:
        app.logger.error("Could not create admin account: %s", error)
        return jsonify({"error": "Username already exists or the database is unavailable."}), 409


@app.delete("/api/admin/accounts/<int:account_id>")
def delete_admin_account(account_id):
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401
    authorization = request.headers.get("Authorization", "")
    token = authorization.removeprefix("Bearer ").strip()
    account = admin_tokens[token]
    if account["role"] != "owner":
        return jsonify({"error": "Only the owner can delete admin accounts."}), 403
    if account["id"] == account_id:
        return jsonify({"error": "The owner account cannot be deleted."}), 400

    try:
        connection = database_connection()
        cursor = connection.cursor()
        cursor.execute("DELETE FROM admins WHERE id = %s", (account_id,))
        connection.commit()
        cursor.close()
        connection.close()
        return jsonify({"success": True})
    except Exception as error:
        app.logger.error("Could not delete admin account: %s", error)
        return jsonify({"error": "Could not delete admin account."}), 400


@app.get("/api/admin/messages")
def admin_messages():
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401

    try:
        connection = database_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, name, email, message, created_at FROM contact_messages ORDER BY created_at DESC"
        )
        messages = cursor.fetchall()
        cursor.execute("SELECT COUNT(*) AS total FROM contact_messages")
        total = cursor.fetchone()["total"]
        cursor.close()
        connection.close()

        return jsonify({
            "messages": [
                {
                    **message,
                    "created_at": message["created_at"].isoformat() if message["created_at"] else None,
                }
                for message in messages
            ],
            "total": total,
        })
    except Exception as error:
        app.logger.error("Could not load admin messages: %s", error)
        return jsonify({"error": "Database unavailable."}), 503


@app.delete("/api/admin/messages/<int:message_id>")
def delete_admin_message(message_id):
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401

    try:
        connection = database_connection()
        cursor = connection.cursor()
        cursor.execute("DELETE FROM contact_messages WHERE id = %s", (message_id,))
        connection.commit()
        cursor.close()
        connection.close()
        return jsonify({"success": True})
    except Exception as error:
        app.logger.error("Could not delete admin message: %s", error)
        return jsonify({"error": "Database unavailable."}), 503


CONTENT_TABLES = {
    "experience": ("experience", ["period", "title", "organization", "description", "skills"]),
    "education": ("education", ["period", "degree", "institution", "description"]),
    "projects": ("projects", ["title", "category", "description", "tech"]),
}


@app.get("/api/content")
def public_content():
    try:
        connection = database_connection()
        cursor = connection.cursor(dictionary=True)
        content = {}
        for key, (table, _) in CONTENT_TABLES.items():
            cursor.execute(f"SELECT * FROM {table} ORDER BY position ASC, id ASC")
            rows = cursor.fetchall()
            content[key] = [
                {
                    **row,
                    "tech": row["tech"].split(", ") if row.get("tech") else [],
                    "skills": row["skills"].split(", ") if row.get("skills") else [],
                }
                for row in rows
            ]
        cursor.close()
        connection.close()
        return jsonify(content)
    except Exception as error:
        app.logger.error("Could not load portfolio content: %s", error)
        return jsonify({"error": "Database unavailable."}), 503


@app.post("/api/admin/content/<section>")
@app.put("/api/admin/content/<section>/<int:item_id>")
def save_admin_content(section, item_id=None):
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401
    if section not in CONTENT_TABLES:
        return jsonify({"error": "Unknown section."}), 404

    table, fields = CONTENT_TABLES[section]
    data = request.get_json(silent=True) or {}
    values = []
    for field in fields:
        value = data.get(field, "")
        if isinstance(value, list):
            value = ", ".join(str(item).strip() for item in value if str(item).strip())
        else:
            value = str(value).strip()
        values.append(value)

    try:
        connection = database_connection()
        cursor = connection.cursor()
        if item_id:
            assignments = ", ".join(f"{field} = %s" for field in fields)
            cursor.execute(f"UPDATE {table} SET {assignments} WHERE id = %s", (*values, item_id))
        else:
            columns = ", ".join(fields)
            placeholders = ", ".join(["%s"] * len(fields))
            cursor.execute(f"INSERT INTO {table} ({columns}) VALUES ({placeholders})", tuple(values))
        connection.commit()
        cursor.close()
        connection.close()
        return jsonify({"success": True})
    except Exception as error:
        app.logger.error("Could not save %s content: %s", section, error)
        return jsonify({"error": "Database unavailable."}), 503


@app.delete("/api/admin/content/<section>/<int:item_id>")
def delete_admin_content(section, item_id):
    if not admin_authorized():
        return jsonify({"error": "Unauthorized."}), 401
    if section not in CONTENT_TABLES:
        return jsonify({"error": "Unknown section."}), 404

    table = CONTENT_TABLES[section][0]
    try:
        connection = database_connection()
        cursor = connection.cursor()
        cursor.execute(f"DELETE FROM {table} WHERE id = %s", (item_id,))
        connection.commit()
        cursor.close()
        connection.close()
        return jsonify({"success": True})
    except Exception as error:
        app.logger.error("Could not delete %s content: %s", section, error)
        return jsonify({"error": "Database unavailable."}), 503


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=True)
