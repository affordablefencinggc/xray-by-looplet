# Stock HTTP negative controls

The original endpoint accepted a second synthetic provider dispatch in both cases. Its actual TanStack POST returned HTTP 200 for a different request while another worker held the first two-credit search. After an earlier missing-usage reply and a process restart, submitting the same request ID returned HTTP 200 and sent another provider request. The expected budget refusal and duplicate refusal were HTTP 429 and 409. Both tests failed their status and dispatch-count assertions. [Original TAP](../stock-red.tap) / [Expectations](../stock-red.test.mjs)

The worker loads the product's TypeScript directly from commit `4399189a6838e363375cdb4e791fd1b5277ec250` and feeds the route an ordinary `Request`. Its only provider is an injected synthetic callback. The scoped module loader resolves the stock route's extensionless dynamic import. Node 24.19.0 ran the following expected-red command.

```sh
node --test --test-reporter=tap proof/growth/2026-12-04-p09-budget-verification/stock-red.test.mjs
```

The two assertions failed with exit 1. The readable TAP removes trailing space from empty lines. The compressed transcript preserves the exact bytes emitted by Node. Every child exited, and the controls used no database, web server or browser. [Exact transcript](../stock-red.tap.gz)
