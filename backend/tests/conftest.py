"""Shared pytest fixtures isolating backend tests onto a temporary SQLite database."""

import pytest
from sqlalchemy.orm import sessionmaker

from backend.app.database.connection import create_db_engine, get_db, init_db
from backend.app.main import app


@pytest.fixture(autouse=True)
def isolated_test_db(tmp_path):
    db_path = tmp_path / "test_quantlab.db"
    test_engine = create_db_engine(f"sqlite:///{db_path}")
    init_db(test_engine)
    TestSession = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )

    def _override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    try:
        yield
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()
