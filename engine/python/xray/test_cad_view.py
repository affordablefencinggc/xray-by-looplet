"""Tests for the cad_view stdin/stdout bridge."""
from __future__ import annotations

import base64
import hashlib
import io
import json
import subprocess
import sys
from pathlib import Path

import ezdxf
import pytest

from xray import cad_view

ENGINE = Path(__file__).resolve().parents[1]


def _dxf_bytes() -> bytes:
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_lwpolyline([(0, 0), (6000, 0), (6000, 4000), (0, 4000)], close=True)
    block = doc.blocks.new("DOOR_900MM")
    block.add_line((0, 0), (900, 0))
    block.add_arc((0, 0), 900, 0, 90)
    msp.add_blockref("DOOR_900MM", (1000, 0))
    stream = io.StringIO()
    doc.write(stream)
    return stream.getvalue().encode("utf-8")


def _request(content: bytes, sha: str | None = None) -> dict:
    return {
        "dxfBase64": base64.b64encode(content).decode("ascii"),
        "sha256": sha or hashlib.sha256(content).hexdigest(),
    }


def test_returns_a_hash_bound_pdf_and_map():
    content = _dxf_bytes()
    result = cad_view.inspect(_request(content))
    assert result["schema"] == cad_view.SCHEMA
    assert result["sourceSha256"] == hashlib.sha256(content).hexdigest()
    pdf = base64.b64decode(result["pdfBase64"])
    assert pdf.startswith(b"%PDF-")
    assert result["pdfSha256"] == hashlib.sha256(pdf).hexdigest()
    assert result["presentationModel"]["schema"] == "xray.presentation-model/v1"
    assert result["presentationModel"]["source"]["sha256"] == result["sourceSha256"]
    assert result["presentationModel"]["presentationOnly"] is True
    page = result["map"]["pages"][0]
    assert page["unit"] == "mm" and page["mmPerPt"] > 0
    assert result["map"]["handles"], "evidence handles must be present"


def test_rejects_a_hash_that_does_not_match_the_bytes():
    with pytest.raises(cad_view.CadViewError, match="hash"):
        cad_view.inspect(_request(_dxf_bytes(), sha="0" * 64))


@pytest.mark.parametrize("bad", [
    {}, {"dxfBase64": "AAAA"}, {"dxfBase64": "AAAA", "sha256": "x", "extra": 1},
    {"dxfBase64": 3, "sha256": "x"},
])
def test_rejects_malformed_requests(bad):
    with pytest.raises(cad_view.CadViewError, match="Invalid"):
        cad_view.inspect(bad)


def test_rejects_bad_base64_and_empty_content():
    with pytest.raises(cad_view.CadViewError, match="decoded"):
        cad_view.inspect({"dxfBase64": "!!notbase64!!", "sha256": "0" * 64})
    with pytest.raises(cad_view.CadViewError, match="empty"):
        cad_view.inspect(_request(b""))


def test_a_non_dxf_file_gives_a_safe_message_not_a_traceback():
    junk = b"this is not a drawing at all\n" * 20
    with pytest.raises(cad_view.CadViewError) as error:
        cad_view.inspect(_request(junk))
    assert "Traceback" not in str(error.value)
    assert "DXF" in str(error.value)


def test_an_empty_drawing_says_so():
    doc = ezdxf.new("R2018")
    stream = io.StringIO()
    doc.write(stream)
    with pytest.raises(cad_view.CadViewError, match="no geometry"):
        cad_view.inspect(_request(stream.getvalue().encode()))


def test_module_entry_point_speaks_json_over_stdio():
    content = _dxf_bytes()
    env = {"PYTHONPATH": str(ENGINE), "PYTHONDONTWRITEBYTECODE": "1"}
    ok = subprocess.run(
        [sys.executable, "-m", "xray.cad_view"], input=json.dumps(_request(content)).encode(),
        capture_output=True, env={**__import__("os").environ, **env}, timeout=60)
    assert ok.returncode == 0, ok.stderr.decode()[-300:]
    assert json.loads(ok.stdout)["schema"] == cad_view.SCHEMA

    bad = subprocess.run(
        [sys.executable, "-m", "xray.cad_view"], input=b"not json",
        capture_output=True, env={**__import__("os").environ, **env}, timeout=60)
    assert bad.returncode == 1
    assert json.loads(bad.stdout) == {"error": "Invalid CAD view request."}


def test_returns_the_native_takeoff_beside_the_sheet():
    result = cad_view.inspect(_request(_dxf_bytes()))
    assert result["takeoffError"] is None
    takeoff = result["takeoff"]
    items = {q["item"]: q for q in takeoff["quantities"]}
    assert items["DOOR_900MM"]["qty"] == 1 and items["DOOR_900MM"]["unit"] == "ea"
    assert items["DOOR_900MM"]["tier"] in ("reconciled", "single-source", "needs-human")
    # evidence is an entity handle that the sheet map resolves to a box
    evidence = items["DOOR_900MM"]["evidence"]
    assert evidence and all(h.split("/")[0] in result["map"]["handles"] for h in evidence)
    model = result["presentationModel"]
    assert model["byType"] == {"DOOR_900MM": 1}
    assert model["objects"][0]["heightTier"] == "needs-human"
    assert model["objects"][0]["source"]["id"] == model["objects"][0]["nodeId"]
    assert model["roundtrip"]["ok"] is True


def test_takeoff_never_leaks_the_temporary_path():
    result = cad_view.inspect(_request(_dxf_bytes()))
    document = result["takeoff"]["document"]
    assert document["path"] == "source.dxf"
    assert "xray-cadview-" not in json.dumps(document)
    assert result["presentationModel"]["source"]["name"] == "source.dxf"
    assert "xray-cadview-" not in json.dumps(result["presentationModel"])


def test_the_sheet_survives_a_takeoff_failure(monkeypatch):
    from xray import engine

    def boom(*_args, **_kwargs):
        raise RuntimeError("secret internal path exploded")

    monkeypatch.setattr(engine, "run", boom)
    result = cad_view.inspect(_request(_dxf_bytes()))
    assert result["takeoff"] is None
    assert result["takeoffError"] == "The engine could not read quantities from this drawing."
    assert result["presentationModel"] is None
    assert result["presentationModelError"] == "The presentation model could not be created."
    assert "secret" not in json.dumps(result)
    assert base64.b64decode(result["pdfBase64"]).startswith(b"%PDF-")


def test_presentation_model_failure_does_not_hide_sheet_or_takeoff(monkeypatch):
    from xray import presentation_model

    monkeypatch.setattr(
        presentation_model,
        "build_presentation_model",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(RuntimeError("private details")),
    )
    result = cad_view.inspect(_request(_dxf_bytes()))
    assert result["takeoff"] is not None
    assert result["takeoffError"] is None
    assert result["presentationModel"] is None
    assert result["presentationModelError"] == "The source-linked presentation model could not be created."
    assert "private details" not in json.dumps(result)


def test_response_is_deterministic():
    content = _dxf_bytes()
    assert cad_view.inspect(_request(content)) == cad_view.inspect(_request(content))
