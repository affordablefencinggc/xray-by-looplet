"""The window and door tags printed on a sheet: reading them, matching them to the traced openings, and the heights they give."""
import unittest

from xray.opening_tags import door_head_mm, match_tags, opening_levels, read_page_tags, tags_from_lines


def line(text, x, y, width=60.0, height=8.0):
    return {'text': text, 'box': (x, y, x + width, y + height)}


GAP = {'axis': 'h', 'perp': 50.0, 'a': 1000.0, 'b': 1870.0, 'thicknessMm': 100.0, 'widthMm': 870.0}


class ReadingTagTests(unittest.TestCase):
    def test_a_window_tag_gives_its_size_and_a_sliding_door_code_makes_it_a_door(self):
        window, door = tags_from_lines([line('900H -600W ASW', 100, 100), line('2100H -2400W ASD', 400, 100)])
        self.assertEqual((window['kind'], window['widthMm'], window['heightMm'], window['code']), ('window', 600.0, 900.0, 'ASW'))
        self.assertEqual((door['kind'], door['widthMm'], door['heightMm'], door['code']), ('door', 2400.0, 2100.0, 'ASD'))

    def test_a_door_tag_on_one_line_or_two_gives_the_same_door(self):
        one, two = tags_from_lines([line('870 @ 2040', 100, 100, 50), line('870', 400, 100, 20), line('@ 2040', 400, 110, 40)])
        for tag in (one, two):
            self.assertEqual((tag['kind'], tag['widthMm'], tag['heightMm']), ('door', 870.0, 2040.0))
        self.assertEqual(len(tags_from_lines([line('870', 400, 100, 20), line('@ 2040', 400, 110, 40)])), 1)

    def test_a_tag_is_placed_at_the_centre_of_its_text(self):
        (tag,) = tags_from_lines([line('870', 400, 100, 20, 8), line('@ 2040', 400, 110, 40, 8)])
        self.assertAlmostEqual(tag['x'], 420.0, delta=0.01)
        self.assertAlmostEqual(tag['y'], 109.0, delta=0.01)

    def test_other_text_is_not_a_tag(self):
        lines = [line(text, 100 + 10 * i, 100) for i, text in enumerate(['1200H', 'ROBE', '700 V', 'FLOOR PLAN', '900V', '2040', '@', '@ 2040', '12H -10W ASW', '5000H -600W ASW',
                                                                          '2400 @ 9000', '300 @ 2040', 'ISSUE 11/06/2026 H CONSTRUCTION'])]
        self.assertEqual(tags_from_lines(lines), [])

    def test_two_lines_far_apart_are_not_one_door_tag(self):
        self.assertEqual(tags_from_lines([line('870', 100, 100, 20), line('@ 2040', 5000, 4000, 40)]), [])

    def test_a_window_code_that_is_not_known_follows_the_height(self):
        short, tall = tags_from_lines([line('1200H -1510W', 100, 100), line('2100H -900W', 400, 100)])
        self.assertEqual((short['kind'], tall['kind']), ('window', 'door'))

    def test_a_page_of_text_is_read_through_its_character_boxes(self):
        class Textpage:
            text = 'ROBE\r\n900H -600W ASW\r\n870\r\n@ 2040\r\n'

            def get_text_range(self):
                return self.text

            def get_charbox(self, index, loose=False):
                return (float(index), 10.0, float(index) + 1.0, 18.0)

        tags = read_page_tags(Textpage(), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))
        self.assertEqual([(tag['kind'], tag['widthMm'], tag['heightMm']) for tag in tags], [('window', 600.0, 900.0), ('door', 870.0, 2040.0)])


class MatchingTagTests(unittest.TestCase):
    def test_a_tag_of_about_the_width_that_sits_beside_the_opening_belongs_to_it(self):
        tag = tags_from_lines([line('870 @ 2040', 1400, 600, 60)])[0]
        assigned, left = match_tags([tag], [GAP], 1.0)
        self.assertEqual(assigned, {0: tag})
        self.assertEqual(left, [])

    def test_a_tag_of_another_width_or_far_away_belongs_to_no_opening(self):
        wide = tags_from_lines([line('1200H -1510W ASW', 1400, 600, 60)])[0]
        far = tags_from_lines([line('870 @ 2040', 1400, 5000, 60)])[0]
        for tag in (wide, far):
            assigned, left = match_tags([tag], [GAP], 1.0)
            self.assertEqual((assigned, left), ({}, [tag]))

    def test_the_stated_width_may_differ_from_the_gap_by_a_little_but_not_a_lot(self):
        near = tags_from_lines([line('820 @ 2040', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([near], [dict(GAP, widthMm=912.0, b=1912.0)], 1.0)[0], {0: near})
        off = tags_from_lines([line('820 @ 2040', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([off], [dict(GAP, widthMm=1010.0, b=2010.0)], 1.0)[0], {})

    def test_the_nearest_pair_is_settled_first_and_each_opening_and_tag_is_used_once(self):
        second = dict(GAP, a=3000.0, b=3870.0)
        near_second = tags_from_lines([line('870 @ 2040', 3300, 400, 60)])[0]
        near_first = tags_from_lines([line('870 @ 2040', 1300, 400, 60)])[0]
        assigned, left = match_tags([near_second, near_first], [GAP, second], 1.0)
        self.assertEqual(assigned, {0: near_first, 1: near_second})
        self.assertEqual(left, [])
        # three tags for two openings: the extra one is left over
        extra = tags_from_lines([line('870 @ 2040', 2100, 400, 60)])[0]
        assigned, left = match_tags([near_second, near_first, extra], [GAP, second], 1.0)
        self.assertEqual(len(assigned), 2)
        self.assertEqual(left, [extra])

    def test_a_long_label_is_near_an_opening_by_its_nearest_end_not_its_middle(self):
        label = tags_from_lines([line('870 @ 2040', 1850, 100, 1200)])[0]       # its middle is 580 points along from the gap, its near end is on it
        self.assertEqual(match_tags([label], [GAP], 4.0)[0], {0: label})

    def test_distances_use_the_scale(self):
        tag = tags_from_lines([line('870 @ 2040', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([tag], [GAP], 4.0)[0], {})      # at 4 mm per point the same tag is four times as far away


class OpeningHeightTests(unittest.TestCase):
    def test_the_sheet_s_door_head_is_the_median_of_its_door_tags(self):
        tags = tags_from_lines([line('870 @ 2040', 100, 100), line('820 @ 2040', 300, 100), line('2100H -2400W ASD', 500, 100), line('900H -600W ASW', 700, 100)])
        self.assertEqual(door_head_mm(tags), 2040.0)
        self.assertIsNone(door_head_mm(tags_from_lines([line('900H -600W ASW', 700, 100)])))

    def test_a_door_is_as_tall_as_its_tag_and_a_window_hangs_from_the_door_head(self):
        door = tags_from_lines([line('870 @ 2040', 100, 100)])[0]
        window = tags_from_lines([line('1200H -1510W ASW', 300, 100)])[0]
        self.assertEqual(opening_levels(door, 2100.0, 2100.0), (2040.0, 0.0))
        self.assertEqual(opening_levels(window, 2040.0, 2100.0), (2040.0, 840.0))
        self.assertEqual(opening_levels(window, None, 2100.0), (2100.0, 900.0))

    def test_a_window_as_tall_as_the_doors_starts_at_the_floor_and_an_untagged_opening_takes_the_door_head(self):
        tall = tags_from_lines([line('2040H -900W ASW', 300, 100)])[0]
        self.assertEqual(opening_levels(tall, 2040.0, 2100.0), (2040.0, 0.0))
        self.assertEqual(opening_levels(None, 2040.0, 2100.0), (2040.0, 0.0))
        self.assertEqual(opening_levels(None, None, 2100.0), (2100.0, 0.0))


if __name__ == '__main__':
    unittest.main()
