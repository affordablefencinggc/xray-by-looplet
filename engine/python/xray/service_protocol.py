"""One request on stdin, one JSON response. No filenames or network calls."""
import base64
import hashlib
import json
import sys

from .services import build, decode

MAX_BODY = 8 * 1024 * 1024
MAX_OUTPUT = 24 * 1024 * 1024


def _canonical(record):
    return json.dumps(record, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("ascii")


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


if __name__ == "__main__":
    sys.stdout.buffer.write(respond(sys.stdin.buffer.read(MAX_BODY + 1)))
