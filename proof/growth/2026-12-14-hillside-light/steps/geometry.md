# Exterior geometry

Revision 8e22e6655 from db9c3df9b. See [Python generation](../walkthrough.md) and [the street angle](../after-study-facade.png).

Expose the timber underside of the curved western overhang, reduce upper-storey height relative to the entrance, and model the street edge. The two west walls now sit inside the deck and roof line. The rail returns to the rear. Horizontal window rails, partial folds behind glass, a pendant, entry stops and a post with a letter slot are separate geometry. Street pitch transitions to 66% of site pitch over the verge. Grouped grasses are kept clear of vehicle access. The first pass overshot the triangle budget and driveway tests. Sprays were redistributed and the planter extent was constrained.

[30 Python tests passed](../python.txt) with PYTHONPATH=engine/python and python -B -m unittest xray.test_facade_study xray.test_study_landscape xray.test_source_building xray.test_presentation_model -v. New tests check the west opening, drapes, pendant, letterbox and grade. [Manifest](../models.json) records four regenerated files. Each matched a fresh generation by parsed value. The screenshot establishes the street composition. It does not establish real dimensions, a measured site or structural suitability.
