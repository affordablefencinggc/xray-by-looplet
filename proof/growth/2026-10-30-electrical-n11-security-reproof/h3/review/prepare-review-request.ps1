$ErrorActionPreference = 'Stop'
$proof = 'proof/growth/2026-10-30-electrical-n11-security-reproof'
$h3 = Join-Path $proof 'h3'
$review = Join-Path $h3 'review'
$requestPath = Join-Path $review 'jev-review-request-r1.json'

if (Test-Path -LiteralPath $requestPath) {
  throw 'Refusing to overwrite the prepared Jev review request.'
}

$delivery = Get-Content -LiteralPath 'codex-work/deliveries/feature-electrical-n11-security-schedule.md' -Raw
$red = Get-Content -LiteralPath (Join-Path $h3 'browser/N-11-red-wave31-r2.json') -Raw | ConvertFrom-Json
$green = Get-Content -LiteralPath (Join-Path $h3 'browser/N-11-green-wave31-r5.json') -Raw | ConvertFrom-Json
$sourceText = Get-Content -LiteralPath (Join-Path $h3 'gates/source-suite.log') -Raw
$sourceTests = [regex]::Matches($sourceText, 'ℹ tests (\d+)') | ForEach-Object { [int]$_.Groups[1].Value } | Measure-Object -Sum
$sourcePass = [regex]::Matches($sourceText, 'ℹ pass (\d+)') | ForEach-Object { [int]$_.Groups[1].Value } | Measure-Object -Sum
$sourceSkipped = [regex]::Matches($sourceText, 'ℹ skipped (\d+)') | ForEach-Object { [int]$_.Groups[1].Value } | Measure-Object -Sum
$cap = Get-Content -LiteralPath (Join-Path $h3 'gates/web-build-cap.json') -Raw | ConvertFrom-Json
$expiry = Get-Content -LiteralPath (Join-Path $h3 'gates/proof-expiry-final.log') -Raw
$register = Get-Content -LiteralPath (Join-Path $h3 'gates/proof-expiry-register-final.log') -Raw

$evidence = @(
  [ordered]@{
    path = 'codex-work/TOPIC-2-electrical.md#N-11'
    detail = 'Requirement excerpt: Device coverage and restricted credentials stay separate. The row is partial because no plan/image-derived coverage, camera-view or access-rule evaluation, security-effectiveness check, standards validation, installed-device review, or qualified review is in scope.'
  },
  [ordered]@{
    path = "$proof/h3/steps/N-11-wave31.md"
    detail = 'State stays partial and unchecked. H0 code commits remain 2cd2b1535 and 68b72bd50. Tested integration is 2afdefae51ec4ae9968b7d6c44fdd903b9d08480; requested 7683fbe5 is an ancestor.'
  },
  [ordered]@{
    path = "$proof/h3/browser/N-11-red-wave31-r2.json"
    detail = "Expected-red source baseline $($red.source.sourceBlobCommit): $($red.runs[0].runner.completedOperations)/$($red.runs[1].runner.completedOperations) operations at desktop/tablet; $($red.screenshots.Count) captures; browser errors $($red.browserErrors.Count); result $($red.result)."
  },
  [ordered]@{
    path = "$proof/h3/browser/N-11-green-wave31-r5.json"
    detail = "Current source pin $($green.source.headCommit): desktop $($green.runs[0].runner.completedOperations)/$($green.runs[0].runner.completedOperations), tablet $($green.runs[1].runner.completedOperations)/$($green.runs[1].runner.completedOperations); $($green.screenshots.Count) captures; browser errors $($green.browserErrors.Count); result $($green.result)."
  },
  [ordered]@{
    path = "$proof/h3/capture-review.md"
    detail = "Manual capture review: $($green.screenshots.Count) green plus $($red.screenshots.Count) expected-red captures opened and read. Direct tablet run is 834x1112. Embedded MVA phone 390x844 and tablet 820x1180 frames show Read-Only Mode; no takeover was used. CUA host unavailable; MVA was captured in local raw-CDP Chrome."
  },
  [ordered]@{
    path = "$proof/h3/gates/focused-tests.log"
    detail = 'Focused N-11 suite: 90 tests, 90 passed, 0 failed; exit 0.'
  },
  [ordered]@{
    path = "$proof/h3/gates/source-suite.log"
    detail = "Official source runner: 14 batches, $($sourceTests.Sum) tests, $($sourcePass.Sum) passed, $($sourceSkipped.Sum) skipped, 0 failed; exit $((Get-Content (Join-Path $h3 'gates/source-suite.exit')).Trim())."
  },
  [ordered]@{
    path = "$proof/h3/gates/tsc-exact.command.txt"
    detail = "Exact command npx tsc --noEmit; exit $((Get-Content (Join-Path $h3 'gates/tsc-exact.exit')).Trim()); successful command emitted no diagnostics."
  },
  [ordered]@{
    path = "$proof/h3/gates/planning-suites.log"
    detail = 'Required planning and coordination gate: 34 tests, 34 passed, 0 failed; exit 0.'
  },
  [ordered]@{
    path = "$proof/h3/gates/web-build-cap.json"
    detail = "Local build command $($cap.command); exit $($cap.exitCode); Windows Job Object hard cap $($cap.hardCapPercent) percent read back before resume; $($cap.activeJobProcessesAfterExit) active child processes afterward."
  },
  [ordered]@{
    path = "$proof/h3/gates/proof-expiry-final.log"
    detail = ([regex]::Match($expiry, '20 verified rows: [^\r\n]+').Value + ' ' + [regex]::Match($expiry, '38 partial rows with a pinned proof: [^\r\n]+').Value).Trim()
  },
  [ordered]@{
    path = "$proof/h3/gates/proof-expiry-register-final.log"
    detail = [regex]::Match($register, '55 ticked rows outside the pricing-rows package: [^\r\n]+').Value
  },
  [ordered]@{
    path = "$h3/README.md"
    detail = 'The proof-only boundary, initial infrastructure failure and corrected retry, exact local build limitation, no package installation, and remaining security-review limits are recorded.'
  },
  [ordered]@{
    path = 'codex-work/deliveries/feature-electrical-n11-security-schedule.md'
    detail = 'The exact proposed handoff text is included in proposed_delivery_content; it preserves the partial/unchecked state, no source/register changes, evidence counts, MVA limitation, and chief merge step.'
  }
)

$questions = [ordered]@{
  accuracy = [ordered]@{
    type = 'choice'
    instructions = 'Do the delivery claims match the supplied source descriptions, browser results, inspected captures and gate logs?'
    criteria = [ordered]@{
      approve = 'The stated source pin, row state, run counts, gate counts, expiry results, and limits match the supplied evidence.'
      revise = 'A stated result, count, source pin, or limitation conflicts with the evidence.'
      insufficient_evidence = 'The supplied delivery and evidence do not establish one or more material claims.'
    }
  }
  requirement_coverage = [ordered]@{
    type = 'choice'
    instructions = 'Does the recheck cover the N-11 boundary while preserving its remaining acceptance limits?'
    criteria = [ordered]@{
      approve = 'Typed and imported supplied coverage records, findings, credential separation, refused password column and clearing are covered, while N-11 stays partial and unchecked.'
      revise = 'A requested N-11 behavior is missing, the row is overstated, or a remaining limit is obscured.'
      insufficient_evidence = 'The supplied content does not establish the requested coverage.'
    }
  }
  actionability = [ordered]@{
    type = 'choice'
    instructions = 'Can the chief use this handoff to re-gate and merge the correct feature branch?'
    criteria = [ordered]@{
      approve = 'Branch, tested source pin, proof paths, commands, gate results, build limit, and next owner are clear.'
      revise = 'A branch, proof path, gate result, limitation, or next owner is unclear or wrong.'
      insufficient_evidence = 'The handoff lacks enough detail to act on it.'
    }
  }
  evidence_match = [ordered]@{
    type = 'choice'
    instructions = 'Do the claims stay within the synthetic records and inspected desktop/tablet evidence?'
    criteria = [ordered]@{
      approve = 'The proof does not imply real camera installation, plan/image-derived coverage, security effectiveness, standards compliance, qualified review, production, native, or hardware validation.'
      revise = 'A claim exceeds the supplied synthetic or browser evidence or omits a material limit.'
      insufficient_evidence = 'The evidence is not enough to judge the boundary.'
    }
  }
  owner_rule = [ordered]@{
    type = 'choice'
    instructions = 'Does the wording preserve the owner Jev rule without treating this content review as row approval?'
    criteria = [ordered]@{
      approve = 'The register remains Jev review pending until Daniel says a model receipt counts; this content review does not change row or register status and the handoff does not say Jev approved.'
      revise = 'The handoff says Jev approved, changes the register state, or treats this content review as model-review approval.'
      insufficient_evidence = 'The wording does not establish how review status is handled.'
    }
  }
}

$request = [ordered]@{
  model = 'jev-latest'
  state = [ordered]@{
    reviewed_tip = '73fe79f7d'
    integration_tip = '2afdefae51ec4ae9968b7d6c44fdd903b9d08480'
    proposed_delivery_content = $delivery
    proposed_outbox_line = 'DELIVERED codex-b feature/electrical-n11-security-schedule <final-tip> rows N-11 partial->partial (unchecked, proof-only at the wave 31 pin); red 17/17 at desktop and tablet, green 84/84 desktop and 73/73 tablet; source suite 5,635 passed, 1 skipped, 0 failed; exact tsc 0; planning 34/34; capped build 0 at 20 percent; 20 verified proofs and 55 checked rows current, 0 expired. Add the exact verdict and lowest confidence from this content-review receipt, state content review only, and keep register Jev review pending. Chief re-gates and merges.'
    evidence = $evidence
  }
  questions = $questions
}

$request | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $requestPath -Encoding utf8
$saved = Get-Content -LiteralPath $requestPath -Raw | ConvertFrom-Json
[pscustomobject]@{
  request = $requestPath
  bytes = (Get-Item $requestPath).Length
  sha256 = (Get-FileHash $requestPath -Algorithm SHA256).Hash
  evidenceCount = $saved.state.evidence.Count
  questions = ($saved.questions.PSObject.Properties.Name -join ',')
  reviewedTip = $saved.state.reviewed_tip
  integrationTip = $saved.state.integration_tip
  deliveryChars = $saved.state.proposed_delivery_content.Length
} | ConvertTo-Json -Compress
