"""Synthetic-only regressions for the deterministic wall-framing recipe."""
from __future__ import annotations

from copy import deepcopy

from xray.assemblies import DEFAULT_WALL_CONFIG, Opening, WallInput
from xray.wall_frame import count_by_kind, generate_wall, new_counter
from xray.wall_framing_protocol import parse_request, work_out


def request(**updates):
    value = {
        "schema": "xray.wall-framing-request/v1",
        "walls": [{"id": "synthetic-wall-01", "label": "Synthetic wall", "lengthM": 3.6}],
        "heightM": 2.4,
        "studSize": "90x45",
        "doubleTopPlate": True,
        "staggerNoggings": True,
        "noggingRows": 1,
        "kerfM": 0,
    }
    value.update(updates)
    return value


def test_recipe_defaults_include_ribbon_plate_and_staggered_noggings():
    assert DEFAULT_WALL_CONFIG["double_top_plate"] is True
    assert DEFAULT_WALL_CONFIG["stagger_noggings"] is True
    _, _, config = parse_request(
        {key: value for key, value in request().items() if key not in {"doubleTopPlate", "staggerNoggings"}}
    )
    assert config["double_top_plate"] is True
    assert config["stagger_noggings"] is True


def test_every_wall_has_two_top_members_and_the_second_is_the_ribbon_row():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, noggin_rows=1)
    parts, _ = generate_wall(WallInput(length_m=3.6, height_m=2.4), config, new_counter())
    plates = [part for part in parts if part["kind"] == "plate"]
    top = sorted({(part["z0M"], part["z1M"]) for part in plates if part["z0M"] >= 2.4})
    assert top == [(2.4, 2.445), (2.445, 2.49)]
    assert count_by_kind(parts)["plate"] == 3  # one bottom member plus both top members


def test_nogging_elevations_alternate_around_each_row_centreline_without_plate_overlap():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, noggin_rows=1, stagger_noggings=True)
    parts, _ = generate_wall(WallInput(length_m=3.6, height_m=2.4), config, new_counter())
    noggins = [part for part in parts if part["kind"] == "noggin"]
    assert len(noggins) == 6
    expected = [(1.2225, 1.2675), (1.1325, 1.1775)] * 3
    assert [(part["z0M"], part["z1M"]) for part in noggins] == expected
    assert all(part["z0M"] >= 0 and part["z1M"] <= 2.4 for part in noggins)
    # The alternating row must leave a visible gap between adjacent blocks;
    # touching edges previously rendered as a single continuous rail.
    for upper, lower in zip(noggins[::2], noggins[1::2]):
        assert abs((upper["z0M"] - lower["z1M"]) - 0.045) < 1e-9


def test_disabling_stagger_is_explicit_and_preserves_row_count():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, noggin_rows=1, stagger_noggings=False)
    parts, _ = generate_wall(WallInput(length_m=3.6, height_m=2.4), config, new_counter())
    noggins = [part for part in parts if part["kind"] == "noggin"]
    assert len(noggins) == 6
    assert {(part["z0M"], part["z1M"]) for part in noggins} == {(1.1775, 1.2225)}


def test_opening_zone_is_clear_of_lower_noggings_and_missing_bays_do_not_shift_stagger_pattern():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, noggin_rows=1, stagger_noggings=True)
    opening = Opening(label="Synthetic door", width_m=0.9, head_m=2.0, at_m=1.5, sill_m=0.0, jacks_per_side=2)
    parts, _ = generate_wall(WallInput(length_m=4.8, height_m=2.4, openings=(opening,)), config, new_counter())
    noggins = [part for part in parts if part["kind"] == "noggin"]
    assert noggins
    for part in noggins:
        vertically_inside_door = part["z0M"] < opening.head_m and part["z1M"] > opening.sill_m
        horizontally_overlaps_door = part["x0M"] < opening.at_m + opening.width_m and part["x1M"] > opening.at_m
        assert not (vertically_inside_door and horizontally_overlaps_door)
    # Only generated members are counted; skipped opening bays do not collapse later bay parity.
    by_x = sorted(noggins, key=lambda part: part["x0M"])
    assert len({(part["z0M"], part["z1M"]) for part in by_x}) == 2


def test_protocol_quantities_and_ids_are_derived_from_generated_members():
    walls, height, config = parse_request(request())
    result = work_out(walls, height, config)
    wall = result["walls"][0]
    counts = count_by_kind(wall["components"])
    assert counts["plate"] == 3
    assert counts["noggin"] == 6
    assert wall["rows"]
    totals = {row["item"]: row for row in result["totals"]}
    assert (totals["wall plates 90x45"]["qty"], totals["wall plates 90x45"]["ids"]) == (10.8, "p1-p3")
    assert (totals["wall noggins 90x45"]["qty"], totals["wall noggins 90x45"]["ids"]) == (6, "n1-n6")
    assert result["recipe"]["doubleTopPlate"] is True
    assert result["recipe"]["staggerNoggings"] is True
    assert any("ribbon plate" in text and "alternate each noggin" in text for text in result["assumptions"])


def test_protocol_refuses_requests_that_disable_either_fixed_user_rule():
    for updates, expected in (
        ({"doubleTopPlate": False}, "doubleTopPlate must be true"),
        ({"staggerNoggings": False}, "staggerNoggings must be true"),
        ({"staggerNoggings": "yes"}, "staggerNoggings must be true"),
    ):
        try:
            parse_request(request(**updates))
        except ValueError as error:
            assert expected in str(error)
        else:
            raise AssertionError(f"request {updates!r} must be refused")
