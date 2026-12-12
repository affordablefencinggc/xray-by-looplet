import {test} from "node:test";
import assert from "node:assert/strict";
import {serviceLegs} from "./serviceRouteGeometry.ts";
import type {SavedStudy} from "./serviceStudy.ts";

const study = {routes:[{id:"P1", trade:"plumbing", size:[101,60,70],points:[[200,400,2300],[200,400,5300],[2200,400,5300]]}]} as SavedStudy;
const levels = [{id:"a", elevation:0, name:"Ground", height:2700}, {id:"b",elevation:3000,name:"First",height:2700}];

test("Design shows the positive plan Y as positive Z and rounds odd sizes outwards", () => {
  const legs = serviceLegs(study,levels);
  assert.equal(legs.length,2);
  assert.deepEqual(legs[0].centre,[.2,3.8,.4]);
  assert.deepEqual(legs[0].size,[.102,3.07,.06]);
  assert.deepEqual(legs[1].size,[2.102,.07,.06]);
});

test("a floor isolate splits a riser without moving it or showing the other floor's horizontal path", () => {
  const ground = serviceLegs(study,levels,"a"), upper = serviceLegs(study,levels,"b");
  assert.equal(ground.length,1);
  assert.equal(upper.length,2);
  assert.equal(ground[0].size[1],.735);
  assert.equal(upper[0].size[1],2.335);
  assert.deepEqual(serviceLegs(study,levels,"missing"),[]);
});
