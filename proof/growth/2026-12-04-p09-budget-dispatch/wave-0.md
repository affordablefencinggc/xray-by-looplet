# P-09 supplier dispatch review

Source 379fe790d5367fc5a0d2b4088b4ae39b83f36e74. The existing supplier search validates credentials, enablement, input, cancellation and its one-process concurrency limit. Its injected provider fetcher receives the combined request and deadline signal. The normal service has no shared credit store at this commit.

A fresh local call used a synthetic bracket query, request limit 3, a synthetic provider reporting 1.5 credits and an additional server option returning an allowance. With limits 0 and 1, each invocation called the simulated provider once, opened the allowance zero times and returned a nominal estimate of 2. No network was used.

The new wrapper will reserve the estimate at the fetcher handoff, keep only a digest of the validated request ID, and preserve a nominal hold for unknown usage. Prediction for the negative control: bypassing the wrapper at that handoff will send one provider request at limit 1 and leave the store untouched. Additional tests will delay the reserve past cancellation or timeout and compare known-zero, unknown and reported usage.

The normal HTTP glue, database implementation, browser and suite manifest belong to separate integration work. Shared source, the register and credential files are outside this change.
