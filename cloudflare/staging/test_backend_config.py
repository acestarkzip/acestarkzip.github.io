import unittest
from pathlib import Path
from prepare_backend import config

ROOT = Path(__file__).resolve().parent

class StagingConfigTests(unittest.TestCase):
    def test_reject_known_ids(self):
        for value in (
            "c980888d-62d1-4e9c-9bc2-fb2ba1901885",
            "e6a4b1f4-e31d-4ff9-bdd8-1816d24de3ca",
            "3693f2cc-0c18-49bd-8133-16cb07d651cf",
        ):
            with self.assertRaises(ValueError):
                config(value)
    def test_private_config(self):
        c = config("11111111-2222-4333-8444-555555555555")
        self.assertIn('workers_dev = false', c)
        self.assertIn('preview_urls = false', c)
        self.assertIn('database_name = "sssrobotics-staging-members"', c)
        self.assertNotIn("[[routes]]", c)
        self.assertNotIn("ANALYTICS_DB", c)
    def test_no_production_mail_url(self):
        c = (ROOT / "member-api.js").read_text()
        self.assertNotIn("api.resend.com", c)
        self.assertNotIn("https://www.sssrobotics.com", c)
        self.assertIn("const mailEnabled = env.MOCK_EMAIL_ENABLED === true", c)
        self.assertIn("const googleEnabled = false", c)
    def test_gateway_auth_precedes_forwarding(self):
        c = (ROOT / "remote-worker.js").read_text()
        self.assertLess(c.index("await jwtVerify"), c.index("env.MEMBER_AUTH.fetch"))

if __name__ == "__main__":
    unittest.main()
