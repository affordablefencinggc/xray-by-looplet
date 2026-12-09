declare module "occt-import-js" {
  const initOcct: (cfg?: { locateFile?: (path: string) => string }) => Promise<unknown>;
  export default initOcct;
}

declare module "rhino3dm/rhino3dm.module.min.js" {
  const initRhino: (cfg?: { locateFile?: (path: string) => string }) => Promise<unknown>;
  export default initRhino;
}

declare module "*.wasm?url" {
  const url: string;
  export default url;
}
