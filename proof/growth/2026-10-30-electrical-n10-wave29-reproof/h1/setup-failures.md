# N-10 harness setup attempts

These attempts produced no browser captures and are not counted as proof.

1. First expected-red attempt: the runner failed while writing its harness receipt because the per-viewport output directory did not yet exist. The source baseline was restored. The runner was changed to create the output directory after the child launcher returns, then the run was retried.
2. Second expected-red attempt: scenario preparation appended the mva tag to filenames, but the invocation omitted that tag. The launcher reported the missing scenario and created no browser. The current source was restored. The run was retried with matching scenario names.

The successful expected-red run is r3 and the successful green run is r1. Their results and captures are the only browser evidence used by the N-10 review.