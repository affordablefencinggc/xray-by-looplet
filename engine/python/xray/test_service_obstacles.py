"""Conservative service obstacles for authored XYZ-mm geometry."""
import copy
import unittest

from xray.services import _design_boxes, coordinate


def design(**parts):
    return dict(schema="xray.architect/v1", units="mm", id="room", revision=1,
                levels=[dict(id="G", elevation=0)], **parts)


def wall(name, a, b):
    return dict(id=name, levelId="G", a=a, b=b, layers=[dict(thickness=200)], height=2700)


def blocked_at(model, start, end):
    spec = dict(schema="xray.services/v1", units="mm", bounds=[[-4000, -4000, 0], [4000, 4000, 3000]],
                clearance=10, obstacles=[], design=dict(id="room", revision=1),
                services=[dict(id="P", trade="plumbing", size=[10, 10, 10], start=start, end=end)])
    report, _ = coordinate(spec, model)
    return report["services"][0].get("terminalBlockers", [])


class ServiceObstacleTests(unittest.TestCase):
    def test_round_column_covers_both_viewer_circle_and_ifc_ellipse(self):
        column = dict(id="C", levelId="G", shape="round", center=[2000, 2000],
                      widthMm=600, depthMm=100, heightMm=2400)
        model = design(columns=[column])
        self.assertEqual(blocked_at(model, [2000, 2200, 1200], [2500, 2200, 1200]), ["XR-1"])
        column["depthMm"] = 900
        self.assertEqual(next(_design_boxes(model))["box"], ((1700, 1550, 0), (2300, 2450, 2400)))
        column.update(shape="steel-uc", depthMm=100)
        self.assertEqual(next(_design_boxes(model))["box"], ((1700, 1950, 0), (2300, 2050, 2400)))

    def test_rotated_right_angle_mitre_is_covered_for_either_wall_direction(self):
        for reverse_a in (False, True):
            for reverse_b in (False, True):
                a, b = [[2000, 2000], [0, 0]], [[0, 0], [2000, -2000]]
                model = design(walls=[wall("A", *(a[::-1] if reverse_a else a)),
                                      wall("B", *(b[::-1] if reverse_b else b))])
                before = copy.deepcopy(model)
                self.assertEqual(blocked_at(model, [-125, 0, 1200], [-125, 200, 1200]), ["XR-1", "XR-2"])
                self.assertEqual([item["box"][0][0] for item in _design_boxes(model)], [-142, -142])
                self.assertEqual(model, before)

    def test_mitres_do_not_cross_levels_and_inner_layers_survive_outer_mitre_limit(self):
        a = wall("A", [0, 0], [2000, 100])
        b = wall("B", [0, 0], [2000, -100])
        a["layers"] = [dict(thickness=150), dict(thickness=50)]
        model = design(walls=[a, b])
        # Outer 100 mm offset would exceed 8 times wall width. A 50 mm offset still mitres.
        self.assertLessEqual(next(_design_boxes(model))["box"][0][0], -1000)
        b["levelId"] = "U"
        model["levels"].append(dict(id="U", elevation=3000))
        self.assertEqual(next(_design_boxes(model))["box"][0][0], -100)

    def test_diagonal_beam_covers_both_vertical_conventions_and_rejects_extra_transforms(self):
        beam = dict(id="B", levelId="G", a=[1000, 500], b=[0, -500], widthMm=100,
                    depthMm=250, elevationMm=2100)
        model = design(beams=[beam])
        self.assertEqual(next(_design_boxes(model))["box"], ((-50, -550, 1850), (1050, 550, 2350)))
        beam["transform"] = [0, 1, -1, 0, 100, 100]
        with self.assertRaisesRegex(ValueError, "transform"):
            list(_design_boxes(model))
