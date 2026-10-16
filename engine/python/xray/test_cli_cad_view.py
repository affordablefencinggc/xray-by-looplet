from __future__ import annotations

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from xray.cli import main


class CadViewCliTests(unittest.TestCase):
    def test_read_view_writes_one_bounded_host_result_file(self):
        request = {"dxfBase64": "MAo=", "sha256": "a" * 64}
        response = {
            "schema": "xray.cad-view/v1",
            "sourceSha256": "a" * 64,
            "map": {"pages": [{"page": 1}]},
            "pdfBase64": "JVBERi0=",
            "pdfSha256": "b" * 64,
        }
        with tempfile.TemporaryDirectory() as directory:
            result_path = Path(directory) / "result.json"
            stdin = SimpleNamespace(buffer=io.BytesIO(json.dumps(request).encode()))
            stdout, stderr = io.StringIO(), io.StringIO()
            with patch("sys.stdin", stdin), \
                 patch("xray.cad_view.inspect", return_value=response) as inspect, \
                 contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                code = main(["read-view", "--request-stdin", "--result", str(result_path)])

            self.assertEqual(code, 0)
            self.assertEqual(inspect.call_args.args[0], request)
            self.assertEqual(json.loads(result_path.read_text(encoding="utf-8")), response)
            self.assertEqual(stdout.getvalue(), "")
            self.assertEqual(stderr.getvalue(), "")
            self.assertEqual(list(Path(directory).iterdir()), [result_path])

    def test_read_view_failure_does_not_create_a_partial_result(self):
        request = {"dxfBase64": "MAo=", "sha256": "a" * 64}
        with tempfile.TemporaryDirectory() as directory:
            result_path = Path(directory) / "result.json"
            stdin = SimpleNamespace(buffer=io.BytesIO(json.dumps(request).encode()))
            stderr = io.StringIO()
            with patch("sys.stdin", stdin), \
                 patch("xray.cad_view.inspect", side_effect=ValueError("private path")), \
                 contextlib.redirect_stderr(stderr):
                code = main(["read-view", "--request-stdin", "--result", str(result_path)])

            self.assertEqual(code, 1)
            self.assertFalse(result_path.exists())
            self.assertNotIn("private path", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
