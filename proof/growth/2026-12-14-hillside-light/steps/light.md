# Study light and reflections

Revision 8e22e6655 from db9c3df9b. The change is scoped to the local study renderer. It adds a sharp procedural reflection lookup tied to the camera ray, a projected canopy texture for off-site shade, world-space surface variation, kerb joints and contact darkening. Sky, street, glass and lighting were tested together. The first development run caught a missing newline before a shader directive. Corrected development and production runs compiled and rendered without console or page errors.

[First viewer capture](../../2026-12-14-studio-ui/after-study-facade.png) · [Revised morning](../after-study-facade.png) · [Golden](../after-study-golden.png) · [Dusk](../after-study-dusk.png)

The [browser record](../after-study.json) includes orbit change and exit. These are captures from the interactive WebGL canvas. The first and revised cameras differ slightly. The reflection and projected tree shade approximate the surrounding street. They cannot reproduce the photographed trees exactly. The landscape remains finite. No still export or estimate action was triggered.
