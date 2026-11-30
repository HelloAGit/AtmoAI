import pytest
import uuid
import api.security as security


@pytest.fixture
def signed_in(monkeypatch):
    """Mock only token verification; real analysis and request validation run."""
    uid = uuid.uuid4().hex
    monkeypatch.setattr(security, "verify_identity", lambda token: {"uid": uid, "aud": "atmo-ai"})
    return {"Authorization": "Bearer test-token"}
