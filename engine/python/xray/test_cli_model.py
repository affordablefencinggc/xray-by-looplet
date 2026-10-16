from __future__ import annotations

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import ezdxf

from xray.cli import main


class ModelCliTests(unittest.TestCase):
    def setUp(self):
        self.takeoff = {
            "engine": {"name": "xray-by-looplet", "version": "0.1.0"},
            "document": {
                "path": "drawing.dxf",
                "sha256": "b" * 64,
                "pages": [],
                "units": {"resolved": "mm"},
            },
            "entities": [],
            "checks": [],
            "quantities": [],
            "review": [],
            "symbols": [{
                "id": "door-1",
                "blockName": "DOOR",
                "trade": "openings",
                "layer": "DOORS",
                "x": 10,
                "y": 20,
                "path": ["door-1"],
                "attribs": {"mark": "D1"},
            }],
        }

    def test_model_flag_writes_separate_source_linked_output(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "drawing.dxf"
            source.write_bytes(b"fixture")
            out = io.StringIO()
            with patch("xray.engine.run", return_value=self.takeoff), \
                 patch("xray.advisor.assess_input", return_value={
                     "grade": "A", "verdict": "ready", "guidance": "review source"
                 }), \
                 contextlib.redirect_stdout(out):
                code = main(["run", str(source), "--model", "--model-height", "3000"])

            self.assertEqual(code, 0)
            model_path = Path(directory) / "drawing.model.json"
            model = json.loads(model_path.read_text(encoding="utf-8"))
            self.assertEqual(model["source"]["sha256"], "b" * 64)
            self.assertEqual(model["objects"][0]["nodeId"], "door-1")
            self.assertTrue(model["presentationOnly"])
            self.assertEqual(model["heightBasis"], "assumed")
            self.assertEqual(model["objects"][0]["heightTier"], "needs-human")
            self.assertTrue(model["roundtrip"]["ok"])
            self.assertTrue(Path(directory, "drawing.xray.json").is_file())
            self.assertIn(str(model_path), out.getvalue())
            self.assertFalse(model_path.with_name(model_path.name + ".tmp").exists())

    def test_real_dxf_symbols_produce_a_document_specific_model(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "native-plan.dxf"
            document = ezdxf.new("R2018")
            document.units = ezdxf.units.MM
            column = document.blocks.new("COLUMN")
            column.add_line((0, 0), (150, 150))
            document.modelspace().add_blockref("COLUMN", (1250, 2100))
            document.saveas(source)
            out = io.StringIO()

            with contextlib.redirect_stdout(out):
                code = main(["run", str(source), "--model"])

            self.assertEqual(code, 0)
            takeoff = json.loads(source.with_name("native-plan.xray.json").read_text())
            model = json.loads(source.with_name("native-plan.model.json").read_text())
            self.assertEqual(model["source"]["sha256"], takeoff["document"]["sha256"])
            self.assertEqual(model["source"]["name"], takeoff["document"]["path"])
            self.assertEqual(model["byType"], {"COLUMN": 1})
            self.assertEqual(model["objects"][0]["source"]["layer"], "0")
            self.assertTrue(model["roundtrip"]["ok"])
            self.assertIn("display assumption", model["heightNote"])

    def test_model_height_requires_model_flag(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "drawing.dxf"
            source.write_bytes(b"fixture")
            error = io.StringIO()
            with contextlib.redirect_stderr(error), self.assertRaises(SystemExit) as raised:
                main(["run", str(source), "--model-height", "3000"])

            self.assertEqual(raised.exception.code, 2)
            self.assertIn("Invalid command or arguments", error.getvalue())
            self.assertNotIn(str(source), error.getvalue())

    def test_failed_optional_model_removes_stale_output_and_keeps_takeoff(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "drawing.dxf"
            source.write_bytes(b"fixture")
            stale_model = source.with_name("drawing.model.json")
            stale_model.write_text('{"source":"another drawing"}', encoding="utf-8")
            out = io.StringIO()

            with patch("xray.engine.run", return_value=self.takeoff), \
                 patch("xray.advisor.assess_input", return_value={
                     "grade": "A", "verdict": "ready", "guidance": "review source"
                 }), \
                 patch("xray.presentation_model.build_presentation_model",
                       side_effect=ValueError("private source details")), \
                 contextlib.redirect_stdout(out):
                code = main(["run", str(source), "--model"])

            self.assertEqual(code, 0)
            self.assertTrue(source.with_name("drawing.xray.json").is_file())
            self.assertFalse(stale_model.exists())
            self.assertIn("presentation model skipped (ValueError)", out.getvalue())
            self.assertNotIn("private source details", out.getvalue())

    def test_model_rejects_non_finite_heights_before_reading_source(self):
        error = io.StringIO()
        with contextlib.redirect_stderr(error), self.assertRaises(SystemExit) as raised:
            main(["run", "private-path.dxf", "--model", "--model-height", "nan"])

        self.assertEqual(raised.exception.code, 2)
        self.assertIn("Invalid command or arguments", error.getvalue())
        self.assertNotIn("private-path", error.getvalue())


if __name__ == "__main__":
    unittest.main()
