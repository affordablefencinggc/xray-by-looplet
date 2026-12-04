# P-10 cancellation during the response body

At product 710ef50841f825d1677125111f94ac8c0cdb213f the built preview passes the client disconnect to its supplier request. A separate component path catches all failures reading JSON and then classifies the empty response as invalid and non-retryable. Prediction: cancelling after response headers arrive while JSON is incomplete will prevent an unchanged manual retry. Cancelling before response headers should retain the existing retryable cancellation. A completely delivered malformed body without cancellation should remain non-retryable.

Exercise the actual panel handlers with a loopback HTTP server. Local state hooks replace the React renderer. No browser, application source override, live search provider or credential is needed.
