# Q-10 sign-off re-check - incomplete harness

The unchanged Q-10 harness did not pass at tree
6e0e80e59a6df5ef1da1c8dca5604f1c576c8629. It failed its pdfjs-dist
assertion that the issue-register page prints the sign-off. The desktop
review capture was opened and read. An independent PyMuPDF 1.28.2 read of
the generated two-page issue PDF finds:
CHECKED BY: A. Synthetic Checker (name typed by the issuer; not an
authenticated identity). DECLARED LIMITATIONS: Geometry only; not
structural, not code compliance.
It reports the Liberation Sans Type0 fonts embedded. The PDF and reader
output are in tests/. The independent read does not turn the unchanged
harness into a pass; there is no tablet run.

Q-10 stays partial. Owner review can decide whether the old pdfjs-dist
text-extraction expectation needs repair before a fresh harness pass. No
register edit or promotion is proposed.
