"""Database-level smoke tests for phase-three migrations; no production D1 access."""
from pathlib import Path
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = [
    ROOT / "migrations/0001_community_reports.sql",
    ROOT / "migrations/0002_admin_audit.sql",
]

class MemberMigrationsTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript("""
            CREATE TABLE user (
                id TEXT PRIMARY KEY, role TEXT NOT NULL DEFAULT 'member'
            );
            CREATE TABLE community_posts (
                id TEXT PRIMARY KEY,
                author_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
            );
            INSERT INTO user (id,role) VALUES ('admin-1','admin'),('member-1','member');
            INSERT INTO community_posts (id,author_id) VALUES ('post-1','admin-1');
        """)
        for migration in MIGRATIONS:
            self.db.executescript(migration.read_text(encoding="utf-8"))

    def tearDown(self):
        self.db.close()

    def test_migrations_are_repeatable(self):
        for migration in MIGRATIONS:
            self.db.executescript(migration.read_text(encoding="utf-8"))
        tables = {row[0] for row in self.db.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        )}
        self.assertTrue({"community_reports","admin_audit_log"} <= tables)

    def test_report_enforces_unique_and_status(self):
        self.db.execute(
            "INSERT INTO community_reports (id,reporter_id,post_id,reason) "
            "VALUES ('report-1','member-1','post-1','spam')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO community_reports (id,reporter_id,post_id,reason) "
                "VALUES ('report-2','member-1','post-1','duplicate')"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "UPDATE community_reports SET status='invalid' WHERE id='report-1'"
            )

    def test_reports_cascade_on_user_deletion(self):
        self.db.execute(
            "INSERT INTO community_reports (id,reporter_id,post_id,reason) "
            "VALUES ('report-1','member-1','post-1','spam')"
        )
        self.db.execute("DELETE FROM user WHERE id='member-1'")
        count = self.db.execute("SELECT COUNT(*) FROM community_reports").fetchone()[0]
        self.assertEqual(count,0)

    def test_moderation_and_audit_written_in_one_transaction(self):
        self.db.execute("ALTER TABLE community_posts ADD COLUMN status TEXT DEFAULT 'published'")
        with self.db:
            self.db.execute("UPDATE community_posts SET status='hidden' WHERE id='post-1'")
            self.db.execute(
                "INSERT INTO admin_audit_log(id,actor_id,action,target_id) "
                "SELECT 'audit-1','admin-1','post_hidden','post-1' WHERE changes()>0"
            )
        self.assertEqual(
            self.db.execute("SELECT status FROM community_posts WHERE id='post-1'").fetchone()[0],
            "hidden"
        )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM admin_audit_log").fetchone()[0], 1
        )
        with self.db:
            self.db.execute("UPDATE community_posts SET status='hidden' WHERE id='missing'")
            self.db.execute(
                "INSERT INTO admin_audit_log(id,actor_id,action,target_id) "
                "SELECT 'audit-2','admin-1','post_hidden','missing' WHERE changes()>0"
            )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM admin_audit_log").fetchone()[0], 1
        )

if __name__ == "__main__":
    unittest.main()
