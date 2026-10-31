import {writeFileSync} from 'node:fs';
import {emptyProject} from '../../../../src/studio/architect/model.ts';
const p=emptyProject('synthetic-geojson-fixture'),levelId=p.levels[0].id;p.name='Synthetic GeoJSON curves';
const id=n=>'geojson-00000000-0000-4000-8000-'+String(n).padStart(12,'0');
p.lines=[{id:'fixture-line-a',revision:1,levelId,a:[0,0],b:[1000,2000]},{id:'fixture-line-b',revision:1,levelId,a:[1000,2000],b:[-500,250]}];
p.polylines=[{id:id(1),revision:1,levelId,points:[[0,0],[1000,0]],closed:false}];
p.splines=[{id:id(2),revision:1,levelId,controlPoints:[[0,1000],[1000,2000],[2000,2000],[3000,1000]],tolerance:0.25}];
writeFileSync(new URL('./curve-target.json',import.meta.url),JSON.stringify(p,null,2)+'\n');
