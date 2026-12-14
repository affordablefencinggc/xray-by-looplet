# Local verification

Python source 05f60f95c, X-Ray viewer from 31762ef32. [19 Python tests](../tests.txt) passed using python -m unittest -v xray.test_facade_study xray.test_study_landscape. [compare.py](../compare.py) reports [154 matching objects](../geometry.txt). The model was generated with python -m xray.facade_study --out test-results/Hillside-Planter/Hillside-Planter.json using PYTHONPATH=engine/python.

The [viewer capture](../audit.mjs) used Playwright and CDP, the multi-view audit frame and a read-only Local study in the existing preview on 127.0.0.1 port 8080. Set STUDY_FILE to the corresponding JSON and pass before or after. The camera and morning light are unchanged. The 900 × 728 detail comes from the same rectangle in two 3840 × 2160 views. The [replay](../after-study.json) matched the final detail SHA-256 ff951d4ec622d38593085d4c1e8f059330cf1d6765d31623f30e16567c2fd7d0. One cancelled document navigation during frame setup, no page or console errors. The secondary frame has the existing read-only notice. Device checks use emulation. The [offline sheet check](../board.mjs) confirmed zero horizontal overflow and tested the highlight toggle.

| View | Earlier model | Revised model | Sheet |
|---|---|---|---|
| Desktop 1440 × 900 | [Before](../before-study-desktop.png) | [After](../after-study-desktop.png) | [Comparison](../board-desktop.png) |
| Tablet 820 × 1180 | [Before](../before-study-tablet.png) | [After](../after-study-tablet.png) | [Comparison](../board-tablet.png) |
| Phone 390 × 844 | [Before](../before-study-phone.png) | [After](../after-study-phone.png) | [Comparison](../board-phone.png) |

Local Windows host, codex-planter. Node audit.mjs processes 63640 at 21:34:56, 59264 at 21:35:41, 46132 at 21:36:35, 64292 at 21:38:00, 59084 at 21:39:32 and 21180 at 21:40:54 Brisbane captured iterations and final proof. All exited and closed their browsers by 21:41:40. The pre-existing preview was retained. No new server, installer, package download, push or deployment. Only the Python generator changed in the product.
