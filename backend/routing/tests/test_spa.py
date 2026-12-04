def test_client_routes_serve_the_app(client, settings, tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html><title>app</title>")
    settings.FRONTEND_DIST = tmp_path
    for url in ("/app", "/pricing", "/method"):
        res = client.get(url)
        assert res.status_code == 200
        assert b"<title>app</title>" in b"".join(res.streaming_content)


def test_api_paths_are_not_swallowed(client):
    assert client.get("/api/nope").status_code == 404
    assert client.get("/api/health").json()["status"] == "ok"


def test_health_reports_token_presence_not_value(client, settings):
    settings.MAPBOX_TOKEN = "pk.secret"
    body = client.get("/api/health").json()
    assert body["mapbox_configured"] is True
    assert "pk.secret" not in str(body)
