"""Isolate persistence before any test imports the game or the catalog."""

import tempfile, os, uuid
from sqlalchemy.engine import make_url

temp = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = os.getenv("TEST_DB", "sqlite:///" + temp.name + "/unit.db")
os.environ.update(
    JWT_SECRET="test-only-" + uuid.uuid4().hex,
    PUBLIC_ORIGIN="http://testserver",
    SECURE_COOKIE="false",
)

from backend import db

# Fail before running a single test if another importer captured a different URL.
expected = make_url(
    os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+psycopg://", 1)
)
assert db.engine.url == expected, (
    "The test engine did not bind to the isolated database"
)


def pytest_report_header(config):
    return "Combat tests using " + db.engine.dialect.name
