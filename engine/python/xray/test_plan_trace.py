"""Independent regression tests for the automatic PDF plan linework tracer.

These exercise the geometry heuristics directly on synthetic page data (no PDF
needed) plus one real end-to-end run through pikepdf, so a failure names the
rule that broke rather than only "the extraction changed".
"""
import contextlib
import hashlib
import io
import json
import math
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import pikepdf

from xray.plan_trace import (
    COLLINEAR_TOL_MM, OPENING_MIN_MM, PlanTraceError, WALL_MAX_MM, WALL_MIN_MM,
    band_region, build_scene, build_scene_straightened, other_angles, stack_scenes, with_angled_walls, build_scene_with_stroked_walls, classify_openings, dominant_tilt, door_arcs, jamb_pieces, drop_regular_arrays, second_chance_wall_bands, export_wireframe, main, merge_bands, merge_gaps,
    glazing_windows, open_wall_bands, plan_region, rectangles, rectangles_with_paint,
    rule_confirmed_window_openings, stroked_wall_runs, subpaths,
    symbol_rectangles, trace_plan, traced_openings, validate_trace_scene, wall_bands,
    within_region)
from xray.dimension_strings import check_dimensions
from xray.opening_tags import shorthand_tags_from_lines, tags_from_lines, tags_from_marks
from xray.source_building import BuildingError


def rect_path(x0, y0, x1, y1):
    return [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']]


def page_with(paths, width=1191.0, height=842.0, number=1, paint=None):
    """A synthetic page. `paint` optionally gives one record per path, e.g.
    [{'fill': True, 'fillColor': [0, 0, 0, 255]}, {'fill': False, 'stroke': True}],
    which is how a page that declares paint is distinguished from one that does
    not (paint=None), the way a real extraction distinguishes them."""
    records = []
    for index, commands in enumerate(paths):
        record = {'commands': commands}
        if paint is not None:
            record.update(paint[index])
        records.append(record)
    return {'page': number, 'widthPt': width, 'heightPt': height, 'paths': records}


def extracted_for(page):
    return {'source': {'name': 'synthetic.pdf', 'sha256': 'a' * 64, 'pageCount': 1},
            'pages': [page]}


class SubpathTests(unittest.TestCase):
    def test_move_line_close_curve_and_open_tail_are_separated(self):
        page = page_with([[
            ['M', 0, 0], ['L', 10, 0], ['L', 10, 10], ['Z'],
            ['M', 50, 50], ['C', 60, 60, 70, 70, 80, 80], ['L', 90, 80],
        ]])
        paths, curves = subpaths(page)
        self.assertEqual(curves, 1)
        self.assertEqual(len(paths), 2)
        self.assertTrue(paths[0]['closed'])
        self.assertFalse(paths[1]['closed'])
        # The curve endpoint is carried forward so the following line attaches.
        self.assertEqual(paths[1]['points'][-1], (90.0, 80.0))

    def test_unknown_command_is_rejected(self):
        with self.assertRaisesRegex(PlanTraceError, 'Unknown path command'):
            subpaths(page_with([[['M', 0, 0], ['Q', 1, 1]]]))

    def test_non_finite_coordinate_is_rejected(self):
        with self.assertRaisesRegex(PlanTraceError, 'supported range'):
            subpaths(page_with([[['M', 0, 0], ['L', float('nan'), 1]]]))


class RectangleTests(unittest.TestCase):
    def test_axis_aligned_quad_is_accepted_and_bounds_are_normalised(self):
        rects, stats = rectangles(page_with([rect_path(100, 300, 1100, 200)]))
        self.assertEqual(rects, [(100.0, 200.0, 1100.0, 300.0)])
        self.assertEqual(stats['notQuad'], 0)
        self.assertEqual(stats['notAxisAligned'], 0)

    def test_l_shape_is_decomposed_exactly_rather_than_bounded(self):
        # An L is two rectangles, not its bounding box: the strips must tile the
        # L exactly (area 7500, not the 10000 a bounding box would claim) and no
        # strip may span the missing quadrant.
        l_shape = [['M', 0, 0], ['L', 100, 0], ['L', 100, 50], ['L', 50, 50],
                   ['L', 50, 100], ['L', 0, 100], ['Z']]
        rects, stats = rectangles(page_with([l_shape]))
        self.assertEqual(stats['polygons'], 1)
        self.assertEqual(stats['notQuad'], 0)
        area = sum((x1 - x0) * (y1 - y0) for x0, y0, x1, y1 in rects)
        self.assertAlmostEqual(area, 7500.0)
        for x0, y0, x1, y1 in rects:
            self.assertFalse(x1 > 50 and y1 > 50, (x0, y0, x1, y1))

    def test_diagonal_quad_is_rejected(self):
        diamond = [['M', 0, 50], ['L', 50, 0], ['L', 100, 50], ['L', 50, 100], ['Z']]
        rects, stats = rectangles(page_with([diamond]))
        self.assertEqual(rects, [])
        self.assertEqual(stats['notAxisAligned'], 1)

    def test_open_subpath_is_never_a_wall_band(self):
        rects, stats = rectangles(page_with([rect_path(0, 0, 100, 100)[:-1]]))
        self.assertEqual(rects, [])
        self.assertEqual(stats['notClosed'], 1)


class WallBandTests(unittest.TestCase):
    def test_thickness_and_length_are_measured_in_millimetres(self):
        # 1000 pt x 100 pt at 1 mm/pt is a 1 m long, 100 mm thick wall.
        bands, stats = wall_bands(page_with([rect_path(100, 200, 1100, 300)]), 1.0)
        self.assertEqual(len(bands), 1)
        band = bands[0]
        self.assertEqual(band['axis'], 'h')
        self.assertAlmostEqual(band['thicknessMm'], 100.0)
        self.assertAlmostEqual(band['lengthMm'], 1000.0)
        self.assertAlmostEqual(band['perp'], 250.0)
        self.assertEqual(stats['tooThin'] + stats['tooThick'] + stats['tooShort'], 0)

    def test_thin_thick_and_short_rectangles_are_excluded(self):
        thin = rect_path(100, 200, 1100, 200 + (WALL_MIN_MM - 1))
        thick = rect_path(100, 400, 1100, 400 + (WALL_MAX_MM + 1))
        short = rect_path(100, 600, 400, 700)
        bands, stats = wall_bands(page_with([thin, thick, short]), 1.0)
        self.assertEqual(bands, [])
        self.assertEqual((stats['tooThin'], stats['tooThick'], stats['tooShort']), (1, 1, 1))

    def test_vertical_band_reports_vertical_axis(self):
        bands, _ = wall_bands(page_with([rect_path(100, 200, 200, 1200)]), 1.0)
        self.assertEqual(len(bands), 1)
        self.assertEqual(bands[0]['axis'], 'v')

    def test_unusable_calibration_is_rejected(self):
        for bad in (0, -1, 5000):
            with self.subTest(mm_per_pt=bad), self.assertRaisesRegex(PlanTraceError, 'calibration'):
                wall_bands(page_with([rect_path(0, 0, 100, 50)]), bad)


class MergeAndOpeningTests(unittest.TestCase):
    def test_overlapping_collinear_bands_merge_into_one_run(self):
        bands, _ = wall_bands(page_with([rect_path(100, 200, 600, 300),
                                         rect_path(400, 200, 1000, 300)]), 1.0)
        merged = merge_bands(bands, 1.0)
        self.assertEqual(len(merged), 1)
        self.assertAlmostEqual(merged[0]['a'], 100.0)
        self.assertAlmostEqual(merged[0]['b'], 1000.0)
        self.assertAlmostEqual(merged[0]['lengthMm'], 900.0)

    def test_parallel_bands_beyond_the_tolerance_stay_separate(self):
        offset = COLLINEAR_TOL_MM + 50
        bands, _ = wall_bands(page_with([rect_path(100, 200, 600, 300),
                                         rect_path(100, 200 + offset, 600, 300 + offset)]), 1.0)
        self.assertEqual(len(merge_bands(bands, 1.0)), 2)

    def test_collinear_gap_in_the_opening_band_is_reported(self):
        bands, _ = wall_bands(page_with([rect_path(100, 200, 600, 300),
                                         rect_path(1600, 200, 2600, 300)]), 1.0)
        openings = traced_openings(merge_bands(bands, 1.0), 1.0)
        self.assertEqual(len(openings), 1)
        self.assertAlmostEqual(openings[0]['widthMm'], 1000.0)
        self.assertEqual(openings[0]['axis'], 'h')

    def test_gap_below_the_opening_band_is_not_reported(self):
        gap = OPENING_MIN_MM - 100
        bands, _ = wall_bands(page_with([rect_path(100, 200, 600, 300),
                                         rect_path(600 + gap, 200, 1600 + gap, 300)]), 1.0)
        self.assertEqual(traced_openings(merge_bands(bands, 1.0), 1.0), [])

    def test_short_wall_gap_requires_two_interior_paired_window_tracks(self):
        page = page_with(
            [rect_path(0, 0, 200, 100), rect_path(800, 0, 1200, 100),
             [['M', 200, 20], ['L', 800, 20]],
             [['M', 200, 40], ['L', 800, 40]]],
            width=1200, height=200,
            paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]},
                   {'fill': True, 'fillColor': [0, 0, 0, 255]},
                   {'fill': False, 'stroke': True},
                   {'fill': False, 'stroke': True}])
        paired = [
            {'axis': 'h', 'perp': 20, 'a': 200, 'b': 800,
             'thicknessMm': 100, 'lengthMm': 600},
            {'axis': 'h', 'perp': 40, 'a': 200, 'b': 800,
             'thicknessMm': 100, 'lengthMm': 600},
        ]
        openings = rule_confirmed_window_openings(page, 1.0, paired)
        self.assertEqual(len(openings), 1)
        self.assertEqual(openings[0]['widthMm'], 600)
        self.assertEqual(openings[0]['windowRules'], 2)

        # One long parallel stroke and a paired track alone are insufficient;
        # linework such as a dimension edge cannot conjure an opening.
        single_track = rule_confirmed_window_openings(page_with(
            [rect_path(0, 0, 200, 100), rect_path(800, 0, 1200, 100),
             [['M', 200, 20], ['L', 800, 20]]],
            width=1200, height=200,
            paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]},
                   {'fill': True, 'fillColor': [0, 0, 0, 255]},
                   {'fill': False, 'stroke': True}]), 1.0, paired[:1], None)
        self.assertEqual(single_track, [])


class SceneTests(unittest.TestCase):
    def scene_for(self, commands, mm_per_pt=1.0, **kwargs):
        return build_scene(extracted_for(page_with(commands)), 1, mm_per_pt, **kwargs)

    def test_walls_and_openings_become_validated_meshes(self):
        scene = self.scene_for([rect_path(100, 200, 600, 300),
                                rect_path(1600, 200, 2100, 300)])
        self.assertTrue(validate_trace_scene(scene))
        self.assertEqual(scene['schema'], 'xray.source-building/v1')
        self.assertEqual(scene['units'], 'm')
        self.assertEqual(scene['summary']['wallRuns'], 2)
        self.assertEqual(scene['summary']['openings'], 1)
        # building_svg.included() switches on 'level' for the storey views, so the
        # exporter needs it on every object.
        self.assertTrue(all(o['level'] == 'ground' for o in scene['objects']))
        walls = [o for o in scene['objects'] if o['category'] == 'wall']
        self.assertEqual(len(walls), 2)
        for wall in walls:
            self.assertEqual(len(wall['positions']), 24)
            self.assertEqual(min(wall['positions'][1::3]), 0.0)
            self.assertEqual(max(wall['positions'][1::3]), 2.70)
            self.assertEqual(wall['material'], 'wall')
        opening = next(o for o in scene['objects'] if o['category'] == 'opening')
        self.assertEqual(opening['material'], 'opening')
        self.assertGreater(opening['positions'][1::3][4], 0.0)

    def test_wall_height_and_head_depth_are_honoured(self):
        scene = self.scene_for([rect_path(100, 200, 600, 300),
                                rect_path(1600, 200, 2100, 300)],
                               wall_height_m=3.0, head_depth_m=0.4)
        self.assertEqual(sorted({v for o in scene['objects'] for v in o['positions'][1::3]}),
                         [0.0, 2.6, 3.0])

    def test_a_roof_is_generated_as_a_separate_estimated_5_to_12_part(self):
        walls = [rect_path(100, 100, 4100, 200), rect_path(100, 3100, 4100, 3200),
                 rect_path(100, 200, 200, 3100), rect_path(4000, 200, 4100, 3100)]
        scene = self.scene_for(walls)
        roof = next(part for part in scene['objects'] if part['category'] == 'roof')
        self.assertEqual(scene['summary']['roofFaces'], 4)
        self.assertEqual(scene['summary']['roofPitchRatio'], '5:12')
        self.assertEqual(scene['summary']['roofPitchEvidence'], 'inferred')
        self.assertEqual(scene['summary']['roofForm'], 'hip')
        self.assertIn('5:12', roof['label'])
        self.assertEqual(roof['evidenceState'], 'inferred')
        self.assertGreater(max(roof['positions'][1::3]), 2.7)
        self.assertIn('never used for quantities', roof['sourceRefs'][0]['note'])
        self.assertTrue(validate_trace_scene(scene))

    def test_explicit_roof_pitch_is_linked_to_its_own_source_sheet(self):
        page = page_with([rect_path(100, 100, 4100, 200), rect_path(100, 3100, 4100, 3200),
                          rect_path(100, 200, 200, 3100), rect_path(4000, 200, 4100, 3100)])
        extracted = extracted_for(page)
        extracted['source']['pageCount'] = 2
        scene = build_scene(extracted, 1, 1.0, roof_spec={
            'pitchDeg': 30, 'pitchRatio': '6:12', 'pitchEvidence': 'dimensioned',
            'form': 'gable', 'formEvidence': 'dimensioned', 'page': 2,
            'pageSizePt': [800, 600], 'text': '6:12 roof pitch · gable roof',
        })
        roof = next(part for part in scene['objects'] if part['category'] == 'roof')
        self.assertEqual(roof['label'], 'Estimated gable roof · 6:12 (30.0°)')
        self.assertEqual(scene['summary']['roofPitchEvidence'], 'dimensioned')
        self.assertEqual(scene['summary']['roofForm'], 'gable')
        self.assertIn(2, [sheet['page'] for sheet in scene['sourceSheets']])
        note = next(ref for ref in roof['sourceRefs'] if ref['page'] == 2)
        self.assertEqual(note['dimension'], {'value': 30.0, 'unit': 'deg', 'text': '6:12 roof pitch · gable roof'})
        self.assertTrue(validate_trace_scene(scene))

    def test_compact_building_still_gets_a_roof_part(self):
        walls = [rect_path(100, 100, 1000, 200), rect_path(100, 1300, 1000, 1400),
                 rect_path(100, 200, 200, 1300), rect_path(900, 200, 1000, 1300)]
        scene = self.scene_for(walls)
        self.assertEqual(scene['summary']['roofFaces'], 4)
        self.assertEqual(sum(1 for part in scene['objects'] if part['category'] == 'roof'), 1)

    def test_unverified_calibration_is_disclosed_in_the_scene(self):
        scene = self.scene_for([rect_path(100, 200, 1100, 300)],
                               scale={'value': '1:100', 'verified': False})
        self.assertFalse(scene['summary']['calibration']['verified'])
        self.assertTrue(any('NOT verified' in line for line in scene['assumptions']))
        verified = self.scene_for([rect_path(100, 200, 1100, 300)],
                                  scale={'value': '1:100', 'verified': True})
        self.assertTrue(verified['summary']['calibration']['verified'])

    def test_a_page_with_no_wall_bands_writes_no_scene(self):
        with self.assertRaisesRegex(PlanTraceError, 'No wall bands'):
            self.scene_for([rect_path(0, 0, 10, 10)])

    def test_unknown_page_is_rejected(self):
        with self.assertRaisesRegex(PlanTraceError, 'not in the extraction'):
            build_scene(extracted_for(page_with([rect_path(100, 200, 1100, 300)])), 2, 1.0)

    def test_diagnostics_record_what_was_discarded(self):
        scene = self.scene_for([rect_path(100, 200, 1100, 300), rect_path(0, 0, 10, 10)])
        self.assertEqual(scene['diagnostics']['tooThin'], 1)
        self.assertEqual(scene['diagnostics']['rectangles'], 2)


class ValidatorTests(unittest.TestCase):
    def base_scene(self):
        return build_scene(extracted_for(
            page_with([rect_path(100, 200, 600, 300),
                       rect_path(1600, 200, 2100, 300)])), 1, 1.0)

    def test_forged_scenes_are_rejected(self):
        import copy
        base = self.base_scene()
        self.assertGreaterEqual(len(base['objects']), 2)

        def forged(change):
            scene = copy.deepcopy(base)
            change(scene)
            return scene

        def duplicate_id(scene):
            scene['objects'][1]['id'] = scene['objects'][0]['id']

        def nan_position(scene):
            scene['objects'][0]['positions'][0] = float('nan')

        def out_of_range_index(scene):
            scene['objects'][0]['indices'][0] = 99

        def unknown_material(scene):
            scene['objects'][0]['material'] = 'invented'

        def no_refs(scene):
            scene['objects'][0]['sourceRefs'] = []

        def bad_page(scene):
            scene['objects'][0]['sourceRefs'][0]['page'] = 7

        def bad_region(scene):
            scene['objects'][0]['sourceRefs'][0]['region'] = [10, 10, 5, 20]

        def outside_trace(scene):
            scene['objects'][0]['sourceRefs'][0]['trace'] = [[-1, 0]]

        def wrong_units(scene):
            scene['units'] = 'mm'

        def no_pages(scene):
            scene['source']['pageCount'] = 0

        def degenerate(scene):
            indices = list(scene['objects'][0]['indices'])
            indices[1] = indices[0]
            scene['objects'][0]['indices'] = indices

        cases = [(duplicate_id, 'Duplicate object id'),
                 (nan_position, 'Invalid mesh positions'),
                 (out_of_range_index, 'Invalid mesh indices'),
                 (unknown_material, 'Missing source/material'),
                 (no_refs, 'Missing source/material'),
                 (bad_page, 'Invalid source page'),
                 (bad_region, 'Invalid source region'),
                 (outside_trace, 'outside the page box'),
                 (wrong_units, 'Invalid scene contract'),
                 (no_pages, 'page count'),
                 (degenerate, 'Degenerate triangle')]
        for change, message in cases:
            with self.subTest(message=message), self.assertRaisesRegex(PlanTraceError, message):
                validate_trace_scene(forged(change))


class PaintEvidenceTests(unittest.TestCase):
    """Walls are read from the drawing's own paint evidence, not from shape alone.

    Wardoo sheet 6 measured with pdfium: 50 black-filled paths (the wall poche),
    193 white filled paths (the background panel behind every text label and
    title-block cell) and 17 cyan fills (the pan inside each window symbol). All
    three have exactly the rectangle shape this reader accepts, so fill luminance
    is what separates a wall from the other two.
    """

    BLACK = {'fill': True, 'fillColor': [0, 0, 0, 255]}
    WHITE = {'fill': True, 'fillColor': [255, 255, 255, 255]}
    CYAN = {'fill': True, 'fillColor': [0, 223, 223, 255]}
    STROKE_ONLY = {'fill': False, 'stroke': True}

    def test_a_dark_filled_band_is_a_wall_and_a_light_one_is_not(self):
        page = page_with([rect_path(100, 200, 1100, 300), rect_path(100, 400, 1100, 500)],
                         paint=[self.BLACK, self.WHITE])
        bands, stats = wall_bands(page, 1.0)
        self.assertEqual([band['rect'] for band in bands], [(100.0, 200.0, 1100.0, 300.0)])
        self.assertEqual(stats['lightFilled'], 1)
        self.assertEqual(stats['readMode'], 'poche')

    def test_a_tinted_window_pan_is_not_a_wall(self):
        page = page_with([rect_path(100, 200, 1100, 300)], paint=[self.CYAN])
        self.assertEqual(wall_bands(page, 1.0)[0], [])

    def test_a_stroked_outline_is_not_a_wall_while_a_dark_poche_exists(self):
        page = page_with([rect_path(100, 200, 1100, 300), rect_path(100, 400, 1100, 500)],
                         paint=[self.BLACK, self.STROKE_ONLY])
        bands, stats = wall_bands(page, 1.0)
        self.assertEqual([band['rect'] for band in bands], [(100.0, 200.0, 1100.0, 300.0)])
        self.assertEqual(stats['strokedOnly'], 1)

    def test_outlines_are_still_walls_when_the_page_paints_nothing_filled(self):
        page = page_with([rect_path(100, 200, 1100, 300)], paint=[self.STROKE_ONLY])
        bands, stats = wall_bands(page, 1.0)
        self.assertEqual(len(bands), 1)
        self.assertEqual(stats['readMode'], 'outline')

    def test_a_page_without_paint_evidence_behaves_exactly_as_before(self):
        bands, stats = wall_bands(page_with([rect_path(100, 200, 1100, 300)]), 1.0)
        self.assertEqual(len(bands), 1)
        self.assertEqual(stats['readMode'], 'shape')
        self.assertEqual(stats['lightFilled'], 0)
        self.assertEqual(stats['strokedOnly'], 0)

    def test_rectangles_with_paint_tags_each_rectangle_and_rectangles_is_unchanged(self):
        page = page_with([rect_path(100, 300, 1100, 200)], paint=[self.BLACK])
        records, _ = rectangles_with_paint(page)
        self.assertEqual(records, [((100.0, 200.0, 1100.0, 300.0),
                                    {'filled': True, 'fillColor': [0, 0, 0, 255]})])
        self.assertEqual(rectangles(page)[0], [(100.0, 200.0, 1100.0, 300.0)])

    def test_the_scene_keeps_poche_at_the_extremes_and_drops_panels_and_outlines(self):
        # Four poche walls at the edges of the sheet, plus a light-filled panel and
        # a stroked symbol INSIDE the plan: all six have the shape a wall band
        # would have, so only the paint evidence separates them.
        walls = [rect_path(100, 100, 1100, 200), rect_path(100, 700, 1100, 800),
                 rect_path(100, 100, 200, 800), rect_path(1000, 100, 1100, 800)]
        panel = rect_path(400, 220, 1000, 320)
        symbol = rect_path(300, 250, 400, 750)
        scene = build_scene(extracted_for(page_with(walls + [panel, symbol], paint=[
            self.BLACK, self.BLACK, self.BLACK, self.BLACK, self.WHITE, self.STROKE_ONLY])), 1, 1.0)
        self.assertEqual(scene['summary']['wallRuns'], 4)
        self.assertEqual(scene['summary']['readMode'], 'poche')
        self.assertEqual(scene['diagnostics']['lightFilled'], 1)
        self.assertEqual(scene['diagnostics']['strokedOnly'], 1)
        self.assertTrue(all(o['evidenceState'] == 'traced'
                            for o in scene['objects'] if o['category'] == 'wall'))
        self.assertTrue(any('filled, dark-painted poche' in ref['note']
                            for o in scene['objects'] if o['category'] == 'wall'
                            for ref in o['sourceRefs']))

    def test_a_shape_only_page_still_reads_paired_open_strokes(self):
        # With no paint evidence anywhere the older behaviour must be kept: walls
        # drawn as two parallel open strokes are still paired and measured, and
        # the same strokes are ignored once the page declares dark poche.
        strokes = [[['M', 100, 200], ['L', 1100, 200]], [['M', 100, 300], ['L', 1100, 300]]]
        rect = rect_path(100, 400, 1100, 500)
        shape_only = build_scene(extracted_for(page_with(strokes + [rect])), 1, 1.0)
        self.assertEqual(shape_only['summary']['readMode'], 'shape')
        self.assertEqual(shape_only['summary']['fromOpenPairs'], 1)
        self.assertEqual(shape_only['summary']['wallRuns'], 2)
        poche = build_scene(extracted_for(page_with(strokes + [rect], paint=[
            {'fill': True, 'fillColor': [0, 0, 0, 255]}] * 3)), 1, 1.0)
        self.assertEqual(poche['summary']['readMode'], 'poche')
        self.assertEqual(poche['summary']['fromOpenPairs'], 0)
        self.assertEqual(poche['summary']['wallRuns'], 1)


class BandRegionTests(unittest.TestCase):
    def test_the_region_is_the_poche_extent_plus_a_margin(self):
        bands, _ = wall_bands(page_with([rect_path(100, 200, 1100, 300),
                                         rect_path(100, 400, 1100, 500)]), 1.0)
        self.assertEqual(band_region(bands, margin_pt=10.0), (90.0, 190.0, 1110.0, 510.0))

    def test_an_empty_set_means_do_not_filter(self):
        self.assertIsNone(band_region([]))


class OpenWallPairTests(unittest.TestCase):
    """Parallel open strokes paired into walls, and the guards around it."""

    @staticmethod
    def run_page(runs):
        return page_with([[['M', x0, y0], ['L', x1, y1]] for x0, y0, x1, y1 in runs])

    def test_two_parallel_runs_become_one_measured_band(self):
        bands, gaps, stats = open_wall_bands(
            self.run_page([(100, 200, 1100, 200), (100, 300, 1100, 300)]), 1.0)
        self.assertEqual(len(bands), 1)
        self.assertEqual(stats['paired'], 1)
        self.assertAlmostEqual(bands[0]['thicknessMm'], 100.0)
        self.assertAlmostEqual(bands[0]['lengthMm'], 1000.0)
        self.assertEqual(bands[0]['axis'], 'h')

    def test_separation_outside_the_wall_band_is_never_paired(self):
        too_close = self.run_page([(100, 200, 1100, 200),
                                   (100, 200 + WALL_MIN_MM - 10, 1100, 200 + WALL_MIN_MM - 10)])
        self.assertEqual(open_wall_bands(too_close, 1.0)[0], [])
        too_far = self.run_page([(100, 200, 1100, 200),
                                 (100, 200 + WALL_MAX_MM + 50, 1100, 200 + WALL_MAX_MM + 50)])
        self.assertEqual(open_wall_bands(too_far, 1.0)[0], [])

    def test_a_stroke_is_never_used_as_both_sides_of_two_walls(self):
        bands, _, stats = open_wall_bands(
            self.run_page([(100, 200, 1100, 200), (100, 300, 1100, 300),
                           (100, 400, 1100, 400)]), 1.0)
        self.assertEqual(len(bands), 1)
        self.assertEqual(stats['paired'], 1)

    def test_barely_overlapping_runs_are_not_a_wall(self):
        bands, _, _ = open_wall_bands(
            self.run_page([(100, 200, 2000, 200), (1900, 300, 2100, 300)]), 1.0)
        self.assertEqual(bands, [])

    def test_best_overlapping_partner_wins_over_a_nearer_one(self):
        # A at y=200 (x 100..1100); C at y=260 is closer but overlaps A by only
        # 500 mm; B at y=300 overlaps A over its full 1000 mm and is the real
        # facing line, so the measured thickness must be 100 mm.
        bands, _, _ = open_wall_bands(
            self.run_page([(100, 200, 1100, 200),
                           (600, 260, 1600, 260),
                           (100, 300, 1100, 300)]), 1.0)
        self.assertIn(100.0, [round(b['thicknessMm'], 3) for b in bands])

    def test_a_stroke_shorter_than_the_minimum_is_never_paired(self):
        bands, _, stats = open_wall_bands(
            self.run_page([(100, 200, 1100, 200), (100, 300, 300, 300)]), 1.0)
        self.assertEqual(bands, [])
        self.assertEqual(stats['viableRuns'], 1)

    def test_gap_between_pieces_facing_one_wall_is_reported_as_an_opening(self):
        # One 2500 mm face at y=200, met by two 500 mm pieces at y=300 with a
        # 1000 mm gap between them: one wall in two runs, one opening.
        bands, gaps, _ = open_wall_bands(
            self.run_page([(100, 200, 2600, 200),
                           (100, 300, 600, 300),
                           (1600, 300, 2100, 300)]), 1.0)
        self.assertEqual(len(bands), 2)
        self.assertEqual(len(gaps), 1)
        self.assertAlmostEqual(gaps[0]['widthMm'], 1000.0)
        self.assertEqual(gaps[0]['axis'], 'h')

    def test_unusable_calibration_is_rejected(self):
        with self.assertRaisesRegex(PlanTraceError, 'calibration'):
            open_wall_bands(self.run_page([(0, 0, 1000, 0)]), 0)

    def test_scene_attributes_paired_walls_to_the_open_pair_source(self):
        # Regression: the paired flag was once dropped, so the summary credited
        # every open double-line wall to the closed-quad reader.
        scene = build_scene(
            extracted_for(self.run_page([(100, 200, 1100, 200), (100, 300, 1100, 300)])),
            1, 1.0)
        self.assertEqual(scene['summary']['wallRuns'], 1)
        self.assertEqual(scene['summary']['fromOpenPairs'], 1)
        self.assertEqual(scene['summary']['fromClosedBands'], 0)
        self.assertEqual(scene['summary']['wallHeightM'], 2.70)


def reference_open_wall_bands(page, mm_per_pt):
    """open_wall_bands as it was written before the pairing was indexed: every stroke is compared with every other. Kept here so the indexed version can be held to its exact answers."""
    from xray import plan_trace as engine
    runs = [engine._normalised_run(*run) for run in engine.open_runs(page, collinear_pt=engine.COLLINEAR_TOL_MM / mm_per_pt)]
    viable = [run for run in runs if (run[3] - run[2]) * mm_per_pt >= engine.MIN_WALL_LENGTH_MM]
    stats = {'runs': len(runs), 'viableRuns': len(viable), 'paired': 0, 'faces': 0}
    bands, gaps, used_face, used_partner = [], [], set(), set()
    for index in sorted(range(len(viable)), key=lambda i: -(viable[i][3] - viable[i][2])):
        if index in used_face or index in used_partner:
            continue
        run = viable[index]
        for side in (-1, 1):
            candidates = []
            for other_index, other in enumerate(viable):
                if other_index == index or other_index in used_partner or other_index in used_face or other[0] != run[0]:
                    continue
                delta = other[1] - run[1]
                if delta == 0 or (delta > 0) != (side > 0):
                    continue
                gap_mm = abs(delta) * mm_per_pt
                if gap_mm < engine.WALL_MIN_MM or gap_mm > engine.WALL_MAX_MM:
                    continue
                low, high = max(run[2], other[2]), min(run[3], other[3])
                overlap_mm = (high - low) * mm_per_pt
                shorter_mm = min(run[3] - run[2], other[3] - other[2]) * mm_per_pt
                if overlap_mm < engine.MIN_WALL_LENGTH_MM or overlap_mm < shorter_mm * engine.PAIR_OVERLAP_RATIO:
                    continue
                candidates.append((overlap_mm, other_index, other, low, high, gap_mm))
            candidates.sort(key=lambda item: -item[0])
            accepted = []
            for candidate in candidates:
                if any(not (candidate[4] <= taken[3] or candidate[3] >= taken[4]) for taken in accepted):
                    continue
                accepted.append(candidate)
            if not accepted:
                continue
            by_position = sorted(accepted, key=lambda item: item[3])
            for previous, following in zip(by_position, by_position[1:]):
                width_mm = (following[3] - previous[4]) * mm_per_pt
                if not engine.OPENING_MIN_MM <= width_mm <= engine.OPENING_MAX_MM:
                    continue
                mean_gap = (previous[5] + following[5]) / 2.0
                gaps.append({'axis': run[0], 'perp': run[1] + side * (mean_gap / mm_per_pt) / 2.0, 'a': previous[4], 'b': following[3],
                             'thicknessMm': max(previous[5], following[5]), 'widthMm': width_mm})
            used_face.add(index)
            stats['faces'] += 1
            for overlap_mm, other_index, other, low, high, gap_mm in accepted:
                used_partner.add(other_index)
                perp = (run[1] + other[1]) / 2.0
                half = gap_mm / mm_per_pt / 2.0
                rect = ((low, perp - half, high, perp + half) if run[0] == 'h' else (perp - half, low, perp + half, high))
                bands.append({'axis': run[0], 'perp': perp, 'a': low, 'b': high, 'thicknessMm': gap_mm, 'lengthMm': overlap_mm, 'rect': rect, 'paired': True})
                stats['paired'] += 1
    return bands, gaps, stats


class IndexedPairingTests(unittest.TestCase):
    """Pairing the open strokes of a page looks only at the strokes a wall's width away, and gives exactly the answers comparing every stroke with every other gave."""

    @staticmethod
    def random_page(seed, strokes):
        import random
        rng = random.Random(seed)
        paths = []
        for _ in range(strokes):
            horizontal = rng.random() < 0.6
            start, length, across = rng.uniform(0, 1500), rng.uniform(100, 1400), rng.choice([rng.uniform(0, 1200), rng.randrange(0, 12) * 100.0, rng.randrange(0, 12) * 100.0 + 90.0 + rng.choice([0.0, 0.01, 0.2])])
            paths.append([['M', start, across], ['L', start + length, across]] if horizontal else [['M', across, start], ['L', across, start + length]])
        return page_with(paths, width=2000, height=2000)

    def test_the_indexed_pairing_gives_the_exact_answers_of_the_plain_one(self):
        for seed in range(40):
            page = self.random_page(seed, 60 + 7 * seed)
            for mm_per_pt in (1.0, 2.5, 0.4):
                self.assertEqual(open_wall_bands(page, mm_per_pt), reference_open_wall_bands(page, mm_per_pt), (seed, mm_per_pt))

    def test_two_partners_that_overlap_equally_are_taken_in_the_order_the_strokes_came(self):
        page = page_with([[['M', x0, y0], ['L', x1, y1]] for x0, y0, x1, y1 in [(100, 200, 1100, 200), (100, 300, 1100, 300), (100, 320, 1100, 320)]])
        bands, _, _ = open_wall_bands(page, 1.0)
        self.assertEqual([round(band['thicknessMm']) for band in bands], [100])         # the 300 line, not the 320 one that overlaps the same stretch just as much
        self.assertEqual(open_wall_bands(page, 1.0), reference_open_wall_bands(page, 1.0))

    def test_pages_with_pairs_in_them_are_among_those_compared(self):
        paired = sum(len(open_wall_bands(self.random_page(seed, 60 + 7 * seed), 1.0)[0]) for seed in range(40))
        self.assertGreater(paired, 200)            # the comparison above is of pages that pair a lot, not of empty answers

    def test_a_page_of_many_strokes_far_apart_is_paired_in_a_blink_not_minutes(self):
        import random
        import time
        rng = random.Random(3)
        paths = []
        for _ in range(8000):
            start, length, across = rng.uniform(0, 1500), rng.uniform(600, 1400), rng.uniform(0, 4_000_000)
            paths.append([['M', start, across], ['L', start + length, across]] if rng.random() < 0.5 else [['M', across, start], ['L', across, start + length]])
        page = page_with(paths, width=2000, height=2000)
        started = time.time()
        bands, _, stats = open_wall_bands(page, 1.0)
        self.assertLess(time.time() - started, 3.0)        # comparing every stroke with every other took 21 seconds for this page
        self.assertGreater(stats['viableRuns'], 7000)      # the strokes are long enough to be walls; they are simply far from one another
        self.assertLess(len(bands), stats['viableRuns'] // 2)


class RegularArrayTests(unittest.TestCase):
    """Stair treads, hatching and dimension ticks must not read as walls."""

    @staticmethod
    def bands_at(perps, axis='h', a=100.0, b=1200.0, thickness=100.0):
        return [{'axis': axis, 'perp': perp, 'a': a, 'b': b,
                 'thicknessMm': thickness, 'lengthMm': (b - a),
                 'rect': (a, perp, b, perp)} for perp in perps]

    def test_uniform_close_spaced_chain_is_dropped(self):
        kept, stats = drop_regular_arrays(self.bands_at([200, 430, 660, 890, 1120]), 1.0)
        self.assertEqual(kept, [])
        self.assertEqual(stats['dropped'], 5)

    def test_two_close_parallel_walls_survive(self):
        kept, stats = drop_regular_arrays(self.bands_at([200, 500]), 1.0)
        self.assertEqual(len(kept), 2)
        self.assertEqual(stats['dropped'], 0)

    def test_irregular_chain_survives(self):
        kept, stats = drop_regular_arrays(self.bands_at([200, 300, 1500, 1560, 3000]), 1.0)
        self.assertEqual(len(kept), 5)
        self.assertEqual(stats['dropped'], 0)

    def test_non_overlapping_bands_are_never_chained(self):
        left = self.bands_at([200, 430, 660, 890], a=100.0, b=400.0)
        right = self.bands_at([200, 430, 660, 890], a=900.0, b=1200.0)
        kept, stats = drop_regular_arrays(left + right, 1.0)
        self.assertEqual(len(kept), 8)
        self.assertEqual(stats['dropped'], 0)

    def test_empty_input_is_safe(self):
        self.assertEqual(drop_regular_arrays([], 1.0), ([], {'dropped': 0}))


class PlanRegionTests(unittest.TestCase):
    @staticmethod
    def clustered_page():
        paths = [[['M', 40, 40 + index * 45], ['L', 780, 40 + index * 45]]
                 for index in range(14)]
        paths.append(rect_path(1100, 760, 1160, 820))
        return page_with(paths)

    def test_region_covers_the_dense_block_and_excludes_the_stray(self):
        region = plan_region(self.clustered_page(), columns=8)
        self.assertIsNotNone(region)
        left, top, right, bottom = region
        self.assertLess(left, 100.0)
        self.assertLess(top, 100.0)
        self.assertLess(right, 1000.0)
        self.assertLess(bottom, 760.0)

    def test_a_sparse_page_yields_no_region_so_nothing_is_filtered(self):
        self.assertIsNone(plan_region(page_with([rect_path(0, 0, 100, 50)]), columns=8))
        self.assertTrue(within_region(None, 'h', 500, 0, 100))

    def test_within_region_uses_the_band_midpoint(self):
        region = (100.0, 100.0, 500.0, 500.0)
        self.assertTrue(within_region(region, 'h', 300, 200, 400))
        self.assertFalse(within_region(region, 'h', 300, 600, 800))
        self.assertTrue(within_region(region, 'v', 300, 200, 400))
        self.assertFalse(within_region(region, 'v', 700, 200, 400))


class SymbolTests(unittest.TestCase):
    """A window is a wall-thickness rectangle carrying glazing rules."""

    @staticmethod
    def page_with_symbol(rules, extra_walls=()):
        # A 700 mm x 120 mm symbol at 1 mm/pt, with optional glazing rules. Sized
        # so the page stays too sparse for the density grid to pick a plan
        # region, which would otherwise filter synthetic fixtures.
        paths = [rect_path(100, 200, 800, 320)]
        for index in range(rules):
            # 20 mm apart, so no two rules can pair into a thin "wall".
            y = 230 + index * 20
            paths.append([['M', 120, y], ['L', 780, y]])
        for wall in extra_walls:
            paths.append(rect_path(*wall))
        return page_with(paths)

    def test_rectangle_with_internal_rules_is_a_symbol(self):
        symbols = symbol_rectangles(self.page_with_symbol(3), 1.0)
        self.assertEqual(len(symbols), 1)
        self.assertEqual(symbols[0]['rules'], 3)
        self.assertAlmostEqual(symbols[0]['widthMm'], 700.0)
        self.assertAlmostEqual(symbols[0]['thicknessMm'], 120.0)

    def test_plain_wall_stub_of_the_same_shape_is_not_a_symbol(self):
        self.assertEqual(symbol_rectangles(self.page_with_symbol(0), 1.0), [])

    def test_one_internal_rule_is_not_enough_evidence(self):
        self.assertEqual(symbol_rectangles(self.page_with_symbol(1), 1.0), [])

    def test_a_symbol_scene_reports_it_as_an_opening_not_a_wall(self):
        # A symbol beside a real wall: the wall must stay a wall and the symbol
        # must become the opening, not a second wall.
        page = self.page_with_symbol(3, extra_walls=[(100, 400, 1100, 600)])
        scene = build_scene(extracted_for(page), 1, 1.0)
        self.assertEqual(scene['summary']['wallRuns'], 1)
        self.assertEqual(scene['summary']['openings'], 1)
        self.assertEqual(scene['diagnostics']['symbols'], 1)
        self.assertEqual(sorted(o['category'] for o in scene['objects']),
                         ['opening', 'wall'])

    def test_unusable_calibration_is_rejected(self):
        with self.assertRaisesRegex(PlanTraceError, 'calibration'):
            symbol_rectangles(self.page_with_symbol(3), 0)


class EndToEndTests(unittest.TestCase):
    """One real pikepdf source, so the extractor-to-scene path is exercised."""

    @staticmethod
    def plan_fixture(path):
        pdf = pikepdf.Pdf.new()
        page = pdf.add_blank_page(page_size=(1191, 842))
        page.Contents = pdf.make_stream(
            b'1 w 100 200 m 1100 200 l 1100 300 l 100 300 l h S '
            b'1800 200 m 2800 200 l 2800 300 l 1800 300 l h S')
        pdf.save(path, deterministic_id=True)

    @staticmethod
    def fifty_scale_plan_fixture(path):
        pdf = pikepdf.Pdf.new()
        page = pdf.add_blank_page(page_size=(1191, 842))
        page.Contents = pdf.make_stream(
            b'1 w 100 200 m 500 200 l 500 205.1023622 l 100 205.1023622 l h S '
            b'600 200 m 1100 200 l 1100 205.1023622 l 600 205.1023622 l h S')
        pdf.save(path, deterministic_id=True)

    def test_real_pdf_yields_measured_walls_and_a_traced_opening(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'plan.pdf'
            self.plan_fixture(source)
            scene = trace_plan(source, 1, 1.0, scale={'value': '1:100', 'verified': False})
            self.assertEqual(scene['summary']['wallRuns'], 2)
            self.assertEqual(scene['summary']['openings'], 1)
            self.assertEqual(scene['summary']['thicknessMm'],
                             {'min': 100.0, 'median': 100.0, 'max': 100.0})
            self.assertEqual(scene['summary']['status'], 'automatic-approximate')
            for obj in scene['objects']:
                for reference in obj['sourceRefs']:
                    self.assertEqual(reference['page'], 1)
                    self.assertEqual(reference['evidenceState'],
                                     'traced' if obj['category'] == 'wall' else 'inferred')

    def test_page_without_vector_paths_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'empty.pdf'
            pdf = pikepdf.Pdf.new()
            pdf.add_blank_page()
            pdf.save(source)
            with self.assertRaisesRegex(PlanTraceError, 'no vector paths'):
                trace_plan(source, 1, 1.0)

    def test_cli_writes_the_scene_and_refuses_to_overwrite(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'plan.pdf'
            self.plan_fixture(source)
            out = Path(directory) / 'scene.json'
            with contextlib.redirect_stdout(io.StringIO()) as stdout:
                code = main([str(source), '--page', '1', '--mm-per-pt', '1',
                             '--out', str(out), '--scale-value', '1:100'])
            self.assertEqual(code, 0)
            payload = json.loads(stdout.getvalue())
            self.assertEqual(payload['wallRuns'], 2)
            self.assertFalse(payload['calibrationVerified'])
            self.assertEqual(json.loads(out.read_text(encoding='utf-8'))['schema'],
                             'xray.source-building/v1')
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(main([str(source), '--page', '1', '--mm-per-pt', '1',
                                       '--out', str(out)]), 2)

    def test_cli_uses_verified_engine_scale_when_no_override_is_given(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'plan.pdf'
            self.fifty_scale_plan_fixture(source)
            out = Path(directory) / 'scene.json'
            engine_result = {'document': {'pages': [{
                'n': 1, 'scale': {'value': '1:50', 'mmPerPt': 25.4 / 72 * 50,
                                  'verified': True}}]}}
            with patch('xray.engine.run', return_value=engine_result):
                with contextlib.redirect_stdout(io.StringIO()) as stdout:
                    code = main([str(source), '--page', '1', '--out', str(out)])
            self.assertEqual(code, 0)
            payload = json.loads(stdout.getvalue())
            self.assertEqual(payload['scaleValue'], '1:50')
            self.assertAlmostEqual(payload['mmPerPt'], 25.4 / 72 * 50)
            self.assertEqual(payload['calibrationSource'], 'xray-engine')
            self.assertTrue(payload['calibrationVerified'])
            scene = json.loads(out.read_text(encoding='utf-8'))
            self.assertAlmostEqual(scene['summary']['thicknessMm']['median'], 90.0, places=1)
            self.assertEqual(scene['summary']['calibration']['source'], 'xray-engine')

    def test_cli_refuses_an_unverified_engine_paper_prior(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'plan.pdf'
            self.plan_fixture(source)
            out = Path(directory) / 'scene.json'
            engine_result = {'document': {'pages': [{
                'n': 1, 'scale': {'value': '1:100', 'mmPerPt': 25.4 / 72 * 100,
                                  'verified': False}}]}}
            with patch('xray.engine.run', return_value=engine_result):
                with contextlib.redirect_stderr(io.StringIO()) as stderr:
                    code = main([str(source), '--page', '1', '--out', str(out)])
            self.assertEqual(code, 2)
            self.assertIn('no verified scale', stderr.getvalue())
            self.assertFalse(out.exists())

    def test_cli_reports_a_missing_source_without_a_traceback(self):
        with tempfile.TemporaryDirectory() as directory:
            with contextlib.redirect_stderr(io.StringIO()) as stderr:
                code = main([str(Path(directory) / 'absent.pdf'), '--page', '1',
                             '--mm-per-pt', '1', '--out', str(Path(directory) / 'out.json')])
            self.assertEqual(code, 2)
            self.assertNotIn('Traceback', stderr.getvalue())

    def test_wireframe_export_writes_only_views_that_have_geometry(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'plan.pdf'
            self.plan_fixture(source)
            scene = trace_plan(source, 1, 1.0, scale={'value': '1:100', 'verified': False})
            scene_path = Path(directory) / 'scene.json'
            scene_path.write_text(json.dumps(scene), encoding='utf-8')
            out = Path(directory) / 'wireframe'
            manifest = export_wireframe(scene_path, source, out)
            self.assertEqual(manifest['schema'], 'xray.building-wireframe-manifest/v1')
            self.assertEqual(manifest['sourceSha256'], scene['source']['sha256'])
            views = sorted(entry['file'] for entry in manifest['outputs'])
            # A single-storey trace has no upper floor, so that view is skipped
            # rather than raising 'Projection has no geometry'.
            self.assertEqual(views, ['wireframe-axonometric.svg', 'wireframe-ground.svg'])
            for entry in manifest['outputs']:
                path = out / entry['file']
                self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),
                                 entry['sha256'])
                self.assertGreater(entry['segments'], 0)
            self.assertEqual(json.loads((out / 'wireframe-manifest.json').read_text(
                encoding='utf-8'))['sceneSha256'], manifest['sceneSha256'])

    def test_wireframe_export_rejects_a_source_that_does_not_match_the_scene(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'plan.pdf'
            self.plan_fixture(source)
            scene = trace_plan(source, 1, 1.0)
            scene_path = Path(directory) / 'scene.json'
            scene_path.write_text(json.dumps(scene), encoding='utf-8')
            other = Path(directory) / 'other.pdf'
            self.plan_fixture(other)
            other.write_bytes(other.read_bytes() + b'\n%changed')
            with self.assertRaisesRegex(BuildingError, 'SHA-256'):
                export_wireframe(scene_path, other, Path(directory) / 'wireframe')


# One storey drawn the way many plans are: each wall a single stroked line, no thickness in the drawing. 1 pt is 35.2778 mm at 1:100.
MM_PER_PT = 35.2778
HOUSE = [  # [x, y, w, h] top-left outer rectangles of 8 wall segments, wall thickness 6 pt (212 mm): the plan-styles house
    (200, 150, 80, 6), (360, 150, 480, 6), (200, 584, 300, 6), (580, 584, 260, 6),
    (200, 150, 6, 440), (834, 150, 6, 440), (560, 156, 6, 150), (560, 400, 6, 184)]


def centrelines(walls=HOUSE):
    paths = []
    for x, y, w, h in walls:
        paths.append([['M', x, y + h / 2], ['L', x + w, y + h / 2]] if w > h else [['M', x + w / 2, y], ['L', x + w / 2, y + h]])
    return paths


def stroked_page(paths, width_pt=6.0):
    return page_with(paths, paint=[{'fill': False, 'stroke': True, 'strokeWidth': width_pt} for _ in paths])


class StrokedWallTests(unittest.TestCase):
    """Walls drawn as single lines carry no thickness, so none is ever guessed: they become walls only with a thickness the person supplies."""

    def test_single_lines_are_not_walls_without_a_thickness(self):
        with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
            build_scene(extracted_for(stroked_page(centrelines())), 1, MM_PER_PT)

    def test_a_typed_thickness_makes_single_lines_walls_and_their_gaps_openings(self):
        scene = build_scene_with_stroked_walls(extracted_for(stroked_page(centrelines())), 1, MM_PER_PT, 212.0)
        summary = scene['summary']
        self.assertEqual((summary['wallRuns'], summary['openings']), (8, 3))
        self.assertEqual(summary['readMode'], 'stroke')
        self.assertAlmostEqual(summary['thicknessMm']['median'], 212.0, delta=1.0)
        widths = sorted(round(float(o['label'].split(' ')[0])) for o in scene['objects'] if o['category'] == 'opening')
        self.assertEqual(widths, [2822, 2822, 3316], 'free ends are not lengthened, so the gaps keep the width drawn: 80, 80 and 94 pt')
        self.assertTrue(any('single stroked line' in a and '212 mm' in a for a in scene['assumptions']), scene['assumptions'])
        wall = next(o for o in scene['objects'] if o['category'] == 'wall')
        self.assertIn('single stroked line', wall['sourceRefs'][0]['note'])
        self.assertIn('212 mm', wall['sourceRefs'][0]['note'])
        validate_trace_scene(scene)

    def test_the_thickness_must_be_one_the_reader_can_use(self):
        extracted = extracted_for(stroked_page(centrelines()))
        for bad in (0, 59.9, 400.1, -50, float('nan'), True, '212'):
            with self.assertRaisesRegex(PlanTraceError, '60 and 400'):
                build_scene_with_stroked_walls(extracted, 1, MM_PER_PT, bad)

    def test_corners_drawn_centre_to_centre_are_closed_to_the_outer_faces(self):
        outline = [[['M', 100, 100], ['L', 500, 100]], [['M', 100, 400], ['L', 500, 400]], [['M', 100, 100], ['L', 100, 400]], [['M', 500, 100], ['L', 500, 400]]]
        scene = build_scene_with_stroked_walls(extracted_for(stroked_page(outline)), 1, MM_PER_PT, 212.0)
        thickness_pt = 212.0 / MM_PER_PT
        lengths = sorted(round(float(o['label'].split(' ')[0])) for o in scene['objects'] if o['category'] == 'wall')
        # Each wall runs from outer face to outer face: the 300 pt sides and the 400 pt sides are each one thickness longer than the centre lines drawn.
        self.assertEqual(lengths, [round((300 + thickness_pt) * MM_PER_PT)] * 2 + [round((400 + thickness_pt) * MM_PER_PT)] * 2)
        self.assertEqual(scene['summary']['wallRuns'], 4)

    def test_short_lines_diagonals_curves_and_filled_shapes_are_not_walls(self):
        paths = centrelines() + [
            [['M', 300, 700], ['L', 310, 700]],                     # a 353 mm tick: shorter than any wall
            [['M', 300, 720], ['L', 400, 780]],                     # a diagonal is never snapped to a wall
            [['M', 300, 740], ['C', 320, 700, 360, 700, 380, 740]],  # a curve is never approximated into a wall
            [['M', 300, 800], ['L', 500, 800], ['L', 500, 810], ['L', 300, 810], ['Z']]]  # a closed shape is not a single line
        paint = [{'fill': False, 'stroke': True}] * 11 + [{'fill': True, 'fillColor': [0, 0, 0, 255], 'stroke': False}]
        page = page_with(paths, paint=paint)
        self.assertEqual(len(stroked_wall_runs(page, MM_PER_PT)), 8)

    def test_a_sheet_that_already_reads_is_left_alone_by_a_typed_thickness(self):
        black = page_with([rect_path(x, y, x + w, y + h) for x, y, w, h in HOUSE], paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]} for _ in HOUSE])
        plain = build_scene(extracted_for(black), 1, MM_PER_PT)
        with_thickness = build_scene_with_stroked_walls(extracted_for(black), 1, MM_PER_PT, 300.0)
        self.assertEqual(with_thickness['summary']['readMode'], 'poche')
        self.assertEqual(with_thickness['summary']['wallRuns'], plain['summary']['wallRuns'])
        self.assertFalse(any('single stroked line' in a for a in with_thickness['assumptions']))

    def test_hairlines_and_thick_lines_alike_wait_for_the_person(self):
        for width in (0.25, 0.5, 6.0, 12.0):
            with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
                build_scene(extracted_for(stroked_page(centrelines(), width)), 1, MM_PER_PT)


def house_rects(thickness_mm):
    """The plan-styles house as filled wall rectangles of a given thickness (the outer top-left corner stays put, so a thicker wall grows inward)."""
    t = thickness_mm / MM_PER_PT
    return [(200, 150, 80, t), (360, 150, 480, t), (200, 590 - t, 300, t), (580, 590 - t, 260, t),
            (200, 150, t, 440), (840 - t, 150, t, 440), (560, 150 + t, t, 150 - t), (560, 400, t, 190 - t - 0)]


def filled_house(thickness_mm, grey=0.0):
    rects = house_rects(thickness_mm)
    level = int(round(grey * 255))
    return page_with([rect_path(x, y, x + w, y + h) for x, y, w, h in rects], paint=[{'fill': True, 'fillColor': [level, level, level, 255]} for _ in rects])


class TintedAndThickWallTests(unittest.TestCase):
    """Walls painted in a mid or light tint, or drawn thicker than 400 mm, are read when the sheet would otherwise be refused, and say so."""

    def read(self, page):
        return build_scene(extracted_for(page), 1, MM_PER_PT)

    def test_a_sheet_of_tinted_walls_is_read_and_says_how(self):
        for grey in (0.5, 0.6, 0.7, 0.8):
            scene = self.read(filled_house(212, grey))
            summary = scene['summary']
            self.assertEqual((summary['wallRuns'], summary['openings'], summary['readMode']), (8, 3, 'tinted'), grey)
            text = ' '.join(scene['assumptions'])
            self.assertIn('tinted fill', text)
            self.assertIn(f'luminance {grey:.2f}', text)
            validate_trace_scene(scene)

    def test_the_paper_is_never_a_wall(self):
        for grey in (0.9, 0.95, 1.0):
            with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
                self.read(filled_house(212, grey))

    def test_a_dark_poche_is_read_exactly_as_before_and_the_tint_reader_is_not_consulted(self):
        scene = self.read(filled_house(212, 0.0))
        self.assertEqual(scene['summary']['readMode'], 'poche')
        self.assertNotIn('tinted fill', ' '.join(scene['assumptions']))

    def test_a_tint_shared_by_too_few_bands_is_not_a_wall_network(self):
        page = filled_house(212, 0.7)
        page['paths'] = page['paths'][:3]
        with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
            self.read(page)

    def test_the_most_common_wall_like_tint_wins_over_a_few_window_pans(self):
        pans = [rect_path(300 + 40 * i, 700, 320 + 40 * i, 700 + 6.1) for i in range(3)]
        page = filled_house(212, 0.7)
        page['paths'] += [{'commands': c, 'fill': True, 'fillColor': [0, 223, 223, 255]} for c in pans]
        scene = self.read(page)
        self.assertEqual(scene['summary']['wallRuns'], 8, 'only the grey group is the wall network; the cyan pans are not walls')

    def test_walls_thicker_than_400_mm_are_read_up_to_600_and_flagged_thick(self):
        for mm in (450, 600):
            scene = self.read(filled_house(mm, 0.0))
            summary = scene['summary']
            self.assertEqual((summary['wallRuns'], summary['readMode']), (8, 'thick'), mm)
            self.assertAlmostEqual(summary['thicknessMm']['median'], mm, delta=1.0)
            self.assertIn('thicker than 400 mm', ' '.join(scene['assumptions']))
        with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
            self.read(filled_house(700, 0.0))

    def test_tinted_and_thick_together_say_both(self):
        scene = self.read(filled_house(450, 0.7))
        self.assertEqual(scene['summary']['readMode'], 'thick')
        text = ' '.join(scene['assumptions'])
        self.assertIn('tinted fill', text)
        self.assertIn('thicker than 400 mm', text)

    def test_a_sheet_that_reads_but_leaves_thick_bands_out_says_so(self):
        page = filled_house(212, 0.0)
        thick = house_rects(212)[:1]
        x, y, w, h = thick[0]
        page['paths'].append({'commands': rect_path(100, 700, 700, 700 + 450 / MM_PER_PT), 'fill': True, 'fillColor': [0, 0, 0, 255]})
        scene = self.read(page)
        self.assertEqual(scene['summary']['readMode'], 'poche')
        self.assertEqual(scene['summary']['wallRuns'], 8)
        self.assertIn('1 filled band thicker than 400 mm was not read as a wall', ' '.join(scene['assumptions']))

    def test_second_chance_bands_only_come_from_sheets_with_nothing_else(self):
        bands, info = second_chance_wall_bands(filled_house(212, 0.7), MM_PER_PT)
        self.assertEqual(len(bands), 8)
        self.assertEqual(info['kind'], 'tinted')
        self.assertAlmostEqual(info['luminance'], 0.7, delta=0.02)
        self.assertEqual(second_chance_wall_bands(filled_house(212, 0.95), MM_PER_PT), ([], None))


KAPPA = 0.5522847498


def quarter_arc(hinge, start, end):
    """A cubic Bezier quarter circle about `hinge` from `start` to `end` (both one radius from it, at right angles), as a path's [M, C] commands."""
    (hx, hy), (sx, sy), (ex, ey) = hinge, start, end
    c1 = (sx + (ex - hx) * KAPPA, sy + (ey - hy) * KAPPA)
    c2 = (ex + (sx - hx) * KAPPA, ey + (sy - hy) * KAPPA)
    return [['M', sx, sy], ['C', c1[0], c1[1], c2[0], c2[1], ex, ey]]


def door_page(arcs):
    """A wall along y 0 to 100 with a 1000 mm gap (x 1000 to 2000) at 1 mm per point, and the given swing arcs drawn on it."""
    paths = [rect_path(0, 0, 1000, 100), rect_path(2000, 0, 3000, 100)] + arcs
    paint = [{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 2 + [{'fill': False, 'stroke': True}] * len(arcs)
    return page_with(paths, width=3200, height=1400, paint=paint)


GAP = {'axis': 'h', 'perp': 50.0, 'a': 1000.0, 'b': 2000.0, 'thicknessMm': 100.0, 'widthMm': 1000.0}


class OpeningClassificationTests(unittest.TestCase):
    """An opening is a door when a swing arc of about its width sits on it, a window when paired interior tracks confirm it, and otherwise not classified."""

    def test_a_quarter_circle_of_the_door_s_width_is_found_as_a_swing_arc(self):
        arcs = door_arcs(door_page([quarter_arc((1000, 100), (1900, 100), (1000, 1000))]), 1.0)
        self.assertEqual(len(arcs), 1)
        self.assertAlmostEqual(arcs[0]['r'], 900, delta=5)
        self.assertAlmostEqual(arcs[0]['cx'], 1000, delta=5)
        self.assertAlmostEqual(arcs[0]['cy'], 100, delta=5)

    def test_a_flattened_quarter_circle_is_a_swing_arc_too(self):
        # Many CAD exports write the swing as a run of short straight segments, not a curve.
        def flattened(hinge, radius, start_deg, end_deg, segments):
            return [['M' if i == 0 else 'L', hinge[0] + radius * math.cos(math.radians(start_deg + (end_deg - start_deg) * i / segments)),
                     hinge[1] + radius * math.sin(math.radians(start_deg + (end_deg - start_deg) * i / segments))] for i in range(segments + 1)]
        arcs = door_arcs(door_page([flattened((1000, 100), 900, 0, 90, 12)]), 1.0)
        self.assertEqual(len(arcs), 1)
        self.assertAlmostEqual(arcs[0]['r'], 900, delta=20)
        self.assertAlmostEqual(arcs[0]['cx'], 1000, delta=20)
        self.assertEqual(classify_openings([GAP], arcs, 1.0), ['door'])
        for refused in (flattened((1000, 100), 900, 0, 180, 24),              # a half circle
                        flattened((1000, 100), 900, 0, 360, 48)[:-1],         # nearly a full circle
                        flattened((1000, 100), 900, 0, 45, 6),                # an eighth of one
                        [['M', 100, 700], ['L', 400, 700], ['L', 700, 700], ['L', 1000, 700], ['L', 1300, 700]],   # a straight run
                        [['M', 100, 700], ['L', 200, 760], ['L', 300, 700], ['L', 400, 760], ['L', 500, 700], ['L', 600, 760]]):  # a zigzag
            self.assertEqual(door_arcs(door_page([refused]), 1.0), [])

    def test_other_curves_are_not_swing_arcs(self):
        flat = [['M', 100, 700], ['C', 400, 700, 700, 700, 1000, 700]]                    # a straight stroke written as a curve
        half = [['M', 100, 900], ['C', 100, 400, 1100, 400, 1100, 900]]                   # a half circle, not a quarter
        self.assertEqual(door_arcs(door_page([flat, half]), 1.0), [])

    def test_a_door_arc_on_the_gap_makes_it_a_door_and_every_other_gap_stays_unclassified(self):
        arcs = door_arcs(door_page([quarter_arc((1000, 100), (1900, 100), (1000, 1000))]), 1.0)
        window = dict(GAP, windowRules=2)
        elsewhere = dict(GAP, a=5000.0, b=6000.0)
        self.assertEqual(classify_openings([GAP, window, elsewhere], arcs, 1.0), ['door', 'window', 'unclassified'])

    def test_a_pair_of_leaves_is_a_door_and_a_wrong_size_arc_is_not(self):
        pair = door_page([quarter_arc((1000, 100), (1500, 100), (1000, 600)), quarter_arc((2000, 100), (1500, 100), (2000, 600))])
        self.assertEqual(classify_openings([GAP], door_arcs(pair, 1.0), 1.0), ['door'])
        # a single leaf of half the opening's width (the other half is a fixed panel) is a door too
        half = door_page([quarter_arc((1000, 100), (1500, 100), (1000, 600))])
        self.assertEqual(classify_openings([GAP], door_arcs(half, 1.0), 1.0), ['door'])
        small = door_page([quarter_arc((1000, 100), (1300, 100), (1000, 400))])
        self.assertEqual(classify_openings([GAP], door_arcs(small, 1.0), 1.0), ['unclassified'])
        big = door_page([quarter_arc((1000, 100), (2900, 100), (1000, 2000))])
        self.assertEqual(classify_openings([GAP], door_arcs(big, 1.0), 1.0), ['unclassified'])

    def test_an_arc_that_is_not_on_the_wall_line_is_not_that_gap_s_door(self):
        away = door_page([quarter_arc((1000, 900), (1900, 900), (1000, 1800))])
        self.assertEqual(classify_openings([GAP], door_arcs(away, 1.0), 1.0), ['unclassified'])

    def test_a_scene_counts_doors_windows_and_the_openings_it_could_not_classify(self):
        scene = build_scene(extracted_for(door_page([quarter_arc((1000, 100), (1900, 100), (1000, 1000))])), 1, 1.0)
        summary = scene['summary']
        self.assertEqual(summary['openings'], 1)
        self.assertEqual((summary['doors'], summary['unclassifiedOpenings']), (1, 0))
        note = next(o for o in scene['objects'] if o['category'] == 'opening')['sourceRefs'][0]['note']
        self.assertIn('door', note)
        self.assertIn('swing arc', note)
        plain = build_scene(extracted_for(door_page([])), 1, 1.0)
        self.assertEqual((plain['summary']['doors'], plain['summary']['unclassifiedOpenings']), (0, 1))
        plain_note = next(o for o in plain['objects'] if o['category'] == 'opening')['sourceRefs'][0]['note']
        self.assertIn('Not classified', plain_note)
        self.assertEqual(plain['summary']['openings'], plain['summary']['doors'] + plain['summary']['ruleConfirmedWindows'] + plain['summary']['unclassifiedOpenings'])
        validate_trace_scene(scene)


def tagged_page(*tags, arcs=()):
    """door_page's 1000 mm gap, with the opening tags read from the given (text, x, y) lines placed on the sheet."""
    page = door_page(list(arcs))
    page['openingTags'] = tags_from_lines([{'text': text, 'box': (x, y, x + 60.0, y + 8.0)} for text, x, y in tags])
    return page


def opening_of(scene, suffix=''):
    return next(o for o in scene['objects'] if o['id'] == f'opening-1{suffix}')


def levels(scene, object_id):
    heights = next(o for o in scene['objects'] if o['id'] == object_id)['positions'][1::3]
    return min(heights), max(heights)


class OpeningTagSceneTests(unittest.TestCase):
    """The window and door tags printed on the sheet give the openings they sit beside their kind and size."""

    def test_a_window_tag_makes_the_opening_a_window_with_a_sill_and_a_wall_under_it(self):
        scene = build_scene(extracted_for(tagged_page(('900H -1000W ASW', 1400, 400))), 1, 1.0)
        summary = scene['summary']
        self.assertEqual((summary['openings'], summary['windows'], summary['doors'], summary['unclassifiedOpenings']), (1, 1, 0, 0))
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['source'], info['headMm'], info['sillMm'], info['statedWidthMm'], info['statedHeightMm']), ('window', 'tag', 2100.0, 1200.0, 1000.0, 900.0))
        self.assertEqual(levels(scene, 'opening-1'), (2.1, 2.7))        # the wall above the window, up to the top of the wall
        self.assertEqual(levels(scene, 'window-1'), (1.2, 2.1))         # the glass, from the sill to the head
        self.assertEqual(levels(scene, 'sill-1'), (0.0, 1.2))           # the wall under the window
        self.assertEqual(next(o for o in scene['objects'] if o['id'] == 'window-1')['category'], 'window')
        validate_trace_scene(scene)

    def test_a_door_tag_gives_the_door_its_stated_height_and_no_wall_under_it(self):
        scene = build_scene(extracted_for(tagged_page(('1000 @ 2040', 1400, 400))), 1, 1.0)
        self.assertEqual((scene['summary']['doors'], scene['summary']['windows'], scene['summary']['unclassifiedOpenings']), (1, 0, 0))
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['source'], info['headMm'], info['sillMm']), ('door', 'tag', 2040.0, 0.0))
        self.assertEqual(levels(scene, 'opening-1'), (2.04, 2.7))
        self.assertEqual([o['id'] for o in scene['objects'] if o['id'].startswith(('window-', 'sill-'))], [])

    def test_windows_hang_from_the_door_head_the_sheet_gives(self):
        # one gap, a window tag beside it and a door tag nearby that fits no other opening: the window's head follows the door tag's height
        scene = build_scene(extracted_for(tagged_page(('900H -1000W ASW', 1400, 400), ('1000 @ 2040', 1400, 900))), 1, 1.0)
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['headMm'], info['sillMm']), ('window', 2040.0, 1140.0))
        self.assertEqual(scene['summary']['openingTags'], {'found': 2, 'matched': 1, 'recovered': 0, 'unmatchedWindows': 0, 'unmatchedDoors': 1, 'doorHeadMm': 2040.0})

    def test_a_tag_beats_a_swing_arc_and_a_tag_far_from_every_opening_changes_nothing(self):
        arc = quarter_arc((1000, 100), (1900, 100), (1000, 1000))
        window = build_scene(extracted_for(tagged_page(('900H -1000W ASW', 1400, 400), arcs=[arc])), 1, 1.0)
        self.assertEqual((window['summary']['windows'], window['summary']['doors']), (1, 0))
        far = build_scene(extracted_for(tagged_page(('900H -1000W ASW', 1400, 9000), arcs=[arc])), 1, 1.0)
        self.assertEqual((far['summary']['windows'], far['summary']['doors'], far['summary']['openingTags']['unmatchedWindows']), (0, 1, 1))
        self.assertNotIn('window-1', [o['id'] for o in far['objects']])

    def test_a_sheet_without_tags_reads_exactly_as_before(self):
        tagged = build_scene(extracted_for(tagged_page()), 1, 1.0)
        plain = build_scene(extracted_for(door_page([])), 1, 1.0)
        self.assertEqual(tagged['objects'], plain['objects'])
        self.assertEqual(plain['summary']['windows'], 0)
        self.assertEqual(plain['summary']['openingTags'], {'found': 0, 'matched': 0, 'recovered': 0, 'unmatchedWindows': 0, 'unmatchedDoors': 0, 'doorHeadMm': None})
        self.assertEqual(opening_of(plain)['opening'], {'kind': 'unclassified', 'source': 'none', 'widthMm': 1000.0, 'headMm': 2100.0, 'sillMm': 0.0})
        self.assertEqual(levels(plain, 'opening-1'), (2.1, 2.7))

    def test_the_notes_say_where_the_size_came_from_and_which_tags_found_no_opening(self):
        scene = build_scene(extracted_for(tagged_page(('900H -1000W ASW', 1400, 400), ('820 @ 2040', 100, 100))), 1, 1.0)
        note = ' '.join(ref['note'] for ref in opening_of(scene)['sourceRefs'])
        self.assertIn('900H -1000W ASW', note)
        self.assertIn('sill 1140 mm', note)       # the head is the 2040 mm of the sheet's door tag, which fits no opening itself
        self.assertIn('level with the door heights tagged on this sheet', note)
        self.assertEqual(opening_of(scene)['sourceRefs'][1]['evidenceState'], 'dimensioned')
        self.assertEqual(opening_of(scene)['sourceRefs'][1]['dimension'], {'value': 1000.0, 'unit': 'mm', 'text': '900H -1000W ASW'})
        text = ' '.join(scene['assumptions'])
        self.assertIn('1 of the 1 openings take their kind and size from the window and door tags', text)
        # the 820 mm door tag stands 840 mm from the 1000 mm gap: not that gap's width, so it sizes nothing, and both readings are said
        self.assertIn('1 tag stands within 1500 mm of an opening the engine found but states another width, so it sizes nothing: either that opening is its', text)
        self.assertNotIn('sits away from every opening', text)

    def test_the_three_counts_always_add_up_to_the_openings(self):
        for page in (tagged_page(('900H -1000W ASW', 1400, 400)), tagged_page(('1000 @ 2040', 1400, 400)), tagged_page(),
                     tagged_page(arcs=[quarter_arc((1000, 100), (1900, 100), (1000, 1000))])):
            summary = build_scene(extracted_for(page), 1, 1.0)['summary']
            self.assertEqual(summary['openings'], summary['doors'] + summary['windows'] + summary['unclassifiedOpenings'])


def marked_page(*marks):
    """door_page's 1000 mm gap, with the given (text, x, y) marks on the sheet and an opening schedule that lists D1 as a 1000 mm wide, 2040 mm high PA door and W1 as a 1000 mm wide, 900 high window."""
    page = door_page([])
    schedule = {'D1': {'kind': 'door', 'widthMm': 1000.0, 'heightMm': 2040.0, 'type': 'PA DOOR'}, 'W1': {'kind': 'window', 'widthMm': 1000.0, 'heightMm': 900.0, 'type': 'WINDOW'}}
    page['openingTags'] = tags_from_marks([{'text': text, 'box': (x, y, x + 12.0, y + 8.0)} for text, x, y in marks], schedule)
    return page


class ScheduledOpeningSceneTests(unittest.TestCase):
    """A sheet that prints no size tags but marks its openings and lists them in a schedule: the mark beside an opening of about the listed width gives it its kind and size."""

    def test_a_mark_beside_the_gap_makes_it_the_scheduled_door_and_the_summary_says_the_sizes_came_from_the_schedule(self):
        scene = build_scene(extracted_for(marked_page(('D1', 1400, 400))), 1, 1.0)
        summary = scene['summary']
        self.assertEqual((summary['openings'], summary['doors'], summary['windows'], summary['unclassifiedOpenings']), (1, 1, 0, 0))
        self.assertEqual(summary['openingTags'], {'found': 1, 'matched': 1, 'recovered': 0, 'fromSchedule': 1, 'unmatchedWindows': 0, 'unmatchedDoors': 0, 'doorHeadMm': 2040.0})
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['source'], info['headMm'], info['sillMm'], info['statedWidthMm'], info['statedHeightMm']), ('door', 'tag', 2040.0, 0.0, 1000.0, 2040.0))
        validate_trace_scene(scene)

    def test_the_notes_say_the_opening_schedule_gave_the_size_not_a_printed_tag(self):
        scene = build_scene(extracted_for(marked_page(('D1', 1400, 400))), 1, 1.0)
        note = ' '.join(ref['note'] for ref in opening_of(scene)['sourceRefs'])
        self.assertIn('marks it "D1" and its opening schedule lists that mark', note)
        self.assertNotIn('Tag printed on the sheet', note)
        text = ' '.join(scene['assumptions'])
        self.assertIn("1 of the 1 openings take their kind and size from the marks on the plan and the sheet's opening schedule", text)
        self.assertNotIn('window and door tags printed on the sheet', text)

    def test_a_mark_with_no_opening_beside_it_is_counted_and_said_not_turned_into_one(self):
        scene = build_scene(extracted_for(marked_page(('W1', 1400, 9000))), 1, 1.0)
        summary = scene['summary']
        self.assertEqual((summary['windows'], summary['doors'], summary['unclassifiedOpenings']), (0, 0, 1))
        self.assertEqual(summary['openingTags'], {'found': 1, 'matched': 0, 'recovered': 0, 'fromSchedule': 1, 'unmatchedWindows': 1, 'unmatchedDoors': 0, 'doorHeadMm': None})
        self.assertNotIn('window-1', [o['id'] for o in scene['objects']])
        self.assertIn('1 mark sits away from every opening the engine found', ' '.join(scene['assumptions']))

    def test_a_mark_of_another_width_than_the_gap_gives_nothing(self):
        page = marked_page(('D1', 1400, 400))
        page['openingTags'] = [dict(tag, widthMm=2850.0) for tag in page['openingTags']]
        scene = build_scene(extracted_for(page), 1, 1.0)
        self.assertEqual((scene['summary']['doors'], scene['summary']['openingTags']['matched'], scene['summary']['openingTags']['unmatchedDoors']), (0, 0, 1))

    def test_printed_tags_never_say_they_came_from_a_schedule(self):
        scene = build_scene(extracted_for(tagged_page(('1000 @ 2040', 1400, 400))), 1, 1.0)
        self.assertNotIn('fromSchedule', scene['summary']['openingTags'])
        self.assertIn('window and door tags printed on the sheet', ' '.join(scene['assumptions']))

    def test_a_sheet_whose_walls_have_no_gap_says_the_listed_openings_are_missing_and_does_not_invent_them(self):
        page = page_with([rect_path(0, 0, 3000, 100)], width=3200, height=1400, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}])
        schedule = {'D1': {'kind': 'door', 'widthMm': 1000.0, 'heightMm': 2040.0, 'type': 'PA DOOR'}}
        page['openingTags'] = tags_from_marks([{'text': 'D1', 'box': (1400.0, 400.0, 1412.0, 408.0)}], schedule)
        scene = build_scene(extracted_for(page), 1, 1.0)
        self.assertEqual((scene['summary']['wallRuns'], scene['summary']['openings']), (1, 0))
        self.assertEqual(scene['summary']['openingTags'], {'found': 1, 'matched': 0, 'recovered': 0, 'fromSchedule': 1, 'unmatchedWindows': 0, 'unmatchedDoors': 1, 'doorHeadMm': 2040.0})
        text = ' '.join(scene['assumptions'])
        self.assertIn('The sheet marks 1 opening on the plan and lists it in an opening schedule, but the engine found no opening in the walls to put it in', text)
        self.assertNotIn('0 of the 0 openings', text)
        validate_trace_scene(scene)

    def test_floors_stacked_from_scheduled_sheets_add_their_marks_up(self):
        first, second = (build_scene(extracted_for(marked_page(('D1', 1400, 400))), 1, 1.0) for _ in range(2))
        stacked = stack_scenes([first, second])
        self.assertEqual((stacked['summary']['openingTags']['found'], stacked['summary']['openingTags']['fromSchedule']), (2, 2))


def tilted(page, degrees):
    """The page turned `degrees` about its centre (written here on its own, not with the code under test); the tags, if any, move with it."""
    cx, cy = page['widthPt'] / 2.0, page['heightPt'] / 2.0
    c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))

    def turn(x, y):
        return cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c

    paths = []
    for path in page['paths']:
        commands = []
        for command in path['commands']:
            points = [turn(command[i], command[i + 1]) for i in range(1, len(command) - 1, 2)]
            commands.append([command[0]] + [value for point in points for value in point])
        paths.append(dict(path, commands=commands))
    return dict(page, paths=paths)


def two_floor_scenes():
    """The house on sheet 1 (ground) and a smaller one on sheet 2 (first floor), each read on its own."""
    ground = filled_house(212)
    first = page_with([rect_path(x, y, x + w, y + h) for x, y, w, h in [(260, 200, 300, 6), (260, 500, 300, 6), (260, 200, 6, 300), (554, 200, 6, 306)]],
                      number=2, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 4)
    extracted = {'source': {'name': 'set.pdf', 'sha256': 'a' * 64, 'pageCount': 2}, 'pages': [ground, first]}
    return [build_scene(extracted, 1, MM_PER_PT), build_scene(extracted, 2, MM_PER_PT)]


class StackedStoreyTests(unittest.TestCase):
    """Plan sheets the person says are floors are stacked: each storey keeps its own walls, openings and links; one roof goes on the top."""

    def test_two_sheets_make_two_storeys_one_above_the_other_with_one_roof_on_top(self):
        ground, first = two_floor_scenes()
        scene = stack_scenes([ground, first])
        validate_trace_scene(scene)
        self.assertEqual([(s['id'], s['label'], s['elevation']) for s in scene['storeys']], [('floor1', 'Ground floor', 0.0), ('floor2', 'First floor', 3.0)])
        self.assertTrue(all(obj['storey'] in ('floor1', 'floor2') for obj in scene['objects']))
        self.assertEqual([obj['id'] for obj in scene['objects'] if obj['category'] == 'roof'], ['floor2-roof-estimated-main'])
        self.assertEqual(len({obj['id'] for obj in scene['objects']}), len(scene['objects']))
        walls = lambda storey: [o for o in scene['objects'] if o['storey'] == storey and o['category'] == 'wall']
        self.assertEqual((len(walls('floor1')), len(walls('floor2'))), (ground['summary']['wallRuns'], first['summary']['wallRuns']))
        lows = lambda storey: min(min(o['positions'][1::3]) for o in walls(storey))
        self.assertEqual((lows('floor1'), lows('floor2')), (0.0, 3.0))                      # the first floor starts one level height above the ground
        roof = next(o for o in scene['objects'] if o['category'] == 'roof')
        self.assertGreaterEqual(min(roof['positions'][1::3]), 3.0 + 2.7 - 1e-6)           # the roof sits on the first floor's walls

    def test_the_summary_adds_the_floors_up_and_the_assumptions_say_how_they_were_stacked(self):
        ground, first = two_floor_scenes()
        scene = stack_scenes([ground, first])
        summary = scene['summary']
        self.assertEqual(summary['floors'], 2)
        self.assertEqual(summary['wallRuns'], ground['summary']['wallRuns'] + first['summary']['wallRuns'])
        self.assertEqual(summary['openings'], ground['summary']['openings'] + first['summary']['openings'])
        self.assertEqual(summary['openings'], summary['doors'] + summary['windows'] + summary['unclassifiedOpenings'])
        self.assertEqual(summary['objects'], len(scene['objects']))
        self.assertEqual(summary['roofFaces'], first['summary']['roofFaces'])
        text = ' '.join(scene['assumptions'])
        self.assertIn('stacked', text)
        self.assertIn('3 m', text)
        self.assertEqual([sheet['page'] for sheet in scene['sourceSheets'] if sheet['role'] == 'plan'], [1, 2])

    def test_every_object_keeps_the_link_to_its_own_sheet(self):
        ground, first = two_floor_scenes()
        scene = stack_scenes([ground, first])
        pages = {storey: {ref['page'] for o in scene['objects'] if o['storey'] == storey for ref in o['sourceRefs'] if o['category'] != 'roof'} for storey in ('floor1', 'floor2')}
        self.assertEqual(pages, {'floor1': {1}, 'floor2': {2}})

    def test_one_sheet_stacks_to_itself_and_floors_drawn_tilted_are_refused(self):
        ground, _ = two_floor_scenes()
        single = stack_scenes([ground])
        self.assertEqual(len(single['storeys']), 1)
        turned = build_scene_straightened(extracted_for(tilted(filled_house(212), 30.0)), 1, MM_PER_PT)
        with self.assertRaisesRegex(PlanTraceError, 'tilted'):
            stack_scenes([ground, turned])


class TiltedPlanTests(unittest.TestCase):
    """A plan drawn tilted on the sheet is turned back to square before it is read, and its source links are turned back to the sheet."""

    def test_the_tilt_of_a_plan_is_found_and_a_square_or_aimless_sheet_has_none(self):
        for degrees in (15, 30, 33.5, 45, -20):
            found = dominant_tilt(tilted(filled_house(212), degrees))
            self.assertIsNotNone(found, degrees)
            self.assertAlmostEqual((found - degrees + 45) % 90 - 45, 0.0, delta=0.3)       # the tilt, whichever way round a square plan can be turned
        self.assertIsNone(dominant_tilt(filled_house(212)))                                  # square already
        self.assertIsNone(dominant_tilt(tilted(filled_house(212), 90)))                      # a quarter turn is square too
        aimless = page_with([[['M', 100 + 37 * i % 900, 90 + 53 * i % 600], ['L', 130 + 71 * i % 900, 200 + 29 * i % 600]] for i in range(60)])
        self.assertIsNone(dominant_tilt(aimless))

    def test_a_tilted_plan_is_refused_as_drawn_and_read_once_turned_back(self):
        page = tilted(filled_house(212), 33.0)
        with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
            build_scene(extracted_for(page), 1, MM_PER_PT)
        square = build_scene(extracted_for(filled_house(212)), 1, MM_PER_PT)
        scene = build_scene_straightened(extracted_for(page), 1, MM_PER_PT)
        self.assertEqual((scene['summary']['wallRuns'], scene['summary']['openings']), (square['summary']['wallRuns'], square['summary']['openings']))
        self.assertAlmostEqual(scene['summary']['tiltDeg'], 33.0, delta=0.3)
        self.assertEqual(scene['summary']['readMode'], 'poche')
        self.assertIn('drawn about 33 degrees off square', ' '.join(scene['assumptions']))
        self.assertIn('turned back to square from its 33 degree tilt', scene['coordinateSystem'])
        self.assertEqual(scene['sourceSheets'][0]['width'], 1191.0)      # the sheet's own size, which the source links are measured on
        validate_trace_scene(scene)

    def test_a_tilt_that_is_not_a_plan_s_is_not_believed(self):
        # many hatch lines at 45 degrees and one wall-sized rectangle drawn at 45 degrees: turning back finds one stray wall, not a plan
        hatch = page_with([[['M', 100 + 20 * i, 100], ['L', 160 + 20 * i, 160]] for i in range(40)], paint=[{'fill': False, 'stroke': True}] * 40)
        stray = tilted(page_with([rect_path(300, 400, 380, 406)], paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}]), 45.0)
        page = dict(hatch, paths=hatch['paths'] + stray['paths'])
        self.assertIsNotNone(dominant_tilt(page))
        with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
            build_scene_straightened(extracted_for(page), 1, MM_PER_PT)

    def test_a_plan_that_reads_as_drawn_is_never_turned(self):
        square = build_scene_straightened(extracted_for(filled_house(212)), 1, MM_PER_PT)
        self.assertNotIn('tiltDeg', square['summary'])
        plain = build_scene(extracted_for(filled_house(212)), 1, MM_PER_PT)
        self.assertEqual(square['objects'], plain['objects'])

    def test_every_source_link_points_back_at_the_tilted_drawing_on_the_sheet(self):
        page = tilted(filled_house(212), 33.0)
        scene = build_scene_straightened(extracted_for(page), 1, MM_PER_PT)
        wall = next(o for o in scene['objects'] if o['category'] == 'wall')
        trace = wall['sourceRefs'][0]['trace']
        edge = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(trace, trace[1:] + trace[:1])]
        angles = sorted({round(math.degrees(math.atan2(dy, dx)) % 90, 0) for dx, dy in edge if math.hypot(dx, dy) > 1})
        self.assertEqual(angles, [33.0])                                                     # the wall's outline lies at the drawing's own tilt on the page
        for item in scene['objects']:
            for ref in item['sourceRefs']:
                left, top, right, bottom = ref['region']
                self.assertTrue(0 <= left <= right <= page['widthPt'] and 0 <= top <= bottom <= page['heightPt'])
                self.assertTrue(all(left - 0.5 <= x <= right + 0.5 and top - 0.5 <= y <= bottom + 0.5 for x, y in ref['trace']))

    def test_a_tilted_plan_with_tags_keeps_them_with_their_openings(self):
        house = filled_house(212)                    # the house's top wall has an 80 pt (2822 mm) gap from x 280 to 360, so a window tag is put beside it
        page = dict(house, openingTags=tags_from_lines([{'text': '1200H -2800W ASW', 'box': (290.0, 166.0, 350.0, 174.0)}]))
        turned = tilted(page, 25.0)
        c, s = math.cos(math.radians(25.0)), math.sin(math.radians(25.0))
        cx, cy = page['widthPt'] / 2.0, page['heightPt'] / 2.0
        turned['openingTags'] = []
        for tag in page['openingTags']:
            x, y = cx + (tag['x'] - cx) * c - (tag['y'] - cy) * s, cy + (tag['x'] - cx) * s + (tag['y'] - cy) * c
            turned['openingTags'].append(dict(tag, x=x, y=y, box=[x - 30, y - 4, x + 30, y + 4]))
        scene = build_scene_straightened(extracted_for(turned), 1, MM_PER_PT)
        self.assertEqual((scene['summary']['windows'], scene['summary']['openingTags']['matched']), (1, 1))

    def test_a_tilted_sheet_of_single_lines_is_straightened_for_the_typed_thickness_too(self):
        page = tilted(stroked_page(centrelines()), 20.0)
        with self.assertRaisesRegex(PlanTraceError, 'No wall bands found'):
            build_scene_straightened(extracted_for(page), 1, MM_PER_PT)
        scene = build_scene_straightened(extracted_for(page), 1, MM_PER_PT, thickness_mm=212.0)
        self.assertEqual((scene['summary']['readMode'], scene['summary']['wallRuns']), ('stroke', 8))
        self.assertAlmostEqual(scene['summary']['tiltDeg'], 20.0, delta=0.3)


class DisplacedDuplicateTests(unittest.TestCase):
    """One window can be reported twice: as a symbol beside the wall and as the paired-line window in it, a little off the wall line. It is one opening."""

    SYMBOL = {'axis': 'v', 'perp': 3265.0, 'a': 7679.0, 'b': 8509.0, 'thicknessMm': 71.0, 'widthMm': 830.0, 'rules': None}
    WINDOW = {'axis': 'v', 'perp': 3117.0, 'a': 7794.0, 'b': 8394.0, 'thicknessMm': 90.0, 'widthMm': 600.0, 'windowRules': 3}

    def test_a_symbol_beside_the_wall_and_the_window_in_it_are_one_opening_and_the_window_is_kept(self):
        kept = merge_gaps([[self.SYMBOL], [self.WINDOW]], 1.0)
        self.assertEqual(len(kept), 1)
        self.assertEqual(kept[0]['windowRules'], 3)
        self.assertEqual(len(merge_gaps([[self.WINDOW], [self.SYMBOL]], 1.0)), 1)         # whichever order they are reported in

    def test_without_evidence_to_prefer_the_wider_report_is_kept(self):
        plain = dict(self.WINDOW, windowRules=0, widthMm=600.0)
        kept = merge_gaps([[self.SYMBOL], [plain]], 1.0)
        self.assertEqual([gap['widthMm'] for gap in kept], [830.0])

    def test_openings_on_different_walls_or_side_by_side_are_not_duplicates(self):
        far_wall = dict(self.WINDOW, perp=self.WINDOW['perp'] + 1200.0)                  # a parallel wall 1.2 m away
        beside = dict(self.WINDOW, perp=self.WINDOW['perp'] + 100.0, a=8330.0, b=8930.0)   # the next window along, a little off the line and overlapping by a tenth
        too_far = dict(self.WINDOW, perp=self.SYMBOL['perp'] - 260.0)                    # 260 mm off the line: not the same window
        self.assertEqual(len(merge_gaps([[self.SYMBOL], [far_wall]], 1.0)), 2)
        self.assertEqual(len(merge_gaps([[self.WINDOW], [beside]], 1.0)), 2)
        self.assertEqual(len(merge_gaps([[self.SYMBOL], [too_far]], 1.0)), 2)

    def test_gaps_on_the_same_line_still_merge_as_before(self):
        wide = {'axis': 'h', 'perp': 50.0, 'a': 1000.0, 'b': 2000.0, 'thicknessMm': 100.0, 'widthMm': 1000.0}
        narrow = dict(wide, a=1100.0, b=1900.0, widthMm=800.0)
        self.assertEqual([gap['widthMm'] for gap in merge_gaps([[narrow], [wide]], 1.0)], [1000.0])


def piece(a, b, perp=50.0, axis='h', stub=True):
    """A wall piece on the line y = 50 (thickness 100 mm) from a to b, at 1 mm per point, as the readers hand them over."""
    return {'axis': axis, 'perp': perp, 'a': a, 'b': b, 'thicknessMm': 100.0, 'lengthMm': b - a, 'rect': (a, perp - 50.0, b, perp + 50.0), **({'stub': True} if stub else {})}


class JambPieceTests(unittest.TestCase):
    """A short wall piece at the end of an opening is its jamb: kept as wall so the opening can be framed, but only where the opening would then have wall at both ends."""

    GAP = {'axis': 'h', 'perp': 50.0, 'a': 1000.0, 'b': 1700.0, 'thicknessMm': 100.0, 'widthMm': 700.0}

    def test_a_short_piece_at_an_end_with_no_band_is_kept_when_the_other_end_has_wall(self):
        band = piece(1700.0, 3000.0, stub=False)
        left = piece(750.0, 1000.0)
        self.assertEqual([found['rect'] for found in jamb_pieces([self.GAP], [band], [left], 1.0)], [left['rect']])

    def test_short_pieces_at_both_ends_are_both_kept(self):
        left, right = piece(750.0, 1000.0), piece(1700.0, 1950.0)
        self.assertEqual(len(jamb_pieces([self.GAP], [], [left, right], 1.0)), 2)

    def test_nothing_is_kept_when_an_end_would_still_have_no_wall(self):
        self.assertEqual(jamb_pieces([self.GAP], [], [piece(750.0, 1000.0)], 1.0), [])                      # the right end has nothing

    def test_a_piece_too_short_for_the_jack_and_king_studs_or_off_the_line_or_not_meeting_the_end_is_not_a_jamb(self):
        band = piece(1700.0, 3000.0, stub=False)
        for left in (piece(850.0, 1000.0), piece(750.0, 1000.0, perp=200.0), piece(700.0, 900.0)):          # 150 mm long; 150 mm off the line; ends 100 mm short of the opening
            self.assertEqual(jamb_pieces([self.GAP], [band], [left], 1.0), [])

    def test_an_opening_that_already_meets_wall_bands_and_a_piece_that_is_already_a_band_add_nothing(self):
        left_band, right_band = piece(500.0, 1000.0, stub=False), piece(1700.0, 3000.0, stub=False)
        self.assertEqual(jamb_pieces([self.GAP], [left_band, right_band], [piece(750.0, 1000.0)], 1.0), [])
        self.assertEqual(jamb_pieces([self.GAP], [dict(piece(750.0, 1000.0))], [piece(750.0, 1000.0), piece(1700.0, 1950.0)], 1.0)[0]['rect'], piece(1700.0, 1950.0)['rect'])

    def test_a_scene_keeps_the_short_wall_piece_beside_a_symbol_window_as_wall(self):
        # a 700 mm window symbol with three glazing rules, a 250 mm return on its left and a long wall on its right
        paths = [rect_path(300, 200, 1000, 320), rect_path(50, 200, 300, 320), rect_path(1000, 200, 2000, 320)] + [[['M', 320, 230 + 20 * i], ['L', 980, 230 + 20 * i]] for i in range(3)]
        scene = build_scene(extracted_for(page_with(paths)), 1, 1.0)
        self.assertEqual((scene['summary']['wallRuns'], scene['summary']['openings']), (2, 1))
        note = next(o for o in scene['objects'] if o['category'] == 'wall' and o['label'].startswith('250 mm'))['sourceRefs'][0]['note']
        self.assertIn('kept because it bounds an opening', note)


def stub_page(*tags, stub=(1870.0, 0.0), second_stub=None):
    """A long wall (x 0 to 1000) and a 100 mm square wall piece at `stub` that is too short for the wall reader, so the 870 mm between them is no gap it can see; a second long wall far below keeps the plan a plan."""
    shapes = [(0, 0, 1000, 100), (stub[0], stub[1], stub[0] + 100, stub[1] + 100), (0, 3000, 3000, 3100)] + ([second_stub] if second_stub else [])
    page = page_with([rect_path(*shape) for shape in shapes], width=3200, height=3300, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * len(shapes))
    page['openingTags'] = tags_from_lines([{'text': text, 'box': (x, y, x + 60.0, y + 8.0)} for text, x, y in tags])
    return page


class TaggedOpeningRecoveryTests(unittest.TestCase):
    """A door beside a short wall piece is no gap between two wall bands, so the ordinary reader misses it; a tag that points to a gap of its width there brings it back."""

    def test_without_a_tag_the_gap_beside_a_short_wall_piece_is_not_an_opening(self):
        scene = build_scene(extracted_for(stub_page()), 1, 1.0)
        self.assertEqual(scene['summary']['openings'], 0)
        self.assertEqual(scene['summary']['wallRuns'], 2)           # the short piece is no wall

    def test_a_tag_of_the_gap_s_width_beside_it_finds_the_opening_and_keeps_the_short_piece_as_wall(self):
        scene = build_scene(extracted_for(stub_page(('870 @ 2040', 1300, 400))), 1, 1.0)
        summary = scene['summary']
        self.assertEqual((summary['openings'], summary['doors'], summary['wallRuns']), (1, 1, 3))
        self.assertEqual(summary['openingTags'], {'found': 1, 'matched': 1, 'recovered': 1, 'unmatchedWindows': 0, 'unmatchedDoors': 0, 'doorHeadMm': 2040.0})
        opening = opening_of(scene)
        self.assertEqual((opening['opening']['kind'], opening['opening']['source'], opening['opening']['widthMm'], opening['opening']['headMm']), ('door', 'tag', 870.0, 2040.0))
        note = ' '.join(ref['note'] for ref in opening['sourceRefs'])
        self.assertIn('found only because', note)
        stub_note = next(o for o in scene['objects'] if o['category'] == 'wall' and o['label'].startswith('100 mm'))['sourceRefs'][0]['note']
        self.assertIn('shorter than the 500 mm', stub_note)
        self.assertIn('1 of those openings was found only because a tag pointed to it', ' '.join(scene['assumptions']))
        validate_trace_scene(scene)

    def test_a_tag_of_another_width_or_far_away_finds_nothing(self):
        for tag in (('1200H -1510W ASW', 1300, 400), ('870 @ 2040', 1300, 9000)):
            scene = build_scene(extracted_for(stub_page(tag)), 1, 1.0)
            self.assertEqual((scene['summary']['openings'], scene['summary']['wallRuns']), (0, 2))
            self.assertEqual(scene['summary']['openingTags']['recovered'], 0)

    def test_a_tag_further_than_its_reach_from_a_gap_that_fits_finds_nothing(self):
        scene = build_scene(extracted_for(stub_page(('870 @ 2040', 1300, 2300))), 1, 1.0)      # 2250 mm from the gap, beyond the 1500 mm reach
        self.assertEqual((scene['summary']['openings'], scene['summary']['openingTags']['recovered'], scene['summary']['openingTags']['unmatchedDoors']), (0, 0, 1))

    def test_a_gap_the_ordinary_reader_found_is_not_found_again_from_a_short_piece_beside_it(self):
        shapes = [(0, 0, 1000, 100), (2000, 0, 3000, 100), (1900, 0, 2000, 100)]               # the 1000 mm gap, and a short piece at its right end that would make a 900 mm one
        page = page_with([rect_path(*shape) for shape in shapes], width=3200, height=3300, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 3)
        page['openingTags'] = tags_from_lines([{'text': '870 @ 2040', 'box': (1300, 400, 1360, 408)}])
        summary = build_scene(extracted_for(page), 1, 1.0)['summary']
        self.assertEqual((summary['openings'], summary['openingTags']['recovered'], summary['openingTags']['unmatchedDoors']), (1, 0, 1))

    def test_a_gap_the_ordinary_reader_already_found_is_not_found_twice(self):
        # the plain door_page gap is found by the ordinary reader and takes the nearer tag; the second tag of that width has nothing else to point to
        page = door_page([])
        page['openingTags'] = tags_from_lines([{'text': '1000 @ 2040', 'box': (1400, 400, 1460, 408)}, {'text': '1000 @ 2040', 'box': (1400, 700, 1460, 708)}])
        summary = build_scene(extracted_for(page), 1, 1.0)['summary']
        self.assertEqual((summary['openings'], summary['openingTags']['matched'], summary['openingTags']['recovered'], summary['openingTags']['unmatchedDoors']), (1, 1, 0, 1))

    def test_pieces_with_something_between_them_are_not_a_gap(self):
        # a third short piece stands in the middle of the 870 mm: that is not an opening of the tag's width
        scene = build_scene(extracted_for(stub_page(('870 @ 2040', 1300, 400), second_stub=(1400, 0, 1500, 100))), 1, 1.0)
        self.assertEqual(scene['summary']['openings'], 0)

    def test_short_pieces_either_side_are_both_kept_as_wall(self):
        shapes = [(900, 0, 1000, 100), (1870, 0, 1970, 100), (0, 3000, 3000, 3100)]        # two 100 mm pieces 870 mm apart, and the far wall
        page = page_with([rect_path(*shape) for shape in shapes], width=3200, height=3300, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 3)
        page['openingTags'] = tags_from_lines([{'text': '870 @ 2040', 'box': (1300, 400, 1360, 408)}])
        scene = build_scene(extracted_for(page), 1, 1.0)
        self.assertEqual((scene['summary']['openings'], scene['summary']['wallRuns'], scene['summary']['openingTags']['recovered']), (1, 3, 1))


def turned_about(points, pivot, degrees):
    """Points turned `degrees` about a pivot (written here on its own, not with the code under test)."""
    c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    return [(pivot[0] + (x - pivot[0]) * c - (y - pivot[1]) * s, pivot[1] + (x - pivot[0]) * s + (y - pivot[1]) * c) for x, y in points]


def wing_paths(degrees, thickness_mm=212, pivot=(950.0, 300.0), length=200.0, depth=100.0):
    """The four walls of a separate block beside the house (length x depth in points, wall thickness in mm), turned about its corner: filled rectangles written as four-corner paths."""
    t = thickness_mm / MM_PER_PT
    rects = [(0, 0, length, t), (0, depth - t, length, t), (0, 0, t, depth), (length - t, 0, t, depth)]
    paths = []
    for x, y, w, h in rects:
        corners = turned_about([(pivot[0] + x, pivot[1] + y), (pivot[0] + x + w, pivot[1] + y), (pivot[0] + x + w, pivot[1] + y + h), (pivot[0] + x, pivot[1] + y + h)], pivot, degrees)
        paths.append([['M', *corners[0]], ['L', *corners[1]], ['L', *corners[2]], ['L', *corners[3]], ['Z']])
    return paths


def house_with_wing(degrees, wing_thickness_mm=212, wing_fill=0.0, house_thickness_mm=212):
    house = filled_house(house_thickness_mm)
    level = int(round(wing_fill * 255))
    paths = wing_paths(degrees, wing_thickness_mm)
    return dict(house, paths=house['paths'] + [dict(commands=commands, fill=True, fillColor=[level, level, level, 255]) for commands in paths])


def with_wing(page, **options):
    return with_angled_walls(extracted_for(page), 1, MM_PER_PT, build_scene(extracted_for(page), 1, MM_PER_PT), options)


class AngledWingTests(unittest.TestCase):
    """A plan that reads as drawn, with a wing or block drawn at another angle: the wing's walls are read by turning the sheet back by that angle, added at their angle, and the rest is never read differently."""

    def test_the_angles_long_lines_share_beside_the_plans_own_are_found(self):
        for degrees in (15, 30, 45, 60):
            found = other_angles(house_with_wing(degrees), MM_PER_PT)
            self.assertEqual(len(found), 1, degrees)
            self.assertAlmostEqual((found[0] - degrees + 45) % 90 - 45, 0.0, delta=0.5)
        self.assertEqual(other_angles(filled_house(212), MM_PER_PT), [])                       # a square plan has none
        one_line = page_with([[['M', 100, 100], ['L', 220, 220]]])
        self.assertEqual(other_angles(one_line, MM_PER_PT), [])                                # one diagonal line is not a wall

    def test_the_wing_s_walls_are_added_at_their_angle_and_counted(self):
        plain = build_scene(extracted_for(house_with_wing(30)), 1, MM_PER_PT)
        scene = with_wing(house_with_wing(30))
        self.assertEqual(plain['summary']['wallRuns'], 8)                                      # as drawn, the wing is not seen
        self.assertEqual((scene['summary']['wallRuns'], scene['summary']['angledWalls']), (12, 4))
        self.assertEqual(len(scene['summary']['angles']), 1)
        self.assertAlmostEqual(scene['summary']['angles'][0], 30.0, delta=0.5)
        angled = [o for o in scene['objects'] if o['category'] == 'wall' and 'angleDeg' in o]
        self.assertEqual(len(angled), 4)
        self.assertTrue(all(o['id'].startswith('angled1-wall-') and abs(o['angleDeg'] - 30.0) < 0.5 for o in angled))
        self.assertEqual(scene['summary']['objects'], len(scene['objects']))
        validate_trace_scene(scene)

    def test_a_wing_wall_stands_at_its_angle_with_its_true_length_and_thickness(self):
        scene = with_wing(house_with_wing(30))
        wall = next(o for o in scene['objects'] if o['id'].startswith('angled1-') and o['label'] == '7056 mm wall')
        corners = [wall['positions'][i:i + 3] for i in range(0, 12, 3)]                          # the bottom face
        edges = [(b[0] - a[0], b[2] - a[2]) for a, b in zip(corners, corners[1:] + corners[:1])]
        lengths = sorted(round(math.hypot(dx, dz) * 1000) for dx, dz in edges)
        self.assertAlmostEqual(lengths[0], 212, delta=3)
        self.assertAlmostEqual(lengths[-1], 7056, delta=3)
        long_edge = max(edges, key=lambda e: math.hypot(*e))
        self.assertAlmostEqual(math.degrees(math.atan2(long_edge[1], long_edge[0])) % 90, 30.0, delta=0.5)
        self.assertEqual((wall['positions'][1], wall['positions'][13]), (0.0, 2.7))             # on the ground, a wall high

    def test_everything_the_ordinary_reader_found_is_unchanged(self):
        page = house_with_wing(30)
        plain = build_scene(extracted_for(page), 1, MM_PER_PT)
        scene = with_wing(page)
        self.assertEqual([o for o in scene['objects'] if 'angleDeg' not in o], plain['objects'])
        self.assertEqual(scene['summary']['openings'], plain['summary']['openings'])
        self.assertEqual(scene['summary']['roofFaces'], plain['summary']['roofFaces'])
        square = build_scene(extracted_for(filled_house(212)), 1, MM_PER_PT)
        self.assertEqual(with_angled_walls(extracted_for(filled_house(212)), 1, MM_PER_PT, square, {}), square)   # a plan with no other angle is returned as it was

    def test_the_scene_bounds_hold_the_wing_and_the_scene_says_what_was_done(self):
        scene = with_wing(house_with_wing(45))
        for obj in scene['objects']:
            for axis in range(3):
                values = obj['positions'][axis::3]
                self.assertGreaterEqual(min(values), scene['bounds']['min'][axis] - 1e-6)
                self.assertLessEqual(max(values), scene['bounds']['max'][axis] + 1e-6)
        text = ' '.join(scene['assumptions'])
        self.assertIn('4 walls drawn about 45 degrees off the rest of the plan', text)
        self.assertIn('no roof', text)

    def test_every_wing_wall_links_back_to_its_drawing_on_the_sheet(self):
        scene = with_wing(house_with_wing(30))
        for obj in (o for o in scene['objects'] if 'angleDeg' in o):
            ref = obj['sourceRefs'][0]
            left, top, right, bottom = ref['region']
            self.assertTrue(890 <= left < right <= 1191 and 0 <= top < bottom <= 842, ref['region'])    # beside the house (it stands right of x 840), on the sheet
            self.assertTrue(all(left - 0.5 <= x <= right + 0.5 and top - 0.5 <= y <= bottom + 0.5 for x, y in ref['trace']))
            edge = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(ref['trace'], ref['trace'][1:] + ref['trace'][:1])]
            self.assertEqual(sorted({round(math.degrees(math.atan2(dy, dx)) % 90, 0) for dx, dy in edge if math.hypot(dx, dy) > 1}), [30.0])
            self.assertIn('off the rest of the plan', ref['note'])

    def test_what_is_not_a_wall_of_this_plan_is_not_added(self):
        hatch = [dict(commands=[['M', 880 + 6 * i, 100], ['L', 940 + 6 * i, 160]], fill=False, stroke=True) for i in range(40)]
        house = filled_house(212)
        hatched = dict(house, paths=house['paths'] + hatch)
        self.assertEqual(with_wing(hatched)['summary'].get('angledWalls', 0), 0)               # hatch lines are strokes, not filled bands
        self.assertEqual(with_wing(house_with_wing(30, wing_thickness_mm=300, house_thickness_mm=90))['summary'].get('angledWalls', 0), 0)    # a wall 300 mm thick where the plan's are 90 mm: more than twice as thick
        self.assertEqual(with_wing(house_with_wing(30, wing_thickness_mm=140, house_thickness_mm=90))['summary'].get('angledWalls', 0), 4)    # but 140 mm beside 90 mm is a wall of this plan
        self.assertEqual(with_wing(house_with_wing(30, wing_fill=0.8))['summary'].get('angledWalls', 0), 0)             # a pale tint is not the dark poche the plan's walls are

    def test_a_plan_turned_on_the_sheet_and_a_sheet_of_single_lines_are_not_supplemented(self):
        turned = build_scene_straightened(extracted_for(tilted(house_with_wing(0), 25.0)), 1, MM_PER_PT)
        self.assertNotIn('angledWalls', with_angled_walls(extracted_for(tilted(house_with_wing(0), 25.0)), 1, MM_PER_PT, turned, {})['summary'])
        stroke = build_scene_with_stroked_walls(extracted_for(stroked_page(centrelines())), 1, MM_PER_PT, 212.0)
        self.assertEqual(with_angled_walls(extracted_for(stroked_page(centrelines())), 1, MM_PER_PT, stroke, {}), stroke)

    def test_two_wings_at_two_angles_are_both_read_and_stacked_floors_keep_the_count(self):
        house = house_with_wing(30)
        second = [dict(commands=commands, fill=True, fillColor=[0, 0, 0, 255]) for commands in wing_paths(-20, pivot=(960.0, 520.0), length=180.0, depth=90.0)]
        page = dict(house, paths=house['paths'] + second)
        scene = with_wing(page)
        self.assertEqual((scene['summary']['angledWalls'], len(scene['summary']['angles'])), (8, 2))
        self.assertEqual({o['id'].split('-')[0] for o in scene['objects'] if 'angleDeg' in o}, {'angled1', 'angled2'})
        stacked = stack_scenes([scene, scene])
        self.assertEqual(stacked['summary']['angledWalls'], 16)
        validate_trace_scene(stacked)


def corner_page(*tags, side='left', gap=870.0, crossing=(0, 0, 100, 2000), between=None, with_crossing=True):
    """A 100 mm wall that crosses the line of another and, `gap` mm from its face, the start of that other wall (`side` 'left'), or the end of it (`side` 'right'): a door beside a wall that
    crosses its line, with wall on one side only along that line. A long wall far below keeps the plan a plan."""
    if side == 'left':
        crossing_rect, piece = crossing, (crossing[2] + gap, 800, 3000, 900)
    else:
        piece = (200, 800, 2000, 900)
        crossing_rect = (2000 + gap, 0, 2100 + gap, 2000)
    shapes = ([crossing_rect] if with_crossing else []) + [piece, (0, 3000, 3000, 3100)] + ([between] if between else [])
    page = page_with([rect_path(*shape) for shape in shapes], width=3200, height=3300, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * len(shapes))
    page['openingTags'] = tags_from_lines([{'text': text, 'box': (x, y, x + 60.0, y + 8.0)} for text, x, y in tags])
    return page


class CornerOpeningRecoveryTests(unittest.TestCase):
    """A door beside a wall that crosses its line has wall on one side only along that line, so the ordinary reader sees no gap; a tag of the gap's width beside it brings it back."""

    def test_without_a_tag_the_gap_beside_a_crossing_wall_is_not_an_opening(self):
        summary = build_scene(extracted_for(corner_page()), 1, 1.0)['summary']
        self.assertEqual((summary['openings'], summary['wallRuns']), (0, 3))

    def test_a_tag_of_the_gap_s_width_beside_it_finds_the_opening_at_the_wall_s_face(self):
        scene = build_scene(extracted_for(corner_page(('870 @ 2040', 300, 400))), 1, 1.0)
        summary = scene['summary']
        self.assertEqual((summary['openings'], summary['doors'], summary['wallRuns']), (1, 1, 3))
        self.assertEqual(summary['openingTags'], {'found': 1, 'matched': 1, 'recovered': 1, 'atWall': 1, 'unmatchedWindows': 0, 'unmatchedDoors': 0, 'doorHeadMm': 2040.0})
        opening = opening_of(scene)
        self.assertEqual((opening['opening']['kind'], opening['opening']['source'], opening['opening']['widthMm'], opening['opening']['headMm']), ('door', 'tag', 870.0, 2040.0))
        xs = opening['positions'][0::3]
        self.assertEqual((round(min(xs) * 1000), round(max(xs) * 1000)), (100, 970))                  # from the crossing wall's face to the start of the wall
        note = ' '.join(ref['note'] for ref in opening['sourceRefs'])
        self.assertIn('the side of a wall that crosses its line', note)
        self.assertIn('found only because', note)
        text = ' '.join(scene['assumptions'])
        self.assertIn('1 of those openings stands against the side of a wall that crosses its line', text)
        self.assertNotIn('shorter than the wall reader', text)
        validate_trace_scene(scene)

    def test_the_gap_at_the_other_end_of_a_wall_is_found_the_same_way(self):
        scene = build_scene(extracted_for(corner_page(('870 @ 2040', 2100, 400), side='right')), 1, 1.0)
        self.assertEqual((scene['summary']['openings'], scene['summary']['openingTags']['atWall']), (1, 1))
        xs = opening_of(scene)['positions'][0::3]
        self.assertEqual((round(min(xs) * 1000), round(max(xs) * 1000)), (2000, 2870))

    def test_a_window_tag_finds_a_window_with_its_sill(self):
        scene = build_scene(extracted_for(corner_page(('1200H -870W ASW', 300, 400))), 1, 1.0)
        self.assertEqual((scene['summary']['openings'], scene['summary']['windows']), (1, 1))
        self.assertGreater(opening_of(scene)['opening']['sillMm'], 0)

    def test_nothing_is_found_for_a_tag_of_another_width_or_far_away_or_with_no_crossing_wall(self):
        for page in (corner_page(('1500 @ 2040', 300, 400)), corner_page(('870 @ 2040', 300, 9000)), corner_page(('870 @ 2040', 300, 2600)), corner_page(('870 @ 2040', 300, 400), with_crossing=False),
                     corner_page(('870 @ 2040', 300, 400), crossing=(0, 0, 100, 700))):          # the last crossing wall ends before it reaches the line
            summary = build_scene(extracted_for(page), 1, 1.0)['summary']
            self.assertEqual(summary['openings'], 0)
            self.assertEqual(summary['openingTags']['recovered'], 0)
            self.assertNotIn('atWall', summary['openingTags'])

    def test_something_standing_in_the_gap_is_not_a_gap(self):
        scene = build_scene(extracted_for(corner_page(('870 @ 2040', 300, 400), between=(500, 800, 600, 900))), 1, 1.0)
        self.assertEqual(scene['summary']['openings'], 0)

    def test_a_gap_the_ordinary_reader_found_is_never_found_again_and_a_tag_is_used_once(self):
        # two collinear bands with a 1000 mm gap, and a crossing wall 870 mm from the start of the left one: the one tag fits both gaps and is taken by the gap the ordinary reader found
        shapes = [(1000, 500, 2000, 600), (3000, 500, 4000, 600), (30, 0, 130, 1100)]
        page = page_with([rect_path(*shape) for shape in shapes], width=4200, height=3300, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 3)
        page['openingTags'] = tags_from_lines([{'text': '900 @ 2040', 'box': (1500, 300, 1560, 308)}])
        summary = build_scene(extracted_for(page), 1, 1.0)['summary']
        self.assertEqual((summary['openings'], summary['openingTags']['matched']), (1, 1))
        self.assertNotIn('atWall', summary['openingTags'])

    def test_a_crossing_wall_standing_inside_a_gap_that_was_found_makes_no_second_opening_over_it(self):
        # bands 1000-2000 and 3000-4000 leave a 1000 mm gap the ordinary reader finds; a crossing wall stands in it, 500 mm from the right band; a 500 mm tag points at the space between them
        shapes = [(1000, 500, 2000, 600), (3000, 500, 4000, 600), (2400, 0, 2500, 1100)]
        page = page_with([rect_path(*shape) for shape in shapes], width=4200, height=3300, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 3)
        page['openingTags'] = tags_from_lines([{'text': '500 @ 2040', 'box': (2600, 300, 2660, 308)}])
        summary = build_scene(extracted_for(page), 1, 1.0)['summary']
        self.assertEqual((summary['openings'], summary['openingTags']['recovered'], summary['openingTags']['unmatchedDoors']), (1, 0, 1))

    def test_one_tag_makes_one_opening_even_when_two_gaps_fit_it(self):
        # the wall piece between two crossing walls, each 870 mm from one end of it, and one tag between them
        shapes = [(0, 0, 100, 2000), (970, 800, 2000, 900), (2870, 0, 2970, 2000), (0, 3000, 3000, 3100)]
        page = page_with([rect_path(*shape) for shape in shapes], width=3200, height=3300, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 4)
        page['openingTags'] = tags_from_lines([{'text': '870 @ 2040', 'box': (1400, 400, 1460, 408)}])
        summary = build_scene(extracted_for(page), 1, 1.0)['summary']
        self.assertEqual((summary['openings'], summary['openingTags']['atWall'], summary['openingTags']['matched']), (1, 1, 1))

    def test_a_sheet_with_no_tags_reads_exactly_as_before(self):
        page = corner_page()
        self.assertEqual(build_scene(extracted_for(page), 1, 1.0), build_scene(extracted_for(dict(page, openingTags=[])), 1, 1.0))


def dimension_string(text, x, y):
    return {'text': text, 'valueMm': float(text.replace(',', '')), 'x': x, 'y': y, 'box': [x - 20.0, y - 4.0, x + 20.0, y + 4.0]}


def house_with_dimensions(*strings, thickness_mm=212):
    page = filled_house(thickness_mm)
    page['dimensionStrings'] = list(strings)
    return page


class DimensionCheckSceneTests(unittest.TestCase):
    """The sheet's own overall dimensions, when it prints any, are checked against the walls' overall size, and agreement is reported on the scene."""

    ABOVE = dimension_string('22580', 520, 120)      # the house is 640 x 440 points, 22,579 x 15,523 mm at 1:100
    BESIDE = dimension_string('15520', 170, 370)

    def test_strings_beside_the_house_that_match_its_size_are_reported_on_the_scene(self):
        scene = build_scene(extracted_for(house_with_dimensions(self.ABOVE, self.BESIDE)), 1, MM_PER_PT)
        self.assertEqual(scene['summary']['dimensionCheck'], {
            'checked': 2, 'page': 1,
            'agree': [{'axis': 'width', 'modelMm': 22578, 'sheetMm': 22580, 'text': '22580'}, {'axis': 'depth', 'modelMm': 15522, 'sheetMm': 15520, 'text': '15520'}]})
        validate_trace_scene(scene)

    def test_a_sheet_that_prints_no_dimension_strings_has_no_check_and_the_scene_is_as_it_was(self):
        plain = build_scene(extracted_for(filled_house(212)), 1, MM_PER_PT)
        empty = build_scene(extracted_for(house_with_dimensions()), 1, MM_PER_PT)
        self.assertNotIn('dimensionCheck', plain['summary'])
        self.assertEqual(plain, empty)

    def test_strings_that_do_not_match_are_counted_and_confirm_nothing(self):
        scene = build_scene(extracted_for(house_with_dimensions(dimension_string('18000', 520, 120))), 1, MM_PER_PT)
        self.assertEqual(scene['summary']['dimensionCheck'], {'checked': 1, 'page': 1, 'agree': []})

    def test_a_scale_that_is_wrong_by_a_factor_does_not_agree_with_the_strings(self):
        scene = build_scene(extracted_for(house_with_dimensions(self.ABOVE, self.BESIDE)), 1, MM_PER_PT / 2)
        self.assertEqual(scene['summary']['dimensionCheck']['agree'], [])

    def test_the_check_does_not_change_what_was_read(self):
        with_strings = build_scene(extracted_for(house_with_dimensions(self.ABOVE, self.BESIDE)), 1, MM_PER_PT)
        without = build_scene(extracted_for(filled_house(212)), 1, MM_PER_PT)
        for scene in (with_strings, without):
            scene['summary'].pop('dimensionCheck', None)
        self.assertEqual(with_strings, without)

    def test_stacked_floors_keep_the_ground_floor_s_check(self):
        ground = house_with_dimensions(self.ABOVE, self.BESIDE)
        first = page_with([rect_path(x, y, x + w, y + h) for x, y, w, h in [(260, 200, 300, 6), (260, 500, 300, 6), (260, 200, 6, 300), (554, 200, 6, 306)]],
                          number=2, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * 4)
        extracted = {'source': {'name': 'set.pdf', 'sha256': 'a' * 64, 'pageCount': 2}, 'pages': [ground, first]}
        stacked = stack_scenes([build_scene(extracted, 1, MM_PER_PT), build_scene(extracted, 2, MM_PER_PT)])
        self.assertEqual(stacked['summary']['dimensionCheck']['page'], 1)
        self.assertEqual([item['axis'] for item in stacked['summary']['dimensionCheck']['agree']], ['width', 'depth'])

    @staticmethod
    def many_walls(count):
        """`count` irregular horizontal wall bands, read as that many wall runs, and the two strings that match their overall size."""
        rects = []
        for i in range(count):
            x0, length, y = 100 + (i * 37) % 200, 300 + (i * 53) % 400, 80 + i * 13 + (i % 5)
            rects.append((x0, y, x0 + length, y + 6))
        page = page_with([rect_path(*r) for r in rects], height=3000.0, paint=[{'fill': True, 'fillColor': [0, 0, 0, 255]}] * len(rects))
        left, right = min(r[0] for r in rects), max(r[2] for r in rects)
        top, bottom = min(r[1] for r in rects), max(r[3] for r in rects)
        width_mm, depth_mm = round((right - left) * MM_PER_PT), round((bottom - top) * MM_PER_PT)
        strings = [dimension_string(str(width_mm), (left + right) / 2.0, top - 40), dimension_string(str(depth_mm), left - 40, (top + bottom) / 2.0)]
        page['dimensionStrings'] = strings
        return build_scene(extracted_for(page), 1, MM_PER_PT), strings, (float(left), float(top), float(right), float(bottom))

    def test_a_sheet_read_as_more_walls_than_a_plan_has_is_not_checked(self):
        # Roof sheeting read as 170 "walls": two strings that happen to match its extent would be a coincidence, and a plan is never confirmed by one. The strings do agree on their own.
        scene, strings, rect = self.many_walls(170)
        self.assertGreater(scene['summary']['wallRuns'], 150)
        self.assertEqual(len(check_dimensions(strings, rect, MM_PER_PT)['agree']), 2)
        self.assertNotIn('dimensionCheck', scene['summary'])

    def test_a_sheet_read_as_exactly_the_most_a_plan_has_is_still_checked(self):
        scene, _, _ = self.many_walls(150)
        self.assertEqual(scene['summary']['wallRuns'], 150)
        self.assertEqual([item['axis'] for item in scene['summary']['dimensionCheck']['agree']], ['width', 'depth'])

    def test_strings_on_a_tilted_sheet_turn_with_it_and_still_agree(self):
        degrees = 20.0
        page = tilted(filled_house(212), degrees)
        cx, cy = page['widthPt'] / 2.0, page['heightPt'] / 2.0
        c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
        turned = []
        for item in (self.ABOVE, self.BESIDE):
            x, y = cx + (item['x'] - cx) * c - (item['y'] - cy) * s, cy + (item['x'] - cx) * s + (item['y'] - cy) * c
            turned.append(dict(item, x=x, y=y, box=[x - 20.0, y - 4.0, x + 20.0, y + 4.0]))
        page['dimensionStrings'] = turned
        scene = build_scene_straightened(extracted_for(page), 1, MM_PER_PT)
        self.assertEqual([item['axis'] for item in scene['summary']['dimensionCheck']['agree']], ['width', 'depth'])


def house_with_dashes(count, length_pt=17.0, pitch_pt=22.7, thickness_pt=2.0, x=420.0, top=210.0, lengths=None, pitches=None):
    """The filled 212 mm house with a dashed line inside it: `count` filled bands drawn end to end down the page at x (a centre line or a portal drawn as dashes)."""
    page = filled_house(212)
    y = top
    for i in range(count):
        length = lengths[i] if lengths else length_pt
        page['paths'].append({'commands': rect_path(x, y, x + thickness_pt, y + length), 'fill': True, 'fillColor': [0, 0, 0, 255]})
        y += length + ((pitches[i] if pitches else pitch_pt - length_pt))
    return page


class DashedLineTests(unittest.TestCase):
    """A dashed line (a centre line, a portal or a hidden line) is a row of equal short thin bands on one line; it is not a run of walls."""

    HOUSE_WALLS = 8

    def read(self, page):
        scene = build_scene(extracted_for(page), 1, MM_PER_PT)
        return scene['summary']

    def test_a_dashed_line_of_equal_thin_pieces_is_not_read_as_walls(self):
        summary = self.read(house_with_dashes(8))
        self.assertEqual(summary['wallRuns'], self.HOUSE_WALLS)
        self.assertEqual(summary['excludedRegularArray'], 8)

    def test_the_house_alone_reads_as_it_did(self):
        summary = self.read(filled_house(212))
        self.assertEqual((summary['wallRuns'], summary['excludedRegularArray']), (self.HOUSE_WALLS, 0))

    def test_pieces_as_thick_as_the_walls_are_wall_piers_and_are_kept(self):
        summary = self.read(house_with_dashes(8, thickness_pt=212 / MM_PER_PT))
        self.assertEqual(summary['wallRuns'], self.HOUSE_WALLS + 8)

    def test_three_dashes_are_too_few_to_be_a_dashed_line(self):
        self.assertEqual(self.read(house_with_dashes(3))['wallRuns'], self.HOUSE_WALLS + 3)

    def test_pieces_at_an_uneven_pitch_are_kept(self):
        pitches = [5.7, 20.0, 5.7, 31.0, 5.7, 12.0, 5.7, 25.0]
        summary = self.read(house_with_dashes(8, pitches=pitches))
        self.assertEqual(summary['wallRuns'], self.HOUSE_WALLS + 8)

    def test_pieces_of_uneven_length_are_kept(self):
        summary = self.read(house_with_dashes(8, lengths=[17, 30, 17, 44, 17, 25, 17, 36], pitch_pt=0, pitches=[5.7] * 8))
        self.assertEqual(summary['wallRuns'], self.HOUSE_WALLS + 8)

    def test_long_pieces_are_walls_not_dashes(self):
        # 2.4 m pieces (68 pt) with 200 mm between: a row of wall panels, not dashes.
        summary = self.read(house_with_dashes(4, length_pt=68.0, pitch_pt=73.7, top=160.0))
        self.assertEqual(summary['wallRuns'], self.HOUSE_WALLS + 4)


class ContainedBandTests(unittest.TestCase):
    """A band lying wholly inside a longer wall band is the same wall drawn twice (a centre line, a second outline, a run of dashes as thick as the wall), not another wall."""

    def read(self, extra):
        page = filled_house(212)
        for x, y, w, h in extra:
            page['paths'].append({'commands': rect_path(x, y, x + w, y + h), 'fill': True, 'fillColor': [0, 0, 0, 255]})
        return build_scene(extracted_for(page), 1, MM_PER_PT)['summary']

    def test_a_piece_inside_a_wall_is_dropped_and_counted(self):
        # The left wall is 200..206 wide and 150..590 down the page; a piece of the same thickness, 1 pt off its line (not merged with it), lies inside it.
        t = 212 / MM_PER_PT
        summary = self.read([(201.0, 300, t, 40)])
        self.assertEqual((summary['wallRuns'], summary['excludedRegularArray']), (8, 1))

    def test_a_row_of_pieces_as_thick_as_the_wall_inside_it_is_dropped_too(self):
        t = 212 / MM_PER_PT
        summary = self.read([(201.0, 200 + 30 * i, t, 20) for i in range(8)])
        self.assertEqual((summary['wallRuns'], summary['excludedRegularArray']), (8, 8))

    def test_a_piece_beside_the_far_end_of_a_wall_made_of_several_pieces_is_inside_it(self):
        # Three abutting pieces are one wall (a merged band keeps its first piece's rectangle, so the whole wall, not that rectangle, is what the piece is judged against); the piece is 1 pt off the wall's line, so it is not merged.
        t = 212 / MM_PER_PT
        summary = self.read([(230, 300, 100, t), (330, 300, 100, t), (430, 300, 100, t), (460, 301.0, 40, t)])
        self.assertEqual((summary['wallRuns'], summary['excludedRegularArray']), (9, 1))

    def test_a_wall_that_only_touches_another_is_kept(self):
        # A partition from the middle of the top wall down to the middle of the bottom wall touches both and is inside neither.
        summary = self.read([(500, 150 + 212 / MM_PER_PT, 212 / MM_PER_PT, 200)])
        self.assertEqual(summary['wallRuns'], 9)

    def test_a_piece_that_sticks_out_sideways_by_more_than_the_tolerance_is_kept(self):
        t = 212 / MM_PER_PT
        summary = self.read([(204, 300, t, 40)])      # inside the left wall's length, but 4 pt (141 mm) off its line
        self.assertEqual(summary['wallRuns'], 9)

    def test_two_equal_pieces_over_each_other_are_not_both_dropped(self):
        t = 212 / MM_PER_PT
        summary = self.read([(300, 250, 100, t), (300, 251, 100, t)])     # each lies inside the other: neither is longer, so both stay
        self.assertEqual(summary['wallRuns'], 10)

    def test_a_wall_that_sticks_out_past_the_end_of_another_is_kept(self):
        t = 212 / MM_PER_PT
        summary = self.read([(204, 500, t, 200)])     # beside the left wall's line, from inside it (it ends at 590) down past its end
        self.assertEqual(summary['wallRuns'], 9)


# A window symbol drawn as glazing: parallel lines across the gap, between the jambs. Four lines, 40 mm apart, in a 150 mm wall, at 1 mm per point. The gap is 1500 mm
# (wider than the 1200 mm the older paired-line window reader looks at), so that reader has nothing to say and the new one is what is tested.
GLAZING_LINES = [(10, 1000, 2500), (50, 1000, 2500), (90, 1000, 2500), (130, 1000, 2500)]
STROKE = {'fill': False, 'stroke': True}
BLACK = {'fill': True, 'fillColor': [0, 0, 0, 255]}
GLAZED_GAP = {'axis': 'h', 'perp': 75.0, 'a': 1000.0, 'b': 2500.0, 'thicknessMm': 150.0, 'widthMm': 1500.0}


def glazed_page(lines=GLAZING_LINES, gap_end=2500, number=1, extra=(), extra_paint=()):
    """A 150 mm wall (y 0 to 150) with a gap from x 1000 to `gap_end` (1500 mm by default) and the given (y, from, to) stroked lines drawn across it, plus any extra paths with their paint."""
    paths = [rect_path(0, 0, 1000, 150), rect_path(gap_end, 0, gap_end + 1000, 150)] + [[['M', x0, y], ['L', x1, y]] for y, x0, x1 in lines] + list(extra)
    paint = [BLACK] * 2 + [STROKE] * len(lines) + list(extra_paint)
    return page_with(paths, width=gap_end + 1200, height=1400, number=number, paint=paint)


def opening_info(scene):
    return next(o for o in scene['objects'] if o['category'] == 'opening')['opening']


def widen(lines, end):
    return [(y, x0, end) for y, x0, _ in lines]


class GlazedWindowTests(unittest.TestCase):
    """A gap that no tag and no swing arc speaks for is a window when at least four separate lines are drawn across it, between its jambs, and nothing in it is wall-coloured. Anything less stays not classified."""

    def read(self, page):
        scene = build_scene(extracted_for(page), 1, 1.0)
        validate_trace_scene(scene)
        return scene

    def test_four_glazing_lines_between_the_jambs_make_the_gap_a_window_and_the_scene_says_so(self):
        scene = self.read(glazed_page())
        summary = scene['summary']
        self.assertEqual((summary['openings'], summary['windows'], summary['doors'], summary['unclassifiedOpenings']), (1, 1, 0, 0))
        self.assertEqual(summary['glazingWindows'], 1)
        self.assertEqual(summary['ruleConfirmedWindows'], 0)      # the paired-line reader did not confirm it: the new reader did
        info = opening_info(scene)
        self.assertEqual((info['kind'], info['source'], info['widthMm'], info['sillMm']), ('window', 'rule', 1500.0, 0.0))      # no tag: no sill is invented
        note = next(o for o in scene['objects'] if o['category'] == 'opening')['sourceRefs'][0]['note']
        self.assertIn('Classified as a window', note)
        self.assertIn('4 separate lines', note)
        self.assertIn('sliding glass door', note)       # what else would look the same
        self.assertIn('1 of the 1 openings is classified as a window only because', ' '.join(scene['assumptions']))
        self.assertEqual(summary['openings'], summary['doors'] + summary['windows'] + summary['unclassifiedOpenings'])

    def test_fewer_than_four_lines_leave_the_gap_not_classified(self):
        for lines in (GLAZING_LINES[:3], GLAZING_LINES[:2], []):
            scene = self.read(glazed_page(lines))
            self.assertEqual((scene['summary']['windows'], scene['summary']['unclassifiedOpenings']), (0, 1), len(lines))
            self.assertNotIn('glazingWindows', scene['summary'])
            self.assertEqual(opening_info(scene)['source'], 'none')
            self.assertNotIn('classified as a window only because', ' '.join(scene['assumptions']))

    def test_lines_that_run_on_past_the_gap_are_wall_faces_not_glazing(self):
        # a wall face or a facade line passes straight over the opening and carries on past its jambs: it says nothing about what is in the gap
        for lines in ([(y, x0 - 400, x1 + 400) for y, x0, x1 in GLAZING_LINES], [(y, x0, x1 + 300) for y, x0, x1 in GLAZING_LINES], [(y, x0 - 300, x1) for y, x0, x1 in GLAZING_LINES]):
            self.assertEqual(self.read(glazed_page(lines))['summary']['windows'], 0)
        # one run-on line leaves three glazing lines, which is not enough
        mixed = GLAZING_LINES[:3] + [(130, 600, 2900)]
        self.assertEqual(self.read(glazed_page(mixed))['summary']['windows'], 0)
        # a jamb stroke a little proud of the wall (under 2 points) is still the window's own
        self.assertEqual(self.read(glazed_page([(y, x0 - 1.5, x1 + 1.5) for y, x0, x1 in GLAZING_LINES]))['summary']['windows'], 1)

    def test_a_line_must_cover_most_of_the_gap_and_lines_a_few_millimetres_apart_are_one_track(self):
        short = GLAZING_LINES[:3] + [(130, 1000, 1500)]                                  # 500 of 1500 mm
        self.assertEqual(self.read(glazed_page(short))['summary']['windows'], 0)
        mostly = GLAZING_LINES[:3] + [(130, 1000, 2250)]                                 # 1250 of 1500 mm: 83 percent
        self.assertEqual(self.read(glazed_page(mostly))['summary']['windows'], 1)
        # two doubled strokes (10 and 18, 90 and 98 mm) are two tracks, not four
        self.assertEqual(self.read(glazed_page([(y, 1000, 2500) for y in (10, 18, 90, 98)]))['summary']['windows'], 0)
        self.assertEqual(self.read(glazed_page([(y, 1000, 2500) for y in (10, 18, 50, 90, 98)]))['summary']['windows'], 0)       # three tracks
        self.assertEqual(self.read(glazed_page([(y, 1000, 2500) for y in (10, 18, 50, 90, 98, 130)]))['summary']['windows'], 1)  # four

    def test_a_swing_arc_or_a_tag_decides_before_glazing_does(self):
        arc = quarter_arc((1000, 150), (2400, 150), (1000, 1550))
        door = self.read(glazed_page(extra=[arc], extra_paint=[STROKE]))
        self.assertEqual((door['summary']['doors'], door['summary']['windows']), (1, 0))
        self.assertNotIn('glazingWindows', door['summary'])
        self.assertEqual(opening_info(door)['source'], 'arc')
        tagged = glazed_page()
        tagged['openingTags'] = tags_from_lines([{'text': '1500 @ 2040', 'box': (1700.0, 400.0, 1760.0, 408.0)}])
        scene = self.read(tagged)
        self.assertEqual((scene['summary']['doors'], scene['summary']['windows']), (1, 0))
        self.assertEqual(opening_info(scene)['source'], 'tag')
        self.assertNotIn('glazingWindows', scene['summary'])

    def test_a_gap_wider_than_the_widest_window_seen_is_never_classified(self):
        # a sliding glass door is drawn with the same glazing lines as a window: width is the only difference the drawing gives, so the limit is the widest window met (1510 mm) with a margin
        for width, windows in ((1500, 1), (1600, 1), (1700, 0), (2400, 0)):
            end = 1000 + width
            self.assertEqual(self.read(glazed_page(widen(GLAZING_LINES, end), gap_end=end))['summary']['windows'], windows, width)
        gap = dict(GLAZED_GAP, b=1400.0)       # 400 mm is under the narrowest opening the readers report
        self.assertEqual(glazing_windows(glazed_page(widen(GLAZING_LINES, 1400), gap_end=1400), [gap], 1.0), {})

    def test_wall_coloured_fill_over_the_gap_means_a_wall_piece_not_a_window(self):
        # the lines of a window frame can run on behind a wall pier read as a gap: a gap that is mostly black or grey is wall
        for colour in ([0, 0, 0, 255], [128, 128, 128, 255], [150, 150, 150, 255]):
            page = glazed_page(extra=[rect_path(1000, 0, 2500, 150)], extra_paint=[{'fill': True, 'fillColor': colour}])
            self.assertEqual(glazing_windows(page, [GLAZED_GAP], 1.0), {}, colour)
        # a pier drawn as two stacked rectangles is one pier
        stacked = glazed_page(extra=[rect_path(1000, 0, 2500, 70), rect_path(1000, 70, 2500, 150)], extra_paint=[BLACK, BLACK])
        self.assertEqual(glazing_windows(stacked, [GLAZED_GAP], 1.0), {})
        for colour in ([255, 255, 255, 255], [210, 235, 240, 255]):          # white or pale blue glass is not wall
            page = glazed_page(extra=[rect_path(1000, 10, 2500, 130)], extra_paint=[{'fill': True, 'fillColor': colour}])
            self.assertEqual(glazing_windows(page, [GLAZED_GAP], 1.0), {0: 4}, colour)
        thin = glazed_page(extra=[rect_path(1000, 70, 2500, 72)], extra_paint=[BLACK])      # a line drawn as a thin black rectangle is not a wall piece
        self.assertEqual(glazing_windows(thin, [GLAZED_GAP], 1.0), {0: 4})

    def test_lines_that_belong_to_a_dark_filled_shape_are_not_glazing(self):
        bars = [[['M', 1000, y], ['L', 2500, y], ['L', 2500, y + 36], ['L', 1000, y + 36], ['Z']] for y in (10, 114)]      # two outlined bars, each under half the gap's thickness: four edges in the gap, at 10, 46, 114 and 150
        walls = [rect_path(0, 0, 1000, 150), rect_path(2500, 0, 3500, 150)]
        for colour, expected in (([0, 0, 0, 255], {}), ([128, 128, 128, 255], {}), ([255, 255, 255, 255], {0: 4})):      # filled white they are glass panes: every edge is a line
            page = page_with(walls + bars, width=3700, height=1400, paint=[BLACK, BLACK] + [{'fill': True, 'fillColor': colour, 'stroke': True}] * 2)
            self.assertEqual(glazing_windows(page, [GLAZED_GAP], 1.0), expected, colour)

    def test_a_curve_is_never_taken_for_a_straight_glazing_line(self):
        # a half circle written as a curve has an axis-aligned chord across the gap; the chord is not a line anyone drew
        halves = [[['M', 1000, y], ['C', 1000, y + 400, 2500, y + 400, 2500, y]] for y in (10, 50, 90, 130)]
        page = page_with([rect_path(0, 0, 1000, 150), rect_path(2500, 0, 3500, 150)] + halves, width=3700, height=1400, paint=[BLACK, BLACK] + [STROKE] * 4)
        self.assertEqual(glazing_windows(page, [GLAZED_GAP], 1.0), {})

    def test_a_page_that_records_no_paint_gives_no_glazing_evidence(self):
        page = glazed_page()
        self.assertEqual(glazing_windows(page, [GLAZED_GAP], 1.0), {0: 4})
        for record in page['paths']:
            record.pop('fill', None), record.pop('fillColor', None), record.pop('stroke', None)
        self.assertEqual(glazing_windows(page, [GLAZED_GAP], 1.0), {})

    def test_only_sheets_with_dark_poche_walls_are_read_this_way(self):
        # Glazing lines on a sheet whose walls are outlines or tints are themselves read as paired wall lines, so no real sheet reaches the reader; the gate is checked by offering
        # evidence anyway (a stand-in reader that always finds four tracks) and seeing that only the dark poche sheet takes it.
        def sheet(paint, lines=()):
            return page_with([rect_path(0, 0, 1000, 150), rect_path(2500, 0, 6500, 150), rect_path(0, 1200, 6500, 1350), rect_path(0, 0, 150, 1350), rect_path(6350, 0, 6500, 1350)]
                             + [[['M', x0, y], ['L', x1, y]] for y, x0, x1 in lines], width=7000, height=1600, paint=[paint] * 5 + [STROKE] * len(lines))
        offered = lambda page, gaps, mm_per_pt: {index: 4 for index in range(len(gaps))}
        with patch('xray.plan_trace.glazing_windows', side_effect=offered):
            dark = build_scene(extracted_for(sheet(BLACK)), 1, 1.0)
            tinted = build_scene(extracted_for(sheet({'fill': True, 'fillColor': [190, 190, 190, 255]})), 1, 1.0)
            outline = build_scene(extracted_for(sheet(STROKE)), 1, 1.0)
        self.assertEqual((dark['summary']['readMode'], dark['summary']['openings'], dark['summary']['windows']), ('poche', 1, 1))
        self.assertEqual((tinted['summary']['readMode'], tinted['summary']['openings'], tinted['summary']['windows']), ('tinted', 1, 0))
        self.assertEqual((outline['summary']['readMode'], outline['summary']['openings'], outline['summary']['windows']), ('outline', 1, 0))
        # and on the real reader the same dark sheet reads the window from its lines
        real = build_scene(extracted_for(sheet(BLACK, GLAZING_LINES)), 1, 1.0)
        self.assertEqual((real['summary']['readMode'], real['summary']['openings'], real['summary']['windows']), ('poche', 1, 1))

    def test_stacked_floors_add_their_glazing_windows_up(self):
        extracted = {'source': {'name': 'set.pdf', 'sha256': 'a' * 64, 'pageCount': 2}, 'pages': [glazed_page(number=1), glazed_page(number=2)]}
        stacked = stack_scenes([build_scene(extracted, 1, 1.0), build_scene(extracted, 2, 1.0)])
        self.assertEqual((stacked['summary']['windows'], stacked['summary']['glazingWindows']), (2, 2))
        validate_trace_scene(stacked)
        plain = build_scene(extracted_for(glazed_page([])), 1, 1.0)
        self.assertNotIn('glazingWindows', stack_scenes([plain])['summary'])


def shorthand_page(*tags, arcs=()):
    """door_page's 1000 mm gap, with the shorthand tags read from the given (text, x, y) lines placed on the sheet (a width and its CSD code are two lines)."""
    page = door_page(list(arcs))
    page['openingTags'] = shorthand_tags_from_lines([{'text': text, 'box': (x, y, x + 60.0, y + 8.0)} for text, x, y in tags])
    return page


class ShorthandOpeningSceneTests(unittest.TestCase):
    """A sheet whose openings are tagged in the drawing office's shorthand ("12-10asw", "21-10SD", "1000" then "CSD"): a tag beside a gap of about its width gives the opening its kind and size, and never makes a gap."""

    def read(self, page):
        scene = build_scene(extracted_for(page), 1, 1.0)
        validate_trace_scene(scene)
        return scene

    def test_a_shorthand_window_tag_makes_the_opening_a_window_with_a_sill_and_the_summary_says_how_the_tags_were_read(self):
        scene = self.read(shorthand_page(('12-10asw', 1400, 400)))
        summary = scene['summary']
        self.assertEqual((summary['openings'], summary['windows'], summary['doors'], summary['unclassifiedOpenings']), (1, 1, 0, 0))
        self.assertEqual(summary['openingTags'], {'found': 1, 'matched': 1, 'recovered': 0, 'shorthand': 1, 'unmatchedWindows': 0, 'unmatchedDoors': 0, 'doorHeadMm': None})
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['source'], info['headMm'], info['sillMm'], info['statedWidthMm'], info['statedHeightMm'], info['tag']),
                         ('window', 'tag', 2100.0, 900.0, 1000.0, 1200.0, '12-10asw'))
        self.assertEqual(levels(scene, 'window-1'), (0.9, 2.1))
        self.assertEqual(levels(scene, 'sill-1'), (0.0, 0.9))
        note = ' '.join(ref['note'] for ref in opening_of(scene)['sourceRefs'])
        self.assertIn('"12-10asw"', note)
        self.assertIn('sliding window', note)
        self.assertEqual(opening_of(scene)['sourceRefs'][1]['evidenceState'], 'dimensioned')
        text = ' '.join(scene['assumptions'])
        self.assertIn("the sheet's shorthand tags", text)
        self.assertIn('decimetres', text)
        self.assertIn('1 of the 1 openings take their kind and size from', text)

    def test_a_sectional_door_tag_makes_a_door_of_its_own_height_that_sets_no_head_for_the_sheet(self):
        scene = self.read(shorthand_page(('21-10SD', 1400, 400)))
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['source'], info['headMm'], info['sillMm'], info['statedWidthMm'], info['statedHeightMm']), ('door', 'tag', 2100.0, 0.0, 1000.0, 2100.0))
        self.assertIsNone(scene['summary']['openingTags']['doorHeadMm'])
        self.assertIn('sets no head for the sheet', ' '.join(scene['assumptions']))

    def test_a_roller_or_panelift_door_tag_beside_no_opening_does_not_move_a_window_s_head_but_an_ordinary_door_tag_does(self):
        window = ('12-10asw', 1400, 400)
        for far_door in (('30-30roller door', 1400, 900), ('21-48panelift door', 1400, 900), ('21-24SD', 1400, 900)):
            scene = self.read(shorthand_page(window, far_door))
            self.assertEqual((opening_of(scene)['opening']['headMm'], opening_of(scene)['opening']['sillMm']), (2100.0, 900.0), far_door[0])
            self.assertIsNone(scene['summary']['openingTags']['doorHeadMm'])
            self.assertEqual((scene['summary']['openingTags']['found'], scene['summary']['openingTags']['unmatchedDoors']), (2, 1))
        ordinary = self.read(shorthand_page(window, ('20-24ASD', 1400, 900)))
        self.assertEqual((opening_of(ordinary)['opening']['headMm'], opening_of(ordinary)['opening']['sillMm']), (2000.0, 800.0))
        self.assertEqual(ordinary['summary']['openingTags']['doorHeadMm'], 2000.0)

    def test_a_width_with_a_cavity_sliding_door_code_gives_a_door_that_states_no_height_and_takes_the_default_head(self):
        scene = self.read(shorthand_page(('1000', 1400, 400), ('CSD', 1400, 410)))
        summary = scene['summary']
        self.assertEqual((summary['doors'], summary['unclassifiedOpenings']), (1, 0))
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['source'], info['headMm'], info['sillMm'], info['statedWidthMm'], info['tag']), ('door', 'tag', 2100.0, 0.0, 1000.0, '1000 CSD'))
        self.assertNotIn('statedHeightMm', info)
        note = ' '.join(ref['note'] for ref in opening_of(scene)['sourceRefs'])
        self.assertIn('cavity sliding door', note)
        self.assertIn('no height stated', note)
        self.assertIn('the tag states no height', note)
        self.assertEqual(summary['openingTags']['shorthand'], 1)

    def test_the_opening_carries_how_the_sheet_tagged_it_its_code_and_the_type_the_code_usually_means(self):
        # So the view can show each tag beside its opening (Ruffles page 20: "12-30asw" and "30-30roller door").
        window = opening_of(self.read(shorthand_page(('12-10asw', 1400, 400))))['opening']
        self.assertEqual((window['tag'], window['tagForm'], window['tagCode'], window['tagType']), ('12-10asw', 'shorthand', 'ASW', 'sliding window'))
        door = opening_of(self.read(shorthand_page(('21-10SD', 1400, 400))))['opening']
        self.assertEqual((door['tagForm'], door['tagCode'], door['tagType']), ('shorthand', 'SD', 'sectional door'))
        printed_page = door_page([])
        printed_page['openingTags'] = tags_from_lines([{'text': '1200H -1000W ASW', 'box': (1400.0, 400.0, 1460.0, 408.0)}])
        printed = opening_of(self.read(printed_page))['opening']
        self.assertEqual((printed['tagForm'], printed['tagCode']), ('printed', 'ASW'))
        self.assertNotIn('tagType', printed)
        marked_page = door_page([])
        marked_page['openingTags'] = tags_from_marks([{'text': 'D1', 'box': (1400.0, 400.0, 1412.0, 408.0)}], {'D1': {'kind': 'door', 'widthMm': 1000.0, 'heightMm': 2100.0, 'type': 'HINGED DOOR'}})
        marked = opening_of(self.read(marked_page))['opening']
        self.assertEqual((marked['tagForm'], marked['tagCode']), ('schedule', 'D1'))
        plain = opening_of(self.read(shorthand_page()))['opening']
        for key in ('tag', 'tagForm', 'tagCode', 'tagType'):
            self.assertNotIn(key, plain)

    def test_a_roller_door_taller_than_the_walls_keeps_its_stated_height_and_its_note_says_the_head_is_drawn_under_their_top(self):
        scene = self.read(shorthand_page(('30-10roller door', 1400, 400)))
        info = opening_of(scene)['opening']
        self.assertEqual((info['kind'], info['statedHeightMm'], info['headMm'], info['tagType']), ('door', 3000.0, 2600.0, 'roller door'))
        note = ' '.join(ref['note'] for ref in opening_of(scene)['sourceRefs'])
        self.assertIn('Head 2600 mm: the stated 3000 mm is taller than the walls, which are drawn 2700 mm high', note)
        self.assertNotIn('the stated door height', note)
        # A door no taller than the walls keeps the old wording.
        ordinary = ' '.join(ref['note'] for ref in opening_of(self.read(shorthand_page(('21-10SD', 1400, 400))))['sourceRefs'])
        self.assertIn('Head 2100 mm, the stated door height.', ordinary)

    def test_a_shorthand_tag_never_makes_an_opening_where_the_wall_reader_saw_none(self):
        # the same wall piece and gap that a printed door tag brings back (see TaggedOpeningRecoveryTests)
        stub = stub_page()
        stub['openingTags'] = shorthand_tags_from_lines([{'text': '21-09SD', 'box': (1300.0, 400.0, 1360.0, 408.0)}])
        scene = self.read(stub)
        self.assertEqual((scene['summary']['openings'], scene['summary']['wallRuns']), (0, 2))
        self.assertEqual(scene['summary']['openingTags'], {'found': 1, 'matched': 0, 'recovered': 0, 'shorthand': 1, 'unmatchedWindows': 0, 'unmatchedDoors': 1, 'doorHeadMm': None})
        corner = corner_page()
        corner['openingTags'] = shorthand_tags_from_lines([{'text': '21-09SD', 'box': (300.0, 400.0, 360.0, 408.0)}])
        scene = self.read(corner)
        self.assertEqual((scene['summary']['openings'], scene['summary']['wallRuns']), (0, 3))
        self.assertEqual(scene['summary']['openingTags']['unmatchedDoors'], 1)
        self.assertIn('missing from this model', ' '.join(scene['assumptions']))

    def test_a_shorthand_tag_of_another_width_or_far_from_every_opening_is_counted_and_said(self):
        for tag in (('12-30asw', 1400, 400), ('12-10asw', 1400, 9000)):
            scene = self.read(shorthand_page(tag))
            summary = scene['summary']
            self.assertEqual((summary['openings'], summary['windows'], summary['unclassifiedOpenings'], summary['openingTags']['matched'], summary['openingTags']['unmatchedWindows']), (1, 0, 1, 0, 1))
            self.assertNotIn('window-1', [o['id'] for o in scene['objects']])
        # far from every opening: the window is missing from the model
        far = self.read(shorthand_page(('12-10asw', 1400, 9000)))
        self.assertIn('that window or door is missing from this model', ' '.join(far['assumptions']))
        self.assertNotIn('besideWindows', far['summary']['openingTags'])

    def test_a_tag_beside_an_opening_of_another_width_is_not_called_missing_because_its_opening_is_in_the_model(self):
        # a 3000 mm tag 350 mm from the 1000 mm gap: the gap is in the model (not classified); the tag sizes nothing, and the model must not say a window is missing
        scene = self.read(shorthand_page(('12-30asw', 1400, 400)))
        tags = scene['summary']['openingTags']
        self.assertEqual((tags['unmatchedWindows'], tags['besideWindows']), (1, 1))
        self.assertNotIn('besideDoors', tags)
        text = ' '.join(scene['assumptions'])
        self.assertNotIn('that window or door is missing from this model', text)
        self.assertIn('1 tag stands within 1500 mm of an opening the engine found but states another width, so it sizes nothing: either that opening is its, measured differently', text)
        # the same holds for a printed tag
        printed = build_scene(extracted_for(tagged_page(('900H -3000W ASW', 1400, 400))), 1, 1.0)
        self.assertEqual(printed['summary']['openingTags']['besideWindows'], 1)
        self.assertNotIn('that window or door is missing from this model', ' '.join(printed['assumptions']))
        # one beside and one far: one is said beside, the other missing
        both = self.read(shorthand_page(('12-30asw', 1400, 400), ('21-24SD', 1400, 9000)))
        tags = both['summary']['openingTags']
        self.assertEqual((tags['unmatchedWindows'], tags['unmatchedDoors'], tags['besideWindows']), (1, 1, 1))
        text = ' '.join(both['assumptions'])
        self.assertIn('1 tag sits away from every opening the engine found: that window or door is missing from this model', text)
        self.assertIn('1 tag stands within 1500 mm of an opening', text)
        stacked = stack_scenes([scene])
        self.assertEqual(stacked['summary']['openingTags']['besideWindows'], 1)

    def test_the_type_a_shorthand_code_names_is_said_to_be_read_from_the_code_not_stated(self):
        scene = self.read(shorthand_page(('21-10SD', 1400, 400)))
        note = opening_of(scene)['sourceRefs'][0]['note']
        self.assertIn('a door by its code "SD", which usually means a sectional door', note)
        self.assertNotIn('(sectional door,', note)
        text = ' '.join(scene['assumptions'])
        self.assertIn('the sheet prints no legend', text)
        self.assertNotIn('is a sectional door', text)

    def test_a_shorthand_tag_is_the_source_of_an_opening_a_swing_arc_agrees_with_and_a_gap_with_no_tag_stays_not_classified(self):
        arc = quarter_arc((1000, 100), (1900, 100), (1000, 1000))
        scene = self.read(shorthand_page(('21-10SD', 1400, 400), arcs=[arc]))
        self.assertEqual((scene['summary']['doors'], opening_of(scene)['opening']['source']), (1, 'tag'))       # a tag beats an arc, as a printed one does
        plain = self.read(shorthand_page())
        self.assertEqual((plain['summary']['doors'], plain['summary']['unclassifiedOpenings']), (0, 1))
        self.assertNotIn('shorthand', plain['summary']['openingTags'])

    def test_stacked_floors_add_their_shorthand_tags_up(self):
        extracted = {'source': {'name': 'set.pdf', 'sha256': 'a' * 64, 'pageCount': 2}, 'pages': [dict(shorthand_page(('12-10asw', 1400, 400)), page=1), dict(shorthand_page(('21-10SD', 1400, 400)), page=2)]}
        stacked = stack_scenes([build_scene(extracted, 1, 1.0), build_scene(extracted, 2, 1.0)])
        self.assertEqual(stacked['summary']['openingTags']['shorthand'], 2)
        self.assertEqual((stacked['summary']['windows'], stacked['summary']['doors']), (1, 1))
        validate_trace_scene(stacked)
        printed = build_scene(extracted_for(tagged_page(('900H -1000W ASW', 1400, 400))), 1, 1.0)
        self.assertNotIn('shorthand', stack_scenes([printed])['summary']['openingTags'])


if __name__ == '__main__':
    unittest.main()
