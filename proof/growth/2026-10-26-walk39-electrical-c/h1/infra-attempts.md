H1 bootstrap attempts (DANIELS local raw-CDP fallback)

- Direct Vite startup skipped the repository environment wrapper and produced an HTTP 404 for /api/auth/get-session. The Vite child outlived its parent session. The exact owned process was stopped after identity verification.
- npm run dev with the repository wrapper resolved the auth-off development setup. The initial page rendered without console, exception, or HTTP errors.
- Raw CDP find operations prepend the default context even when a context name is supplied. The first green attempt stopped at operation 5 with INFRA_FAILURE before an app assertion; it was moved under .temp and is not product evidence.
- Context-aware click-selector operations now dispatch real mouse events.
- The status-only /api/pricing-research GET is aborted by component cleanup on unmount. The harness declares this exact loopback GET before navigation, allows at most two cancellations per viewport, and still fails on every other browser error. The scenario does not issue a supplier-search POST.
- A complete visual/export pass reached the revision-staleness check, where a harness selector typo did not match the generated operand id. The form source confirmed the stable suffix -vd-0-length-value; the harness targets that field now.
