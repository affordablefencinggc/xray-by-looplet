# Python elevation and reusable landscape

Build an orbitable interpretation of the reference using the existing Python scene contract and a reusable site emitter. Changes in bddd598e9 include `engine/python/xray/facade_study.py`, `study_landscape.py` and their test modules. [Reproduction commands](../walkthrough.md)

The entry landing is the datum. The ground floor has openings, a brick base, entry canopy, steps, rails, a screened lower bay and perforated brickwork. The upper band wraps a radiused corner with soffits, dark vertical fins and recessed glass. The street, kerb, drive and planting are separate material batches. The slope and seed control the site. See the [elevation](../after-study-facade.png), [corner](../corner-study-balcony.png) and [street without trees](../variants-study-Hillside-Street.png).

The four saved JSON scenes matched a fresh `build_study(Study(**parameters))` by parsed value. [File hashes, object and triangle counts](../studies.json) correspond to 148, 153, 166 and 134 objects for house, street, planted hillside and courtyard respectively. [The viewer loaded matching mesh counts](../variants-study.json). The default has 161,365 triangles, ten window openings and one entrance. [26 Python tests passed](../python.txt) including winding, glazing clearance, grade, deterministic variation and invalid input cases.

Screenshots show appearance. They cannot verify hidden dimensions or construction. The front is authored by eye. Rear walls, depth, slope and other unobservable details are assumptions. This exterior generator has no image recognition, interior layout, engineering analysis or estimate output. The finite site is composed for the street camera. A high orbit can show its edges and foreground trees can obstruct side angles.
