type Issue = { kind: string } & Record<string, unknown>;

const num = (value: unknown) => String(value);

function criteriaTargetLabel(targetKind: unknown, targetId: unknown): string {
  switch (targetKind) {
    case "conductor": return `conductor minimum for circuit ${num(targetId)}`;
    case "electrode": return `limit for electrode ${num(targetId)}`;
    case "test point": return `test point ${num(targetId)}`;
    default: return `earthing item ${num(targetId)}`;
  }
}

/**
 * One plain sentence for each issue an electrical check can raise. The engines report an issue by its
 * kind and the fields it carries; this puts that in words a person can act on. An issue kind this does
 * not know is still shown, by its kind and fields, so a new engine issue is never hidden.
 */
export function electricalIssueSentence(issue: Issue): string {
  switch (issue.kind) {
    case "assigned-circuit-not-in-registry":
      return `Way ${num(issue.wayNumber)} on board ${num(issue.boardId)} is given to circuit ${num(issue.circuitId)}, which is not in the load schedule.`;
    case "assigned-to-other-board":
      return `Circuit ${num(issue.circuitId)} belongs to board ${num(issue.registryBoardId)} in the load schedule, but way ${num(issue.wayNumber)} on board ${num(issue.assignedBoardId)} is given to it.`;
    case "way-phase-mismatch":
      return "Circuit " + num(issue.circuitId) + " is marked " + num(issue.circuitPhase) + ", but " + num(issue.boardId) + " way " + num(issue.wayNumber) + " is marked " + num(issue.wayPhase) + ".";
    case "three-phase-way-missing":
      return "Three-phase circuit " + num(issue.circuitId) + " has no way recorded for phase " + num(issue.missingPhase) + " on board " + num(issue.boardId) + ".";
    case "equipment-details-incomplete":
      return "Circuit " + num(issue.circuitId) + " on " + num(issue.boardId) + " way " + num(issue.wayNumber) + " needs a device, a cited rating and a revision together.";
    case "circuit-has-no-way":
      return `Circuit ${num(issue.circuitId)} is on board ${num(issue.boardId)} in the load schedule but has no way in the board schedule.`;
    case "duplicate-reference":
      return `${num(issue.documentId)} mentions circuit ${num(issue.circuitId)} more than once. Only the first mention is used.`;
    case "unknown-circuit":
      return `${num(issue.documentId)} mentions circuit ${num(issue.circuitId)}, which is not in the circuit list.${typeof issue.sourceReference === "string" && issue.sourceReference.trim() ? ` Source: ${issue.sourceReference}.` : ""}`;
    case "duplicate-alias":
      return `Document ${num(issue.documentId)} lists circuit alias ${num(issue.aliasId)} more than once, so references using it cannot be matched. Keep one mapping for that document.`;
    case "unknown-alias-document":
      return `Circuit alias ${num(issue.aliasId)} names document ${num(issue.documentId)}, which is not listed as a drawing or schedule. Add the document or remove the alias.`;
    case "unknown-alias-circuit":
      return `Document ${num(issue.documentId)} maps circuit alias ${num(issue.aliasId)} to ${num(issue.circuitId)}, which is not in the circuit list.`;
    case "alias-collides-with-circuit":
      return `Document ${num(issue.documentId)} alias ${num(issue.aliasId)} reuses listed circuit id ${num(issue.registeredCircuitId)}, so it cannot map to ${num(issue.circuitId)}. Remove or rename the alias.`;
    case "board-mismatch":
      return `${num(issue.documentId)} puts circuit ${num(issue.circuitId)} on board ${num(issue.documentBoardId)}, but the circuit list puts it on board ${num(issue.registryBoardId)}.`;
    case "not-on-any-drawing":
      return `Circuit ${num(issue.circuitId)} does not appear on any drawing.`;
    case "not-on-any-schedule":
      return `Circuit ${num(issue.circuitId)} does not appear on any schedule.`;
    case "duplicate-circuit":
      return `Circuit ${num(issue.circuitId)} is listed more than once. Only the first entry is counted.`;
    case "declared-total-mismatch":
      return `Board ${num(issue.boardId)}: the declared total is ${num(issue.declaredKw)} kW but the circuits add up to ${num(issue.computedKw)} kW.`;
    case "declared-total-unknown-board":
      return `A declared total names board ${num(issue.boardId)}, which has no circuits.`;
    case "duplicate-declared-total":
      return `Board ${num(issue.boardId)} has more than one declared total.`;
    case "duplicate-phase-balance-threshold":
      return `Board ${num(issue.boardId)} has more than one phase-balance threshold. Keep one sourced limit.`;
    case "phase-balance-threshold-unknown-board":
      return `The phase-balance threshold names board ${num(issue.boardId)}, which has no connected loads.`;
    case "phase-imbalance-exceeds-threshold": {
      const percentage = (value: unknown) => String(Number(Number(value).toFixed(1)));
      const refs = Array.isArray(issue.wayReferences)
        ? issue.wayReferences.map((item) => item as { circuitId?: unknown; wayNumber?: unknown })
        : [];
      const locations = refs.map((item) => `${num(issue.boardId)} way ${num(item.wayNumber)} (circuit ${num(item.circuitId)})`);
      const checkedWays = locations.length === 0
        ? "no matching way is recorded for the heaviest phase " + num(issue.heaviestPhase)
        : "check " + (locations.length === 1 ? locations[0] : locations.slice(0, -1).join(", ") + " and " + locations.at(-1));
      return "Board " + num(issue.boardId) + ": the connected-load imbalance is " + percentage(issue.imbalancePercent) + "%, with " + num(issue.heaviestPhase) + " heaviest and " + num(issue.lightestPhase) + " lightest, above your " + percentage(issue.thresholdPercent) + "% threshold from " + num(issue.thresholdSourceReference) + "; " + checkedWays + ".";
    }
    case "duplicate-board":
      return `Board ${num(issue.boardId)} is listed more than once. Only the first entry is used.`;
    case "unknown-board":
      return `Circuit ${num(issue.circuitId)} is placed on board ${num(issue.boardId)}, which is not in the list of boards.`;
    case "way-out-of-range":
      return `Circuit ${num(issue.circuitId)} is on way ${num(issue.wayNumber)}, but board ${num(issue.boardId)} only has ${num(issue.totalWays)} ways.`;
    case "way-used-twice": {
      const circuits = Array.isArray(issue.circuitIds) ? issue.circuitIds.join(" and ") : "two circuits";
      return `Board ${num(issue.boardId)} way ${num(issue.wayNumber)} is used by ${circuits}.`;
    }
    case "circuit-on-several-ways":
      return `Circuit ${num(issue.circuitId)} is placed on more than one way. A device that takes several ways needs one entry per way, which shows here by design.`;
    case "duplicate-fixture-type-id":
      return `Fixture type ${num(issue.fixtureTypeId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-room-id":
      return `Room ${num(issue.roomId)} is listed more than once. Only the first entry is counted.`;
    case "room-uses-unknown-fixture-type":
      return `Room ${num(issue.roomId)} uses fixture type ${num(issue.fixtureTypeId)}, which is not in the list of fixture types.`;
    case "average-lux-below-target":
      return `Room ${num(issue.roomId)}: the average is ${num(Number(Number(issue.averageLux).toFixed(1)))} lux, below your target of ${num(issue.targetLux)} lux.`;
    case "factors-missing-result-unknown":
      return `Room ${num(issue.roomId)}: no result, because the utilisation or maintenance factor was not entered. It is not assumed to be 1.`;
    case "reference-average-lux-outside-tolerance":
      return `Room ${num(issue.roomId)}: the calculated average is ${num(Number(Number(issue.averageLux).toFixed(1)))} lux, which differs from the supplied measured average of ${num(issue.measuredAverageLux)} lux by more than the supplied tolerance of ${num(issue.toleranceLux)} lux.`;
    case "reference-average-lux-result-unknown":
      return `Room ${num(issue.roomId)}: the supplied measured average cannot be compared because the lumen-method average is unknown. Enter the missing fixture and calculation inputs first.`;
    case "duplicate-circuit-id":
      return `Circuit ${num(issue.circuitId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-device-id":
      return `Device ${num(issue.deviceId)} is listed more than once. Only the first entry is used.`;
    case "device-for-unknown-circuit":
      return `Device ${num(issue.deviceId)} protects circuit ${num(issue.circuitId)}, which is not in the list of circuits.`;
    case "circuit-has-no-device":
      return `Circuit ${num(issue.circuitId)} has no protective device listed.`;
    case "unknown-upstream-device":
      return `Device ${num(issue.deviceId)} names ${num(issue.upstreamDeviceId)} as its upstream device, which is not in the list of devices.`;
    case "device-is-its-own-upstream":
      return `Device ${num(issue.deviceId)} is listed as its own upstream device.`;
    case "upstream-chain-loops":
      return `Device ${num(issue.deviceId)} is part of a loop: following its upstream devices leads back to itself.`;
    case "rating-below-design-current":
      return `Device ${num(issue.deviceId)} is rated ${num(issue.ratingA)} A, below the circuit design current of ${num(issue.designCurrentA)} A.`;
    case "rating-above-cable-capacity":
      return `Device ${num(issue.deviceId)} is rated ${num(issue.ratingA)} A, above the cable capacity of ${num(issue.cableCapacityA)} A.`;
    case "breaking-capacity-below-fault-level":
      return `Device ${num(issue.deviceId)} has a breaking capacity of ${num(issue.breakingCapacityKa)} kA, below the stated fault level of ${num(issue.prospectiveFaultKa)} kA.`;
    case "fault-assumption-set-not-recorded":
      return "No revisioned fault assumption set is attached. Add the supplied set id, revision and source reference before treating this comparison as version-bound.";
    case "downstream-rating-not-below-upstream":
      return `Device ${num(issue.deviceId)} (${num(issue.ratingA)} A) is not rated below its upstream device ${num(issue.upstreamDeviceId)} (${num(issue.upstreamRatingA)} A).`;
    case "duplicate-electrode-id":
      return `Electrode ${num(issue.electrodeId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-conductor-id":
      return `Conductor ${num(issue.conductorId)} is listed more than once. Only the first entry is linked.`;
    case "duplicate-test-point-id":
      return `Test point ${num(issue.testPointId)} is listed more than once. Only the first entry is linked.`;
    case "test-point-conductor-not-found":
      return `Test point ${num(issue.testPointId)} links conductor ${num(issue.conductorId)}, which is not in the conductor list.`;
    case "duplicate-criteria-document-id":
      return `Criteria document ${num(issue.documentId)} is listed more than once. Only the first entry is used.`;
    case "criteria-document-not-linked":
      return `The ${criteriaTargetLabel(issue.targetKind, issue.targetId)} has no linked design criteria document. Add a document id and revision with its source reference.`;
    case "criteria-document-not-found":
      return `The ${criteriaTargetLabel(issue.targetKind, issue.targetId)} links design criteria document ${num(issue.documentId)}, which is not listed. Add that document record or choose a listed id.`;
    case "criteria-document-not-user-reported-reviewed":
      return `Design criteria document ${num(issue.documentId)} linked to ${criteriaTargetLabel(issue.targetKind, issue.targetId)} is not marked as reviewed by you. Update its review status or choose another document.`;
    case "criteria-document-review-details-incomplete":
      return `Design criteria document ${num(issue.documentId)} linked to the ${criteriaTargetLabel(issue.targetKind, issue.targetId)} is marked reviewed but needs a reviewer reference and review date.`;
    case "no-protective-conductor-recorded":
      return `Circuit ${num(issue.circuitId)} has no protective conductor recorded. It is not taken as adequate.`;
    case "protective-conductor-below-minimum":
      return `Circuit ${num(issue.circuitId)}: the protective conductor is ${num(issue.mm2)} mm2, below your required minimum of ${num(issue.requiredMinimumMm2)} mm2.`;
    case "electrode-resistance-above-limit":
      return `Electrode ${num(issue.electrodeId)}: ${num(issue.resistanceOhm)} ohm is above your limit of ${num(issue.limitOhm)} ohm.`;
    case "required-bond-not-recorded":
      return `${num(issue.item)} is on your list of required bonds but is not recorded as bonded.`;
    case "recorded-bond-not-required":
      return `${num(issue.item)} is recorded as bonded but is not on your list of required bonds.`;
    case "duplicate-required-bond":
      return `${num(issue.item)} is listed more than once among the required bonds.`;
    case "duplicate-recorded-bond":
      return `${num(issue.item)} is listed more than once among the recorded bonds.`;
    case "duplicate-requirement":
      return `The ${num(issue.testType)} test on circuit ${num(issue.circuitId)} is listed as required more than once. Only the first entry is used.`;
    case "duplicate-result-id":
      return `Test result ${num(issue.resultId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-instrument-id":
      return `Instrument ${num(issue.instrumentId)} is listed more than once. Only the first entry is used.`;
    case "result-for-unrequired-test": {
      const unrequired = `Test result ${num(issue.resultId)} is for the ${num(issue.testType)} test on circuit ${num(issue.circuitId)}, which is not on your list of required tests.`;
      if (typeof issue.looksLike !== "object" || issue.looksLike === null) return unrequired;
      const required = issue.looksLike as Record<string, unknown>;
      return `${unrequired} It differs from the required ${num(required.testType)} test on circuit ${num(required.circuitId)} only in letter case or invisible characters.`;
    }
    case "required-test-has-no-result":
      return `The ${num(issue.testType)} test on circuit ${num(issue.circuitId)} is required but has no result.`;
    case "unit-differs-from-limit":
      return `Test result ${num(issue.resultId)} is in ${num(issue.resultUnit)} but your limit is in ${num(issue.limitUnit)}. It is not converted.`;
    case "result-fails-limit":
      return `Test result ${num(issue.resultId)}: ${num(issue.measured)} is not ${issue.direction === "at-least" ? "at least" : "at most"} your limit of ${num(issue.limit)}.`;
    case "unknown-instrument":
      return `Test result ${num(issue.resultId)} used instrument ${num(issue.instrumentId)}, which is not in the list of instruments.`;
    case "instrument-calibration-expired-at-test":
      return `Test result ${num(issue.resultId)}: instrument ${num(issue.instrumentId)} was due for calibration on ${num(issue.calibrationDueOn)}, before the test on ${num(issue.testedOn)}.`;
    case "duplicate-inverter-id":
      return `Inverter ${num(issue.inverterId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-string-id":
      return `String ${num(issue.stringId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-battery-id":
      return `Battery ${num(issue.batteryId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-charger-id":
      return `Charger ${num(issue.chargerId)} is listed more than once. Only the first entry is used.`;
    case "string-for-unknown-inverter":
      return `String ${num(issue.stringId)} is connected to inverter ${num(issue.inverterId)}, which is not in the list of inverters.`;
    case "string-voltage-above-inverter-limit":
      return `String ${num(issue.stringId)}: ${num(issue.stringVocV)} V at the coldest temperature is above the inverter maximum of ${num(issue.maxDcInputV)} V.`;
    case "array-power-above-inverter-dc-limit":
      return `Inverter ${num(issue.inverterId)}: the array is ${num(issue.arrayKw)} kW, above its maximum DC input of ${num(issue.maxDcInputKw)} kW.`;
    case "inverter-has-no-strings":
      return `Inverter ${num(issue.inverterId)} has no strings listed, so its array power is unknown.`;
    case "incomplete-telecom-port": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "device, id or source";
      return `Port ${num(issue.portId) || "(blank)"} needs ${fields} before it can be traced.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "duplicate-telecom-port": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Port ${num(issue.portId)} appears more than once${sources ? ` in ${sources}` : ""}. Resolve the supplied records before calculating a fibre budget.`;
    }
    case "incomplete-telecom-fibre": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "fibre id, endpoints or source";
      return `Fibre ${num(issue.fibreId) || "(blank)"} needs ${fields} before it can be traced.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "duplicate-telecom-fibre": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Fibre ${num(issue.fibreId)} appears more than once${sources ? ` in ${sources}` : ""}. Resolve the supplied records before calculating a budget.`;
    }
    case "unresolved-telecom-fibre-port":
      return `Fibre ${num(issue.fibreId)} names port ${num(issue.portId)}, which ${issue.reason === "ambiguous" ? "appears more than once" : issue.reason === "incomplete" ? "does not have a complete sourced record" : "is not listed"}.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Fibre source: ${issue.sourceReference}.` : ""}`;
    case "invalid-telecom-number":
      return issue.reason === "missing"
        ? `Fibre ${num(issue.fibreId)} has no ${num(issue.field)} value.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`
        : `Fibre ${num(issue.fibreId)} has an unsupported ${num(issue.field)} value of ${num(issue.value)}; enter a positive decimal.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    case "incomplete-telecom-splice": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "splice id, fibre id or source";
      return `Splice ${num(issue.spliceId) || "(blank)"} needs ${fields} before it can be traced.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "duplicate-telecom-splice": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Splice ${num(issue.spliceId)} appears more than once${sources ? ` in ${sources}` : ""}. Resolve the supplied records before calculating a budget.`;
    }
    case "incomplete-security-coverage": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "device id, type, area, description or source";
      return `Device ${num(issue.deviceId) || "(blank)"} needs ${fields} before its supplied record is complete.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "duplicate-security-device-id": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Device ${num(issue.deviceId)} appears more than once${sources ? ` in ${sources}` : ""}. Check which supplied record applies.`;
    }
    case "splice-for-unknown-telecom-fibre":
      return `Splice ${num(issue.spliceId)} names fibre ${num(issue.fibreId)}, which is not in the fibre list.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    case "missing-telecom-loss-source":
      return `Enter the source reference for ${num(issue.field)} before calculating a loss budget.`;
    case "invalid-telecom-loss-input":
      return issue.reason === "missing"
        ? `Enter your supplied ${num(issue.field)} value before calculating a loss budget.`
        : `${num(issue.field)} has an unsupported value of ${num(issue.value)}; enter a non-negative decimal.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    case "telecom-loss-overflow": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `The loss calculation for fibre ${num(issue.fibreId)} is outside the supported numeric range${sources ? ` using ${sources}` : ""}.`;
    }
    case "incomplete-control-tag-mapping": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "device, terminal or channel";
      return `Tag ${num(issue.tag)} needs ${fields} before its mapping is complete.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "unmapped-control-channel":
      return `Device ${num(issue.device)} terminal ${num(issue.terminal)} channel ${num(issue.channel)} has no tag mapping. Source: ${num(issue.sourceReference)}.`;
    case "incomplete-control-channel": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "device, terminal or channel";
      return `An untagged controls row is missing ${fields}.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "missing-control-source":
      return `The controls row for tag ${num(issue.tag) || "(blank)"}, device ${num(issue.device) || "(blank)"} and channel ${num(issue.channel) || "(blank)"} has no source reference.`;
    case "duplicate-control-tag": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Tag ${num(issue.tag)} appears more than once${sources ? ` in ${sources}` : ""}. Check which supplied mapping applies.`;
    }
    case "duplicate-control-channel": {
      const tags = Array.isArray(issue.tags) ? issue.tags.filter(Boolean).join(", ") : "";
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Device ${num(issue.device)} channel ${num(issue.channel)} is assigned more than once${tags ? ` to tags ${tags}` : ""}${sources ? ` in ${sources}` : ""}. Check the supplied mapping.`;
    }
    case "duplicate-control-terminal": {
      const tags = Array.isArray(issue.tags) ? issue.tags.filter(Boolean).join(", ") : "";
      const channels = Array.isArray(issue.channels) ? issue.channels.filter(Boolean).join(", ") : "";
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Device ${num(issue.device)} terminal ${num(issue.terminal)} is mapped more than once${tags ? ` to tags ${tags}` : ""}${channels ? ` on channels ${channels}` : ""}${sources ? ` in ${sources}` : ""}. Check the supplied mapping.`;
    }
    case "incomplete-instrumentation-tag": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "device, area or tag id";
      return `Instrument tag ${num(issue.tagId) || "(blank)"} needs ${fields} before its supplied record is complete.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "missing-instrumentation-tag-source":
      return `Instrument tag ${num(issue.tagId)} has no source reference.`;
    case "duplicate-instrumentation-tag": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Instrument tag ${num(issue.tagId)} appears more than once${sources ? ` in ${sources}` : ""}. Check which supplied record applies.`;
    }
    case "incomplete-instrumentation-loop": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "loop id, endpoints or description";
      return `Loop ${num(issue.loopId) || "(blank)"} needs ${fields} before its supplied record is complete.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "missing-instrumentation-loop-source":
      return `Loop ${num(issue.loopId) || "(blank)"} has no source reference.`;
    case "duplicate-instrumentation-loop": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `Loop ${num(issue.loopId)} appears more than once${sources ? ` in ${sources}` : ""}. Check which supplied record applies.`;
    }
    case "unresolved-instrumentation-loop-tag":
      return `Loop ${num(issue.loopId)} names ${issue.endpoint === "from" ? "from tag" : "to tag"} ${num(issue.tagId)}, which is not a complete, uniquely listed instrument tag.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    case "incomplete-instrumentation-document-reference": {
      const fields = Array.isArray(issue.missingFields) ? issue.missingFields.join(", ") : "tag, document, revision, line or text";
      return `Document reference for tag ${num(issue.tagId) || "(blank)"} needs ${fields}.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    }
    case "missing-instrumentation-document-source":
      return `Document reference for tag ${num(issue.tagId) || "(blank)"} in ${num(issue.documentId) || "(blank document)"} has no source reference.`;
    case "duplicate-instrumentation-document-line": {
      const sources = Array.isArray(issue.sourceReferences) ? issue.sourceReferences.filter(Boolean).join("; ") : "";
      return `The document line for tag ${num(issue.tagId)} in ${num(issue.documentId)} revision ${num(issue.revision)} line ${num(issue.lineNumber)} is listed more than once${sources ? ` in ${sources}` : ""}.`;
    }
    case "unresolved-instrumentation-document-tag":
      return `Document ${num(issue.documentId)} revision ${num(issue.revision)} line ${num(issue.lineNumber)} refers to tag ${num(issue.tagId)}, which is not a complete, uniquely listed instrument tag.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    case "instrumentation-document-line-missing-tag":
      return `Document ${num(issue.documentId)} revision ${num(issue.revision)} line ${num(issue.lineNumber)} is linked to tag ${num(issue.tagId)}, but that exact tag is not present in the supplied line text.${typeof issue.sourceReference === "string" && issue.sourceReference ? ` Source: ${issue.sourceReference}.` : ""}`;
    case "charger-load-above-supply":
      return `The chargers need ${num(issue.chargerLoadKw)} kW at your simultaneity, above the supply of ${num(issue.chargerSupplyKw)} kW.`;
    default: {
      const { kind, ...rest } = issue;
      const details = Object.entries(rest).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
      return details ? `${kind} (${details})` : kind;
    }
  }
}
