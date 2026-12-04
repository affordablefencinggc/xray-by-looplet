# P-09 supplier status visual check

The combined handler at d03a9f7efb254fa8673501f9ff6ea9083707a9f0 reports the provider configured and supplier research unavailable when the server has no credit limit. The matching panel at that commit displayed the message but its submit predicate consulted only the running state and the query text. Source inspection predicts an enabled Search control after typing a query in the unavailable state. No request needs to be submitted to distinguish these cases.

Prove the updated normal Estimate page against the genuine HTTP GET on desktop, phone and tablet. Enter one synthetic query and inspect the resulting disabled control. Use the same production panel inside the multi-view phone and tablet frames. As a positive control, mount the production panel against a separately configured GET from the production handler factory with an allowance of 2 and a never-opened fixture store. Check the opposite button state with the same query and no search submission.

Run the isolated loopback server on port 8151 inside the common Windows CPU-capped runner. Capture actual status JSON, bounds, PNG dimensions, SHA-256 hashes, protected storage or HTTP write attempts, page and console errors, and process cleanup. Keep deployment, live provider use, live database access and tenant credentials outside this proof.
