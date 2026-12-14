// The t1 loopback preview process caches SSR at startup. Write a local static
// entry with matching assets for this build, while leaving the process intact.
import {writeFileSync} from 'node:fs';
import app from '../../../.vercel/output/functions/__server.func/index.mjs';
const response=await app.fetch(new Request('http://127.0.0.1:8080/'), {waitUntil(){}});
if(response.status!==200)throw new Error('Expected the built app at /');
const source=await response.text();
// TanStack has only the root path for Studio. Enter it before the initial
// hydration and retain the static entry address for refresh and device frames.
const boot=`<script>
(() => {
  const entry = location.href;
  const replace = history.replaceState.bind(history);
  replace(history.state, "", "/" + location.search + location.hash);
  const ready = new MutationObserver(() => {
    if (document.querySelector(".workflow-nav")) {
      ready.disconnect();
      replace(history.state, "", entry);
    }
  });
  ready.observe(document, {childList:true,subtree:true});
  document.currentScript.remove();
})();
</script>`;
writeFileSync('.vercel/output/static/studio.html',source.replace('<head>','<head>'+boot),{flag:'wx'});
console.log(source.match(/src="\/assets\/index-[^"]+/)?.[0]);
process.exit(0);
