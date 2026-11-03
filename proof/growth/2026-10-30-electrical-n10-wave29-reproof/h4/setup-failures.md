# Wave 31 setup failures

The first red attempt, suffix wave31-r1, passed preview port 8138 while the scenario requires its isolated origin at http://127.0.0.1:8116. The browser returned INFRA_FAILURE before running scenario checks. No result from that attempt is counted.

The five temporary source files were restored byte-for-byte to the tested wave 31 checkout, exit 0. The corrected expected-red and green runs used port 8116 and passed at both required viewport sizes. The failed run output remains in the ignored clone-local cache and was not copied into the branch.