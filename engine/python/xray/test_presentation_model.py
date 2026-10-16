from __future__ import annotations

import copy
import unittest

from xray.presentation_model import MODEL_SCHEMA, build_presentation_model


class PresentationModelTests(unittest.TestCase):
    def setUp(self):
        self.takeoff = {
            "engine": {"name": "xray-by-looplet", "version": "0.1.0"},
            "document": {
                "path": "fixture.dxf",
                "sha256": "a" * 64,
                "units": {"resolved": "mm"},
            },
            "symbols": [{
                "id": "member-1",
                "blockName": "COLUMN",
                "trade": "structural",
                "layer": "COLUMNS",
                "x": 1000.0,
                "y": 2000.0,
                "path": ["member-1"],
                "attribs": {"mark": "C1"},
            }],
        }

    def test_keeps_source_identity_and_explicit_height(self):
        model = build_presentation_model(self.takeoff, heights={"COLUMN": 3000})

        self.assertEqual(model["schema"], MODEL_SCHEMA)
        self.assertTrue(model["presentationOnly"])
        self.assertEqual(model["source"]["sha256"], "a" * 64)
        self.assertEqual(model["source"]["units"], "mm")
        self.assertEqual(model["heightBasis"], "given")
        self.assertTrue(model["roundtrip"]["ok"])
        self.assertEqual(model["objects"][0]["nodeId"], "member-1")
        self.assertEqual(model["objects"][0]["source"]["layer"], "COLUMNS")
        self.assertEqual(model["objects"][0]["source"]["attributes"]["mark"], "C1")
        self.assertEqual(model["byType"], {"COLUMN": 1})

    def test_default_heights_are_marked_as_display_assumptions(self):
        before = copy.deepcopy(self.takeoff)
        model = build_presentation_model(self.takeoff)

        self.assertEqual(model["heightBasis"], "assumed")
        self.assertEqual(model["objects"][0]["heightTier"], "needs-human")
        self.assertEqual(self.takeoff, before)

    def test_empty_source_produces_an_empty_model_without_fabrication(self):
        takeoff = {**self.takeoff, "symbols": []}
        model = build_presentation_model(takeoff)

        self.assertEqual(model["objects"], [])
        self.assertEqual(model["byType"], {})
        self.assertTrue(model["roundtrip"]["ok"])
        self.assertEqual(model["bounds"], {"min": [0.0, 0.0, 0.0], "max": [0.0, 0.0, 0.0]})

    def test_rejects_invalid_heights_and_unbounded_source_geometry(self):
        for height in (0, -1, float("inf"), float("nan"), True, 1e13):
            with self.subTest(height=height):
                with self.assertRaises(ValueError):
                    build_presentation_model(self.takeoff, default_height=height)

        takeoff = copy.deepcopy(self.takeoff)
        takeoff["symbols"][0]["x"] = float("nan")
        with self.assertRaises(ValueError):
            build_presentation_model(takeoff)

    def test_rejects_duplicate_source_ids_instead_of_ambiguous_picking(self):
        takeoff = copy.deepcopy(self.takeoff)
        takeoff["symbols"].append({**takeoff["symbols"][0], "blockName": "BEAM"})

        with self.assertRaisesRegex(ValueError, "repeats a source symbol id"):
            build_presentation_model(takeoff)


if __name__ == "__main__":
    unittest.main()
