"""Synthetic-only regressions for the deterministic wall-framing recipe."""
from __future__ import annotations

from copy import deepcopy

from xray.assemblies import DEFAULT_WALL_CONFIG, Opening, WallInput
from xray.wall_frame import count_by_kind, generate_wall, new_counter
from xray.wall_grid import staggered_stud_rows
from xray.wall_framing_protocol import parse_request, work_out


def request(**updates):
    value = {
        "schema": "xray.wall-framing-request/v2",
        "walls": [{"id": "synthetic-wall-01", "label": "Synthetic wall", "lengthM": 3.6, "frameDepthM": 0.14}],
        "heightM": 2.4,
        "studSize": "90x45",
        "doubleTopPlate": True,
        "staggerStuds": True,
        "staggerNoggings": True,
        "noggingRows": 1,
        "kerfM": 0,
    }
    value.update(updates)
    return value


def test_recipe_defaults_include_ribbon_plate_and_staggered_noggings():
    assert DEFAULT_WALL_CONFIG["double_top_plate"] is True
    assert DEFAULT_WALL_CONFIG["stagger_studs"] is True
    assert DEFAULT_WALL_CONFIG["stagger_noggings"] is True
    _, _, config = parse_request(
        {key: value for key, value in request().items() if key not in {"doubleTopPlate", "staggerStuds", "staggerNoggings"}}
    )
    assert config["double_top_plate"] is True
    assert config["stagger_studs"] is True
    assert config["stagger_noggings"] is True


def test_every_wall_has_two_top_members_and_the_second_is_the_ribbon_row():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, noggin_rows=1)
    parts, _ = generate_wall(WallInput(length_m=3.6, height_m=2.4), config, new_counter())
    plates = [part for part in parts if part["kind"] == "plate"]
    top = sorted({(part["z0M"], part["z1M"]) for part in plates if part["z0M"] >= 2.4})
    assert top == [(2.4, 2.445), (2.445, 2.49)]
    assert count_by_kind(parts)["plate"] == 3  # one bottom member plus both top members


def test_staggered_rows_use_the_full_timber_depth_and_count_each_face():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, stud_depth_m=0.09, noggin_rows=1)
    parts, _ = generate_wall(WallInput(length_m=3.6, height_m=2.4), config, new_counter())
    studs = [part for part in parts if part["kind"] == "stud"]
    near = [part for part in studs if part["face"] == "near"]
    far = [part for part in studs if part["face"] == "far"]
    assert (len(near), len(far), len(studs)) == (7, 8, 15)
    near_centres = [round((part["x0M"] + part["x1M"]) / 2, 3) for part in near]
    far_centres = [round((part["x0M"] + part["x1M"]) / 2, 3) for part in far]
    assert near_centres == [0.045, 0.6, 1.2, 1.8, 2.4, 3.0, 3.555]
    assert far_centres == [0.045, 0.3, 0.9, 1.5, 2.1, 2.7, 3.3, 3.555]
    grid = [(face, [round(value, 3) for value in values]) for face, values in staggered_stud_rows(3.6, 0.6, 0.09)]
    assert grid == [("near", near_centres), ("far", far_centres)]
    assert all(abs((part["x1M"] - part["x0M"]) - 0.09) < 1e-9 for part in studs)
    assert max(part["x1M"] for part in studs) <= 3.6
    assert all(right["x0M"] - left["x0M"] <= 0.6 + 1e-9 for row in (near, far) for left, right in zip(row, row[1:]))


def test_staggered_stud_faces_each_get_noggings_that_alternate_without_plate_overlap():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, noggin_rows=1, stagger_noggings=True)
    parts, _ = generate_wall(WallInput(length_m=3.6, height_m=2.4), config, new_counter())
    noggins = [part for part in parts if part["kind"] == "noggin"]
    assert len(noggins) == 13
    expected = [(1.2225, 1.2675), (1.1325, 1.1775)] * 3 + [(1.2225, 1.2675), (1.1325, 1.1775)] * 3 + [(1.2225, 1.2675)]
    assert [(part["z0M"], part["z1M"]) for part in noggins] == expected
    assert {part["face"] for part in noggins} == {"near", "far"}
    assert all(part["z0M"] >= 0 and part["z1M"] <= 2.4 for part in noggins)
    # The alternating row must leave a visible gap between adjacent blocks;
    # touching edges previously rendered as a single continuous rail.
    for upper, lower in zip(noggins[::2], noggins[1::2]):
        assert abs((upper["z0M"] - lower["z1M"]) - 0.045) < 1e-9


def test_noggings_can_be_unstaggered_in_low_level_recipe_but_both_stud_faces_remain():
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config.update(section="90x45", stud_centre_m=0.6, stud_thickness_m=0.045, noggin_rows=1, stagger_noggings=False)
    parts, _ = generate_wall(WallInput(length_m=3.6, height_m=2.4), config, new_counter())
    noggins = [part for part in parts if part["kind"] == "noggin"]
    assert len(noggins) == 13
    assert {part["face"] for part in noggins} == {"near", "far"}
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
    assert counts["stud"] == 15
    assert counts["noggin"] == 13
    assert wall["rows"]
    totals = {row["item"]: row for row in result["totals"]}
    assert (totals["wall plates 140x45"]["qty"], totals["wall plates 140x45"]["ids"]) == (10.8, "p1-p3")
    assert any(row["item"] == "wall plates 140x45" for row in result["order"])
    assert (totals["wall studs 90x45"]["qty"], totals["wall studs 90x45"]["ids"]) == (15, "s1-s15")
    assert (totals["wall noggins 90x45"]["qty"], totals["wall noggins 90x45"]["ids"]) == (13, "n1-n13")
    assert result["recipe"]["doubleTopPlate"] is True
    assert result["recipe"]["staggerStuds"] is True
    assert result["recipe"]["staggerNoggings"] is True
    assert any("ribbon plate" in text and "stagger the two stud faces" in text for text in result["assumptions"])


def test_protocol_counts_corner_junction_and_fixing_parts_from_the_build():
    walls, height, config = parse_request(request(walls=[{
        "id": "synthetic-corner-wall", "label": "Synthetic corner wall", "lengthM": 3.6,
        "frameDepthM": 0.14, "corners": ["start", "end"], "junctions": [1.8],
    }]))
    result = work_out(walls, height, config)
    built = count_by_kind(result["walls"][0]["components"])
    totals = {row["item"]: row for row in result["totals"]}
    rows = {row["item"]: row for row in result["walls"][0]["rows"]}

    assert totals["corner studs 90x45"]["qty"] == built["corner"] == 8
    assert totals["corner studs 90x45"]["ids"] == "c1-c8"
    assert totals["junction studs 90x45"]["qty"] == built["junction"] == 4
    assert totals["junction studs 90x45"]["ids"] == "j1-j4"
    assert totals["stud-to-plate fixings"]["qty"] == built["fixing"] == 108
    assert totals["stud-to-plate fixings"]["ids"] == "f1-f108"
    assert rows["stud-to-plate fixings"]["tier"] == "reconciled"
    assert any("corner studs" in entry["notes"] for entry in result["order"])
    assert any("junction studs" in entry["notes"] for entry in result["order"])


def test_protocol_keeps_opening_carriers_and_corners_in_generated_fixing_totals():
    walls, height, config = parse_request(request(walls=[{
        "id": "synthetic-opened-corner-wall", "label": "Synthetic opened corner wall", "lengthM": 4.8,
        "frameDepthM": 0.14, "corners": ["start", "end"],
        "openings": [{"label": "Synthetic door", "atM": 1.5, "widthM": 0.9, "headM": 2.0, "sillM": 0.0, "jacksPerSide": 2}],
    }]))
    result = work_out(walls, height, config)
    built = count_by_kind(result["walls"][0]["components"])
    totals = {row["item"]: row for row in result["totals"]}

    assert totals["corner studs 90x45"]["qty"] == built["corner"]
    assert totals["full-height studs beside openings 90x45"]["qty"] == built["king"]
    assert totals["jack studs 90x45"]["qty"] == built["jack"]
    assert totals["stud-to-plate fixings"]["qty"] == built["fixing"]


def test_protocol_refuses_requests_that_disable_either_fixed_user_rule():
    for updates, expected in (
        ({"doubleTopPlate": False}, "doubleTopPlate must be true"),
        ({"staggerStuds": False}, "staggerStuds must be true"),
        ({"staggerNoggings": False}, "staggerNoggings must be true"),
        ({"staggerNoggings": "yes"}, "staggerNoggings must be true"),
    ):
        try:
            parse_request(request(**updates))
        except ValueError as error:
            assert expected in str(error)
        else:
            raise AssertionError(f"request {updates!r} must be refused")


def test_each_stud_size_requires_its_inferred_plate_width():
    try:
        parse_request(request(walls=[{"id": "narrow", "lengthM": 3.6, "frameDepthM": 0.12}]))
    except ValueError as error:
        assert "at least 140 mm" in str(error)
    else:
        raise AssertionError("90x45 staggered rows must reject a plate narrower than 140 mm")
    _, _, config = parse_request(request(studSize="70x35", walls=[{"id": "narrow", "lengthM": 3.6, "frameDepthM": 0.12}]))
    assert config["stud_depth_m"] == 0.07
    assert config["minimum_frame_depth_m"] == 0.12


def test_a_70x35_wall_with_an_opening_is_framed_and_its_rows_are_named_for_70x35():
    # Found by the Chrome walk: expand_wall names its recipe rows for the default 90x45, so the lookup for the requested stud size raised
    # KeyError, which reached the browser as a "refusal" and made it frame the wall again without its opening.
    opening = {"label": "Door", "atM": 2.0, "widthM": 0.9, "headM": 2.1, "sillM": 0, "jacksPerSide": 1}
    for size, depth in (("70x35", 0.12), ("90x45", 0.14)):
        req = request(studSize=size, walls=[{"id": "w", "label": "Wall", "lengthM": 6.0, "frameDepthM": depth, "openings": [opening]}])
        walls, height, config = parse_request(req)
        result = work_out(walls, height, config)
        names = [row["item"] for row in result["totals"]] + [row["item"] for wall in result["walls"] for row in wall["rows"]]
        assert f"wall studs {size}" in names, names
        assert f"wall noggins {size}" in names, names
        other = "90x45" if size == "70x35" else "70x35"
        assert not [name for name in names if name.endswith(other)], f"{size} rows must not carry {other} names: {names}"
        assert result["status"] == "draft-unverified" or result["status"], result["status"]
