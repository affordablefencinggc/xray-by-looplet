"""One request on stdin, one JSON response. No filenames or network calls."""
import base64
import hashlib
import json
import sys

from .service_batch import REPORT as BATCH_REPORT, build_batch
from .services import build, decode

MAX_BODY = 8 * 1024 * 1024
MAX_OUTPUT = 24 * 1024 * 1024


def _canonical(record):
    return json.dumps(record, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("ascii")


def _batch_error(code, message):
    return _canonical({"ok": False, "error": {"code": code, "message": message[:240]}})


def respond(raw):
    try:
        if len(raw) > MAX_BODY:
            raise ValueError("Coordination input exceeds 8 MiB.")
        value = decode(raw)
        if not isinstance(value, dict) or set(value) not in ({"request"}, {"request", "design"}):
            raise ValueError("Expected a service request and optional X-Ray design.")
        spec, design = value["request"], value.get("design")
        if "design" in value and not isinstance(design, dict):
            raise ValueError("Invalid design data.")
        spec_bytes = _canonical(spec)
        if len(spec_bytes) > 256 * 1024:
            raise ValueError("Service request exceeds 256 KiB.")
        report, files = build(spec, design, hashlib.sha256(spec_bytes).hexdigest(),
                              hashlib.sha256(_canonical(design)).hexdigest() if design is not None else None,
                              "canonical-json-sorted-ascii")
        result = _canonical(dict(report=report, files={
            name: base64.b64encode(data).decode("ascii") for name, data in files.items()
        }))
        if len(result) > MAX_OUTPUT:
            raise ValueError("Split the routing zone to reduce output size.")
        return result
    except (UnicodeError, json.JSONDecodeError, RecursionError, OverflowError):
        return _canonical({"error": "Invalid service request encoding or structure."})
    except ValueError as exc:
        return _canonical({"error": str(exc)[:240]})


def respond_batch(raw, max_output=MAX_OUTPUT):
    try:
        if not isinstance(raw, (bytes, bytearray)):
            return _batch_error("invalid-request", "Coordination batch input must be UTF-8 JSON bytes.")
        if len(raw) > MAX_BODY:
            return _batch_error("input-too-large", "Coordination batch input exceeds 8 MiB.")
        value = decode(bytes(raw))
        if not isinstance(value, dict) or not value.keys() <= {"project", "design", "previous"} or "project" not in value:
            return _batch_error("invalid-request", "Expected a batch project and optional design or previous report.")
        project, design, previous = value["project"], value.get("design"), value.get("previous")
        if not isinstance(project, dict):
            return _batch_error("invalid-request", "Invalid batch project structure.")
        if design is not None and not isinstance(design, dict):
            return _batch_error("invalid-request", "Invalid design data.")
        if previous is not None and not isinstance(previous, dict):
            return _batch_error("invalid-request", "Invalid previous batch report.")
        report, files = build_batch(project, design, previous)
        result = _canonical({
            "ok": True,
            "schema": BATCH_REPORT,
            "report": report,
            "files": {
                name: base64.b64encode(data).decode("ascii")
                for name, data in files.items()
            },
        })
        if len(result) > max_output:
            limit_mib = max(1, max_output // (1024 * 1024))
            return _batch_error("output-too-large", f"Batch output exceeds {limit_mib} MiB. Split the project.")
        return result
    except (UnicodeError, json.JSONDecodeError):
        return _batch_error("invalid-json", "Invalid service batch encoding or structure.")
    except (KeyError, TypeError, AttributeError, RecursionError, OverflowError):
        return _batch_error("invalid-request", "Invalid service batch encoding or structure.")
    except ValueError as exc:
        message = str(exc)
        code = "output-too-large" if "exceeds 128 MiB" in message else "invalid-request"
        return _batch_error(code, message)


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if args == ["--batch"]:
        sys.stdout.buffer.write(respond_batch(sys.stdin.buffer.read(MAX_BODY + 1)))
        return 0
    if args:
        sys.stdout.buffer.write(_batch_error("invalid-arguments", "Invalid service protocol arguments."))
        return 2
    sys.stdout.buffer.write(respond(sys.stdin.buffer.read(MAX_BODY + 1)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
