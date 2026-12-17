"""Auth flow tests for the NetVision console backend: login, session, sign-out.

Runs against webui/app.py with FastAPI's TestClient. The app's startup event
(simulator + Prometheus bridge threads) is deliberately not triggered, so no
network calls or background threads are involved.
"""
import importlib.util
import os
import sys

import pytest
from fastapi.testclient import TestClient

WEBUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "webui")


def _load_console():
    """Load webui/app.py under its own module name, with webui/ first on the
    path so its `simulator` import is the console engine and not the
    collector module of the same name. Leaves sys.modules as it found it."""
    saved = sys.modules.pop("simulator", None)
    sys.path.insert(0, WEBUI)
    try:
        spec = importlib.util.spec_from_file_location(
            "netvision_webui_app", os.path.join(WEBUI, "app.py"))
        module = importlib.util.module_from_spec(spec)
        sys.modules["netvision_webui_app"] = module
        spec.loader.exec_module(module)
        return module
    finally:
        sys.path.remove(WEBUI)
        sys.modules.pop("simulator", None)
        if saved is not None:
            sys.modules["simulator"] = saved


webapp = _load_console()


@pytest.fixture()
def client():
    return TestClient(webapp.app)


def test_login_sets_session_and_me_reports_role(client):
    r = client.post("/api/login",
                    json={"username": "admin", "password": "netvision"})
    assert r.status_code == 200
    assert r.json()["role"] == "admin"
    assert "nv_token" in r.cookies
    me = client.get("/api/me")
    assert me.status_code == 200
    assert me.json() == {"username": "admin", "role": "admin"}


def test_login_rejects_bad_password(client):
    r = client.post("/api/login",
                    json={"username": "admin", "password": "wrong"})
    assert r.status_code == 401
    assert "nv_token" not in r.cookies
    assert client.get("/api/me").status_code == 401


def test_protected_endpoints_need_a_session(client):
    for path in ("/api/me", "/api/overview", "/api/alerts"):
        assert client.get(path).status_code == 401


def test_console_redirects_to_login_without_session(client):
    r = client.get("/", follow_redirects=False)
    assert r.status_code == 307
    assert r.headers["location"] == "/login"


def test_logout_clears_cookie_and_ends_session_server_side(client):
    assert client.post("/api/login",
                       json={"username": "viewer",
                             "password": "netvision"}).status_code == 200
    token = client.cookies.get("nv_token")
    assert client.get("/api/me").status_code == 200

    r = client.post("/api/logout")
    assert r.status_code == 200
    assert "nv_token" not in client.cookies
    assert client.get("/api/me").status_code == 401

    # the token captured before sign-out must be dead, not just forgotten
    replay = TestClient(webapp.app)
    replay.cookies.set("nv_token", token)
    assert replay.get("/api/me").status_code == 401


def test_each_login_gets_its_own_token():
    laptop = TestClient(webapp.app)
    phone = TestClient(webapp.app)
    a = laptop.post("/api/login",
                    json={"username": "viewer", "password": "netvision"})
    b = phone.post("/api/login",
                   json={"username": "viewer", "password": "netvision"})
    assert a.cookies["nv_token"] != b.cookies["nv_token"]
    assert laptop.get("/api/me").status_code == 200
    assert phone.get("/api/me").status_code == 200

    # signing one session out leaves the other session working
    laptop.post("/api/logout")
    assert laptop.get("/api/me").status_code == 401
    assert phone.get("/api/me").status_code == 200


def test_viewer_is_read_only(client):
    client.post("/api/login",
                json={"username": "viewer", "password": "netvision"})
    r = client.post("/api/alerts/1/ack")
    assert r.status_code == 403
