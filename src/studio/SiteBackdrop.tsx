import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Eye,
  ImagePlus,
  LandPlot,
  MapPin,
  Moon,
  Mountain,
  Plus,
  RotateCcw,
  Sun,
  Sunset,
  Trash2,
  X,
} from "lucide-react";
import { useStudio } from "./store";
import {
  DEFAULT_PHOTO_MATCH,
  computePhotoMatchAlignment,
  readSiteBackdrop,
  saveSiteBackdrop,
  prepareSitePhoto,
  prepareSitePhotoMatch,
  validSiteBoxes,
  type PhotoMatchState,
  type SiteBackdrop,
} from "./siteBackdropStore.ts";
import {
  SAMPLE_AUSTRALIAN_SITES,
  clampMaxTiles,
  clampTileRadiusM,
  fetchNearbyOsmBuildings,
  geocodeStreetAddress,
  partitionSiteNeighbours,
  type MapSiteConfig,
  type SiteMapEngine,
  type SitePadFinish,
} from "./siteMapContext.ts";
import { readGoogleMapsSessionKey, writeGoogleMapsSessionKey } from "./google3DTiles.ts";
import {
  buildCheckYourBlockUrl,
  fetchSiteParcelAndElevations,
  type SiteParcelElevationData,
} from "./siteParcelElevation.ts";
import { parseRows, readFeatures, writeFeatures, type Feature } from "./siteMeasurements.ts";
import { fieldImage } from "./siteScene.ts";
import "./siteBackdrop.css";

const empty: SiteBackdrop = {
  photo: null,
  name: "",
  yaw: 0,
  horizon: 0,
  light: "day",
  boxes: [],
  measurements: "",
  enabled: true,
};
const hasPhoto = (v: SiteBackdrop) => v.photo !== null || v.name === "@garden";
const hasContent = (v: SiteBackdrop) => hasPhoto(v) || v.boxes.length > 0 || Boolean(v.mapSite);
const defaultPhotoMatch: PhotoMatchState = DEFAULT_PHOTO_MATCH;
const defaultMapSite: MapSiteConfig = {
  address: SAMPLE_AUSTRALIAN_SITES[0]!.address,
  lat: SAMPLE_AUSTRALIAN_SITES[0]!.lat,
  lng: SAMPLE_AUSTRALIAN_SITES[0]!.lng,
  zoom: SAMPLE_AUSTRALIAN_SITES[0]!.zoom,
  rotationDeg: 0,
  clearOldHouse: true,
  padWidthM: 18,
  padDepthM: 22,
  padFinish: "turf",
  showNeighbours: true,
  neighbours: SAMPLE_AUSTRALIAN_SITES[0]!.neighbours,
  engine: "street-3d",
  tileRadiusM: 85,
  maxTiles: 14,
  elevationOffsetM: 0,
  parcelElevation: SAMPLE_AUSTRALIAN_SITES[0]!.parcelElevation,
};
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Site preview unavailable.";

type Session = {
  id: string;
  saved: SiteBackdrop | null;
  draft?: SiteBackdrop;
  focused?: boolean;
  open?: boolean;
  warning?: string;
};
export function useSiteBackdrop(id: string | null) {
  const [session, set] = useState<Session | null>(null);
  const [issue, report] = useState("");
  const current = session?.id === id ? session : null;
  const value = current?.draft ?? current?.saved ?? null;
  useEffect(() => {
    let live = true;
    set(null);
    report("");
    if (id)
      readSiteBackdrop(id).then(
        (saved) => {
          if (live) set({ id, saved });
        },
        (e) => {
          if (live) set({ id, saved: null, warning: errorText(e) });
        },
      );
    return () => {
      live = false;
    };
  }, [id]);
  const update = (patch: Partial<Session>) =>
    set((state) => (!state || state.id !== id ? state : { ...state, ...patch }));
  const warning = issue || current?.warning;
  const button = id && (
    <>
      <button
        type="button"
        className="site-trigger"
        data-preview={!!current?.draft}
        aria-label="Site view"
        aria-haspopup="dialog"
        aria-pressed={!!value?.enabled}
        title={warning || "360° photograph and measured surroundings"}
        disabled={!current}
        onClick={() => update({ open: true, draft: value ?? empty })}
      >
        <LandPlot size={16} />{" "}
        {warning ? "Site view !" : current?.draft ? "Site preview" : "Site view"}
      </button>
      {current?.open &&
        current.draft &&
        createPortal(
          <Panel
            key={id}
            id={id}
            draft={current.draft}
            saved={current.saved}
            onChange={(draft) => update({ draft })}
            warning={warning}
            unreadable={!!current.warning}
            onDiscard={() => {
              report("");
              update({ draft: undefined, open: false, focused: false });
            }}
            onPreview={() => update({ open: false, focused: true })}
            onSave={(saved) =>
              update({ saved, draft: undefined, open: false, focused: false, warning: undefined })
            }
          />,
          document.body,
        )}
    </>
  );
  return { value, button, report, focused: current?.focused, unfold: () => update({ focused: false }) };
}

function Panel({
  id,
  draft: v,
  saved,
  onChange,
  onSave,
  onDiscard,
  onPreview,
  warning,
  unreadable,
}: {
  unreadable: boolean;
  id: string;
  draft: SiteBackdrop;
  saved: SiteBackdrop | null;
  onChange: (v: SiteBackdrop) => void;
  onSave: (v: SiteBackdrop | null) => void;
  onDiscard: () => void;
  onPreview: () => void;
  warning?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [tab, selectTab] = useState<"map" | "photo" | "sky" | "land">(() =>
    v.mode === "address-map" ? "map"
      : v.mode === "photo-match" ? "photo"
        : hasPhoto(v) ? "sky"
          : "map",
  );
  const [addressDraft, setAddressDraft] = useState(() => v.mapSite?.address ?? "");
  const [googleMapsKey, setGoogleMapsKey] = useState(() => readGoogleMapsSessionKey());
  const [activeAlignHandle, setActiveAlignHandle] = useState<"horizon" | "left" | "right">("horizon");
  const [mapStatusNote, setMapStatusNote] = useState("");
  const [offlineNotice, setOfflineNotice] = useState("");
  const [pending, busy] = useState("");
  const [message, show] = useState("");
  const [unsent, setUnsent] = useState(false);
  const [preview, image] = useState("");
  const demAbortRef = useRef<AbortController | null>(null);
  const stale = useStudio(
    (s) => s.projectWriteStale || s.persistenceRecoveryBlocked || s.job.id !== id,
  );
  useEffect(() => {
    const node = dialog.current!;
    const back = document.activeElement;
    // Open non-modally so the user can orbit, pan, and zoom the 3D scene LIVE while adjusting Site view!
    if (!node.open) node.show();
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        demAbortRef.current?.abort();
        onDiscard();
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => {
      demAbortRef.current?.abort();
      window.removeEventListener("keydown", onEsc);
      if (node.open) node.close();
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const url = v.photo ? URL.createObjectURL(v.photo) : "";
    image(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [v.photo]);
  const change = (patch: Partial<SiteBackdrop>) => {
    show("");
    onChange({ ...v, ...patch });
  };
  async function task(label: string, op: () => Promise<void>) {
    busy(label);
    show("");
    try {
      await op();
    } catch (e) {
      show(errorText(e));
    } finally {
      busy("");
    }
  }
  function save() {
    if (unreadable || stale || pending || unsent || useStudio.getState().job.id !== id) return;
    const value = hasContent(v) ? v : null;
    void task("Saving", async () => {
      await saveSiteBackdrop(id, value);
      onSave(value);
    });
  }
  const source = v.photo ? preview : v.name === "@garden" ? fieldImage : "";
  const bearing = Math.round(v.yaw);
  const ready = hasContent(v);
  const activeMapSite = v.mapSite ?? defaultMapSite;
  const activeTileRadiusM = clampTileRadiusM(activeMapSite.tileRadiusM);
  const activeMaxTiles = clampMaxTiles(activeMapSite.maxTiles);
  const activeEngine: SiteMapEngine = activeMapSite.engine ?? "street-3d";
  const activePhotoMatch: PhotoMatchState = { ...defaultPhotoMatch, ...v.photoMatch };
  const photoAlign = computePhotoMatchAlignment(activePhotoMatch);
  const mapPartition = partitionSiteNeighbours(activeMapSite);
  const hasUnsavedDemChanges =
    ready &&
    (v.mode !== saved?.mode ||
      v.enabled !== saved?.enabled ||
      JSON.stringify(v.mapSite) !== JSON.stringify(saved?.mapSite));

  function updateGoogleKey(raw: string) {
    setGoogleMapsKey(raw);
    writeGoogleMapsSessionKey(raw);
  }

  function updateMapSiteFast(patch: Partial<MapSiteConfig>) {
    const nextMap: MapSiteConfig = {
      ...activeMapSite,
      ...patch,
      tileRadiusM: clampTileRadiusM(patch.tileRadiusM ?? activeMapSite.tileRadiusM),
      maxTiles: clampMaxTiles(patch.maxTiles ?? activeMapSite.maxTiles),
    };
    // Never re-fetch 9 Esri satellite tiles or re-encode the 1536×1536 JPEG while dragging sliders!
    // SiteScene updates rotation, cleared lot pad, neighbours, terrain scale & contours live at 60 fps.
    change({
      mode: "address-map",
      name: nextMap.address || "Address site map",
      mapSite: nextMap,
      enabled: true,
    });
  }

  async function applyMapSite(nextMap: MapSiteConfig) {
    writeGoogleMapsSessionKey(googleMapsKey);
    if (nextMap.engine === "google-3d-tiles") {
      if (!googleMapsKey.trim()) {
        show("Paste a Google Maps API key (with Map Tiles API enabled) to stream real Google 3D Tiles.");
        return;
      }
      const clampedMap: MapSiteConfig = {
        ...nextMap,
        tileRadiusM: clampTileRadiusM(nextMap.tileRadiusM),
        maxTiles: clampMaxTiles(nextMap.maxTiles),
      };
      show("");
      change({
        mode: "address-map",
        photo: null,
        name: clampedMap.address || "Google 3D site",
        mapSite: clampedMap,
        enabled: true,
      });
      setMapStatusNote(
        `Streaming nearby Google Photorealistic 3D Tiles (${clampedMap.tileRadiusM} m lightweight radius · max ${clampedMap.maxTiles} tiles). Orbit the 3D view live on the left.`,
      );
      return;
    }
    // Instant pure 3D terrain block (zero blurry 2D satellite map fetch or JPEG encode!).
    show("");
    change({
      mode: "address-map",
      photo: null,
      name: nextMap.address || "3D site terrain",
      mapSite: nextMap,
      enabled: true,
    });
    const stats = partitionSiteNeighbours(nextMap);
    const pe = nextMap.parcelElevation;
    const lotMin = pe?.cornerElevationsM.length ? Math.min(...pe.cornerElevationsM) : pe?.minElevationM;
    const lotMax = pe?.cornerElevationsM.length ? Math.max(...pe.cornerElevationsM) : pe?.maxElevationM;
    const elevNote =
      pe && typeof lotMin === "number" && typeof lotMax === "number"
        ? ` · ${lotMin.toFixed(1)}–${lotMax.toFixed(1)} m AHD (${(lotMax - lotMin).toFixed(1)} m fall)`
        : "";
    setMapStatusNote(
      `3D terrain block active${elevNote} · ${
        stats.clearedCount > 0 ? `${stats.clearedCount} old house cleared · ` : ""
      }${stats.kept.length} 3D context building${stats.kept.length === 1 ? "" : "s"}. Orbit the 3D view live anytime.`,
    );
  }

  function updateParcelDisplay(patch: Partial<SiteParcelElevationData>) {
    const cur = activeMapSite.parcelElevation;
    if (!cur) return;
    const nextMap: MapSiteConfig = {
      ...activeMapSite,
      parcelElevation: { ...cur, ...patch },
    };
    change({
      mode: "address-map",
      name: nextMap.address || "Address site map",
      mapSite: nextMap,
      enabled: true,
    });
  }

  async function refreshParcelAndElevations() {
    const query = addressDraft.trim() || activeMapSite.address;
    demAbortRef.current?.abort();
    const controller = new AbortController();
    demAbortRef.current = controller;
    setOfflineNotice("");
    await task("Fetching official boundary & DEM elevations", async () => {
      const prev = activeMapSite.parcelElevation;
      const fetched = await fetchSiteParcelAndElevations({
        address: query,
        lat: activeMapSite.lat,
        lng: activeMapSite.lng,
        padWidthM: activeMapSite.padWidthM,
        padDepthM: activeMapSite.padDepthM,
        bypassCache: true,
        signal: controller.signal,
        onProgress: (status) => setMapStatusNote(status),
      });
      if (controller.signal.aborted) return;
      const mergedElevation: SiteParcelElevationData = {
        ...fetched.parcelElevation,
        showContours: prev?.showContours ?? true,
        showElevationColors: prev?.showElevationColors ?? false,
        showBoundaryOverlay: prev?.showBoundaryOverlay ?? true,
        verticalExaggeration: prev?.verticalExaggeration ?? 1,
      };
      const nextMap: MapSiteConfig = {
        ...activeMapSite,
        address: fetched.address || query,
        lat: fetched.lat,
        lng: fetched.lng,
        parcelElevation: mergedElevation,
      };
      setAddressDraft(nextMap.address);
      change({
        mode: "address-map",
        photo: null,
        name: nextMap.address || "3D site terrain",
        mapSite: nextMap,
        enabled: true,
      });
      if (fetched.offlineFallback) {
        setOfflineNotice(
          fetched.fromCache
            ? "Offline: restored cached DEM & boundary from local device storage."
            : "Offline: government DEM & terrain tiles unreachable — showing synthetic flat/graded fallback.",
        );
      } else {
        setOfflineNotice("");
      }
      const lotMin = mergedElevation.cornerElevationsM.length
        ? Math.min(...mergedElevation.cornerElevationsM)
        : mergedElevation.minElevationM;
      const lotMax = mergedElevation.cornerElevationsM.length
        ? Math.max(...mergedElevation.cornerElevationsM)
        : mergedElevation.maxElevationM;
      setMapStatusNote(
        `${fetched.fromCache ? "Cached · " : ""}${mergedElevation.lotPlan ? `Lot ${mergedElevation.lotPlan}` : "Boundary"} · ${lotMin.toFixed(1)}–${lotMax.toFixed(1)} m AHD (${(lotMax - lotMin).toFixed(1)} m fall) · ${mergedElevation.elevationSource}.`,
      );
    });
  }

  async function loadAddressFromSearch(overrideEngine?: SiteMapEngine) {
    const engineToUse = overrideEngine ?? activeEngine;
    writeGoogleMapsSessionKey(googleMapsKey);
    if (engineToUse === "google-3d-tiles" && !googleMapsKey.trim()) {
      show("Paste your Google Maps API key (Map Tiles API enabled) above to stream Google Photorealistic 3D Tiles.");
      return;
    }
    const query = addressDraft.trim() || activeMapSite.address;
    demAbortRef.current?.abort();
    const controller = new AbortController();
    demAbortRef.current = controller;
    setOfflineNotice("");
    await task(
      engineToUse === "google-3d-tiles"
        ? "Locating address, boundary & Google 3D"
        : "Locating address, boundary & terrain",
      async () => {
        let lat = activeMapSite.lat;
        let lng = activeMapSite.lng;
        let displayName = query;
        let usedOfflineFallback = false;
        let usedDemCache = false;
        try {
          setMapStatusNote("Resolving street address coordinates…");
          const hit = await geocodeStreetAddress(query);
          lat = hit.lat;
          lng = hit.lng;
          displayName = hit.displayName;
        } catch (err) {
          setMapStatusNote(err instanceof Error ? err.message : "Using site coordinates.");
        }
        let parcelElevation = activeMapSite.parcelElevation;
        try {
          const prev = activeMapSite.parcelElevation;
          const fetched = await fetchSiteParcelAndElevations({
            address: query,
            lat,
            lng,
            padWidthM: activeMapSite.padWidthM,
            padDepthM: activeMapSite.padDepthM,
            signal: controller.signal,
            onProgress: (status) => setMapStatusNote(status),
          });
          if (controller.signal.aborted) return;
          lat = fetched.lat;
          lng = fetched.lng;
          if (fetched.address) displayName = fetched.address;
          usedOfflineFallback = Boolean(fetched.offlineFallback);
          usedDemCache = Boolean(fetched.fromCache);
          parcelElevation = {
            ...fetched.parcelElevation,
            showContours: prev?.showContours ?? true,
            showElevationColors: prev?.showElevationColors ?? false,
            showBoundaryOverlay: prev?.showBoundaryOverlay ?? true,
            verticalExaggeration: prev?.verticalExaggeration ?? 1,
          };
        } catch {
          usedOfflineFallback = true;
        }
        if (usedOfflineFallback) {
          setOfflineNotice(
            usedDemCache
              ? "Offline: restored cached DEM & boundary from local device storage."
              : "Offline: government DEM & terrain tiles unreachable — showing cached or synthetic terrain fallback.",
          );
        } else {
          setOfflineNotice("");
        }
        let neighbours = activeMapSite.neighbours;
        if (engineToUse !== "google-3d-tiles") {
          try {
            const fetched = await fetchNearbyOsmBuildings(lat, lng, 75);
            if (fetched.length > 0) neighbours = fetched;
          } catch {
            /* retain existing / sample neighbours if Overpass is offline */
          }
        }
        const nextMap: MapSiteConfig = {
          ...activeMapSite,
          address: displayName,
          lat,
          lng,
          neighbours,
          engine: engineToUse,
          tileRadiusM: clampTileRadiusM(activeMapSite.tileRadiusM),
          maxTiles: clampMaxTiles(activeMapSite.maxTiles),
          parcelElevation,
        };
        if (engineToUse === "google-3d-tiles") {
          change({
            mode: "address-map",
            name: displayName,
            mapSite: nextMap,
            enabled: true,
          });
          setMapStatusNote(
            `Streaming Google 3D Tiles for ${displayName} (${clampTileRadiusM(nextMap.tileRadiusM)} m radius · max ${clampMaxTiles(nextMap.maxTiles)} tiles)${
              parcelElevation?.lotPlan ? ` · Lot ${parcelElevation.lotPlan}` : ""
            }.`,
          );
          return;
        }
        change({
          mode: "address-map",
          photo: null,
          name: displayName,
          mapSite: nextMap,
          enabled: true,
        });
        const stats = partitionSiteNeighbours(nextMap);
        const lotMin = parcelElevation?.cornerElevationsM.length
          ? Math.min(...parcelElevation.cornerElevationsM)
          : parcelElevation?.minElevationM;
        const lotMax = parcelElevation?.cornerElevationsM.length
          ? Math.max(...parcelElevation.cornerElevationsM)
          : parcelElevation?.maxElevationM;
        const elevNote =
          parcelElevation && typeof lotMin === "number" && typeof lotMax === "number"
            ? ` · ${lotMin.toFixed(1)}–${lotMax.toFixed(1)} m AHD (${(lotMax - lotMin).toFixed(1)} m fall)`
            : "";
        setMapStatusNote(
          `${usedDemCache ? "Cached DEM · " : ""}3D terrain & boundary loaded${elevNote} · ${
            stats.clearedCount > 0 ? `${stats.clearedCount} old house cleared · ` : ""
          }${stats.kept.length} 3D context buildings.`,
        );
      },
    );
  }
  return (
    <dialog
      ref={dialog}
      className="sv-dialog"
      aria-label="Site view"
      onKeyDown={(e) => {
        if (e.key !== "Escape") e.stopPropagation();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onDiscard();
      }}
    >
      <header>
        <div>
          <span className="sv-eyebrow">
            <MapPin /> PROJECT ENVIRONMENT
          </span>
          <h2>Site view</h2>
        </div>
        <button
          type="button"
          aria-label="Discard changes"
          title="Discard changes"
          disabled={!!pending}
          onClick={onDiscard}
        >
          <X />
        </button>
      </header>
      <fieldset disabled={!!pending}>
        <nav aria-label="Site layers">
          <button type="button" data-testid="site-tab-map" aria-pressed={tab === "map"} onClick={() => selectTab("map")}>
            <MapPin />
            3D Map
          </button>
          <button type="button" data-testid="site-tab-photo" aria-pressed={tab === "photo"} onClick={() => selectTab("photo")}>
            <ImagePlus />
            Photo Match
          </button>
          <button type="button" data-testid="site-tab-sky" aria-pressed={tab === "sky"} onClick={() => selectTab("sky")}>
            <Camera />
            360°
          </button>
          <button type="button" data-testid="site-tab-land" aria-pressed={tab === "land"} onClick={() => selectTab("land")}>
            <LandPlot />
            Boxes
          </button>
        </nav>
        <section className="sv-scroll">
          <input
            type="file"
            hidden
            ref={file}
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose site photograph"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              e.target.value = "";
              if (!picked) return;
              if (tab === "photo") {
                void task("Preparing site photo", async () => {
                  const photo = await prepareSitePhotoMatch(picked);
                  change({
                    mode: "photo-match",
                    photo,
                    name: picked.name,
                    photoMatch: activePhotoMatch,
                    enabled: true,
                  });
                });
              } else {
                void task("Preparing panorama", async () => {
                  const photo = await prepareSitePhoto(picked);
                  change({ mode: "panorama", photo, name: picked.name, yaw: 0, horizon: 0, enabled: true });
                });
              }
            }}
          />
          {tab === "map" && (
            <div className="sv-map-panel" data-testid="site-address-map-panel">
              <div className="sv-light" role="group" aria-label="3D Map engine">
                <button
                  type="button"
                  data-testid="site-engine-google-3d"
                  aria-pressed={activeEngine === "google-3d-tiles"}
                  onClick={() => {
                    const nextMap: MapSiteConfig = { ...activeMapSite, engine: "google-3d-tiles" };
                    if (googleMapsKey.trim()) void applyMapSite(nextMap);
                    else change({ mode: "address-map", mapSite: nextMap, enabled: true });
                  }}
                >
                  Google 3D Tiles
                </button>
                <button
                  type="button"
                  data-testid="site-engine-street-3d"
                  aria-pressed={activeEngine === "street-3d"}
                  onClick={() => void applyMapSite({ ...activeMapSite, engine: "street-3d" })}
                >
                  3D Terrain Block
                </button>
              </div>
              {activeEngine === "google-3d-tiles" ? (
                <div className="sv-google-3d-box" data-testid="site-google-3d-config">
                  <label className="sv-field">
                    Google Maps API key (Map Tiles API · session only)
                    <input
                      type="password"
                      aria-label="Google Maps Photorealistic 3D Tiles API key"
                      data-testid="site-google-api-key-input"
                      placeholder="AIza… (requires Map Tiles API enabled)"
                      value={googleMapsKey}
                      onChange={(e) => updateGoogleKey(e.target.value)}
                    />
                  </label>
                  {!googleMapsKey.trim() && (
                    <div
                      className="sv-offline-notice"
                      data-testid="site-google-key-guidance"
                      role="note"
                      style={{ fontSize: 12 }}
                    >
                      <strong>Google Cloud Map Tiles API setup:</strong>
                      <ol style={{ margin: "4px 0 0 18px", padding: 0, lineHeight: 1.45 }}>
                        <li>Enable <strong>Map Tiles API</strong> (<code>tile.googleapis.com</code>) in Google Cloud Console.</li>
                        <li>Create a Browser API key (allow <code>http://localhost:*</code> and <code>http://127.0.0.1:*</code>).</li>
                        <li>Paste the <code>AIza…</code> key above, or use <strong>3D Terrain Block</strong> for key-free offline LiDAR terrain.</li>
                      </ol>
                    </div>
                  )}
                  <small>
                    Streams real Google Earth 3D photogrammetry (real pitched roofs, trees, streets &amp; slopes) ONLY for the immediate nearby block (40–150 m radius, 4–18 tiles cap). Key stays in session memory only.
                  </small>
                </div>
              ) : (
                <p>
                  Pure 3D sculpted terrain block from official government LiDAR elevations, 1 m contours &amp; surveyed lot boundaries (no blurry 2D map) — or switch to <strong>Google 3D Tiles</strong> above for real 3D photogrammetry.
                </p>
              )}
              <label className="sv-field">
                Street address
                <input
                  type="text"
                  aria-label="Site street address"
                  data-testid="site-map-address-input"
                  placeholder="e.g. 2A Coastal Parade, Mermaid Beach QLD"
                  value={addressDraft}
                  onChange={(e) => setAddressDraft(e.target.value)}
                />
              </label>
              <div className="sv-actions">
                <button type="button" className="sv-primary" data-testid="site-map-load-btn" onClick={() => void loadAddressFromSearch()}>
                  <MapPin /> {activeEngine === "google-3d-tiles" ? "Load Google 3D & Boundary" : "Load address, boundary & terrain"}
                </button>
              </div>
              <div className="sv-sample-chips">
                {SAMPLE_AUSTRALIAN_SITES.map((site) => {
                  const chipId = site.lat < -35
                    ? "tas"
                    : /Currumbin/i.test(site.label)
                      ? "currumbin"
                      : "qld";
                  return (
                    <button
                      key={site.label}
                      type="button"
                      data-testid={`site-sample-${chipId}`}
                      onClick={() => {
                        setAddressDraft(site.address);
                        void applyMapSite({
                          ...activeMapSite,
                          address: site.address,
                          lat: site.lat,
                          lng: site.lng,
                          zoom: site.zoom,
                          neighbours: site.neighbours,
                          parcelElevation: site.parcelElevation,
                          engine: activeEngine,
                        });
                      }}
                    >
                      {site.label}
                    </button>
                  );
                })}
              </div>
              <div className="sv-parcel-card" data-testid="site-parcel-elevation-card">
                <div className="sv-parcel-head">
                  <strong>
                    <Mountain size={15} /> Property boundaries &amp; elevations
                  </strong>
                  <a
                    className="sv-external-link"
                    data-testid="site-check-your-block-link"
                    href={buildCheckYourBlockUrl(addressDraft || activeMapSite.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open Affordable Fencing Gold Coast Check Your Block 3D boundary & slope tool"
                  >
                    Check Your Block <ExternalLink size={13} />
                  </a>
                </div>
                {activeMapSite.parcelElevation ? (
                  <>
                    <div className="sv-parcel-meta" data-testid="site-parcel-meta">
                      <span>
                        {activeMapSite.parcelElevation.lotPlan
                          ? `Lot ${activeMapSite.parcelElevation.lotPlan}`
                          : "Surveyed lot"}
                        {activeMapSite.parcelElevation.registeredAreaM2
                          ? ` · ${activeMapSite.parcelElevation.registeredAreaM2} m²`
                          : ""}
                      </span>
                      {(() => {
                        const pe = activeMapSite.parcelElevation;
                        const lotMin = pe.cornerElevationsM.length
                          ? Math.min(...pe.cornerElevationsM)
                          : pe.minElevationM;
                        const lotMax = pe.cornerElevationsM.length
                          ? Math.max(...pe.cornerElevationsM)
                          : pe.maxElevationM;
                        return (
                          <span>
                            {lotMin.toFixed(1)}–{lotMax.toFixed(1)} m AHD ({(lotMax - lotMin).toFixed(1)} m fall)
                          </span>
                        );
                      })()}
                    </div>
                    <small>{activeMapSite.parcelElevation.elevationSource}</small>
                    <div className="sv-parcel-toggles">
                      <label className="sv-mini-check">
                        <input
                          type="checkbox"
                          data-testid="site-toggle-boundary"
                          checked={activeMapSite.parcelElevation.showBoundaryOverlay !== false}
                          onChange={(e) => updateParcelDisplay({ showBoundaryOverlay: e.target.checked })}
                        />
                        Boundary &amp; AHD heights
                      </label>
                      <label className="sv-mini-check">
                        <input
                          type="checkbox"
                          data-testid="site-toggle-contours"
                          checked={activeMapSite.parcelElevation.showContours !== false}
                          onChange={(e) => updateParcelDisplay({ showContours: e.target.checked })}
                        />
                        1 m contours
                      </label>
                      <label className="sv-mini-check">
                        <input
                          type="checkbox"
                          data-testid="site-toggle-elev-colors"
                          checked={activeMapSite.parcelElevation.showElevationColors === true}
                          onChange={(e) => updateParcelDisplay({ showElevationColors: e.target.checked })}
                        />
                        Elevation colour map
                      </label>
                    </div>
                    <Knob
                      name="Terrain scale"
                      value={Math.round((activeMapSite.parcelElevation.verticalExaggeration ?? 1) * 10) / 10}
                      min={1}
                      max={3}
                      step={0.5}
                      unit="×"
                      onChange={(verticalExaggeration) => updateParcelDisplay({ verticalExaggeration })}
                    />
                    {activeMapSite.parcelElevation.sides.length > 0 && (
                      <div className="sv-side-table" data-testid="site-boundary-sides">
                        {activeMapSite.parcelElevation.sides.map((side) => (
                          <div key={side.label} className="sv-side-row">
                            <span>
                              <strong>{side.label}</strong>
                              {side.facesStreet ? " (Front)" : ""}
                            </span>
                            <span>
                              {side.lengthM.toFixed(1)} m · {side.panels235}p
                            </span>
                            <span>↓ {side.fallM.toFixed(1)} m</span>
                            <span className={`sv-grade-pill is-${side.gradeClass}`}>
                              {side.gradeClass === "steep"
                                ? "Steep"
                                : side.gradeClass === "raked"
                                  ? "Raked"
                                  : "Flat"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="sv-secondary-btn"
                      data-testid="site-fetch-elevation-btn"
                      onClick={() => void refreshParcelAndElevations()}
                    >
                      Refresh live government boundary &amp; DEM
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="sv-secondary-btn"
                    data-testid="site-fetch-elevation-btn"
                    onClick={() => void refreshParcelAndElevations()}
                  >
                    Load official boundary &amp; DEM elevations
                  </button>
                )}
              </div>
              <label className="sv-check">
                <input
                  type="checkbox"
                  data-testid="site-clear-old-house"
                  checked={activeMapSite.clearOldHouse}
                  onChange={(e) => updateMapSiteFast({ clearOldHouse: e.target.checked })}
                />
                {activeEngine === "google-3d-tiles"
                  ? "Slice out old Google 3D house on lot (live cutout)"
                  : `Clear old house on lot (${mapPartition.clearedCount} removed · ${mapPartition.kept.length} neighbours kept)`}
              </label>
              <Knob
                name="Lot pad width"
                value={activeMapSite.padWidthM}
                min={6}
                max={60}
                unit=" m"
                onChange={(padWidthM) => updateMapSiteFast({ padWidthM })}
              />
              <Knob
                name="Lot pad depth"
                value={activeMapSite.padDepthM}
                min={6}
                max={60}
                unit=" m"
                onChange={(padDepthM) => updateMapSiteFast({ padDepthM })}
              />
              <Knob
                name="North rotation"
                value={activeMapSite.rotationDeg}
                min={-180}
                max={180}
                unit="°"
                onChange={(rotationDeg) => updateMapSiteFast({ rotationDeg })}
              />
              {activeEngine === "google-3d-tiles" && (
                <>
                  <Knob
                    name="Nearby tile radius"
                    value={activeTileRadiusM}
                    min={40}
                    max={150}
                    unit=" m"
                    onChange={(tileRadiusM) => updateMapSiteFast({ tileRadiusM: clampTileRadiusM(tileRadiusM) })}
                  />
                  <Knob
                    name="Max 3D tiles"
                    value={activeMaxTiles}
                    min={4}
                    max={18}
                    unit=" tiles"
                    onChange={(tiles) => updateMapSiteFast({ maxTiles: clampMaxTiles(tiles) })}
                  />
                  <Knob
                    name="Elevation adjust"
                    value={Math.round(activeMapSite.elevationOffsetM ?? 0)}
                    min={-15}
                    max={15}
                    unit=" m"
                    onChange={(elevationOffsetM) => updateMapSiteFast({ elevationOffsetM })}
                  />
                </>
              )}
              <label className="sv-field">
                Cleared lot finish
                <select
                  aria-label="Cleared lot pad finish"
                  value={activeMapSite.padFinish}
                  onChange={(e) => updateMapSiteFast({ padFinish: e.target.value as SitePadFinish })}
                >
                  <option value="turf">Mowed coastal turf</option>
                  <option value="earth">Cleared site earth</option>
                  <option value="concrete">Concrete pad</option>
                </select>
              </label>
              {activeEngine !== "google-3d-tiles" && (
                <label className="sv-check">
                  <input
                    type="checkbox"
                    checked={activeMapSite.showNeighbours}
                    onChange={(e) =>
                      change({
                        mode: "address-map",
                        mapSite: { ...activeMapSite, showNeighbours: e.target.checked },
                        enabled: true,
                      })
                    }
                  />
                  Show 3D neighbouring houses &amp; trees
                </label>
              )}
              {offlineNotice && (
                <p className="sv-offline-notice" role="status" data-testid="site-offline-notice">
                  {offlineNotice}
                </p>
              )}
              {mapStatusNote && (
                <p className="sv-note" role="status" data-testid="site-map-status">
                  {mapStatusNote}
                </p>
              )}
            </div>
          )}
          {tab === "photo" && (
            <div className="sv-photo-match" data-testid="site-photo-match-panel">
              <div
                className="sv-photo"
                data-photo={v.mode === "photo-match" && !!source}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0 || rect.height <= 0) return;
                  const nx = Math.max(0, Math.min(1, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 1000));
                  const ny = Math.max(0, Math.min(1, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 1000));
                  const nextPm: PhotoMatchState =
                    activeAlignHandle === "horizon"
                      ? { ...activePhotoMatch, horizonY: ny }
                      : activeAlignHandle === "left"
                        ? { ...activePhotoMatch, leftCorner: { x: nx, y: ny } }
                        : { ...activePhotoMatch, rightCorner: { x: nx, y: ny } };
                  const aligned = computePhotoMatchAlignment(nextPm);
                  change({
                    mode: "photo-match",
                    photoMatch: nextPm,
                    horizon: aligned.horizonDeg,
                    yaw: aligned.yawDeg,
                    enabled: true,
                  });
                }}
                style={{ cursor: "crosshair" }}
              >
                {v.mode === "photo-match" && source ? (
                  <>
                    <img
                      src={source}
                      alt="Site street photo background"
                      style={{ opacity: activePhotoMatch.opacity ?? 0.85 }}
                    />
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
                    >
                      <line
                        x1="0"
                        y1={(activePhotoMatch.horizonY ?? 0.48) * 100}
                        x2="100"
                        y2={(activePhotoMatch.horizonY ?? 0.48) * 100}
                        stroke="#38bdf8"
                        strokeWidth="0.9"
                        strokeDasharray="3 2"
                      />
                      <line
                        x1={(activePhotoMatch.leftCorner?.x ?? 0.22) * 100}
                        y1={(activePhotoMatch.leftCorner?.y ?? 0.68) * 100}
                        x2={(activePhotoMatch.rightCorner?.x ?? 0.78) * 100}
                        y2={(activePhotoMatch.rightCorner?.y ?? 0.68) * 100}
                        stroke="#f59e0b"
                        strokeWidth="0.9"
                      />
                      <circle
                        cx={(activePhotoMatch.leftCorner?.x ?? 0.22) * 100}
                        cy={(activePhotoMatch.leftCorner?.y ?? 0.68) * 100}
                        r="2.4"
                        fill="#f59e0b"
                        stroke="#0f172a"
                        strokeWidth="0.7"
                      />
                      <circle
                        cx={(activePhotoMatch.rightCorner?.x ?? 0.78) * 100}
                        cy={(activePhotoMatch.rightCorner?.y ?? 0.68) * 100}
                        r="2.4"
                        fill="#10b981"
                        stroke="#0f172a"
                        strokeWidth="0.7"
                      />
                    </svg>
                  </>
                ) : (
                  <>
                    <ImagePlus />
                    <strong>Use any iPhone or drone site photo</strong>
                    <small>Casts real shadows onto the driveway &amp; lawn — any aspect ratio</small>
                  </>
                )}
              </div>
              <div className="sv-actions">
                <button type="button" className="sv-primary" data-testid="site-photo-upload-btn" onClick={() => file.current?.click()}>
                  <ImagePlus /> {v.mode === "photo-match" && v.photo ? "Replace site photo" : "Upload street / drone photo"}
                </button>
              </div>
              <div className="sv-row" style={{ marginTop: 4 }}>
                <strong style={{ fontSize: 12 }}>
                  <Compass size={15} /> 3-point horizon &amp; corner alignment
                </strong>
                <button
                  type="button"
                  aria-label="Reset 3-point alignment"
                  title="Reset 3-point alignment"
                  data-testid="site-photo-align-reset"
                  onClick={() => {
                    const nextPm: PhotoMatchState = {
                      ...activePhotoMatch,
                      horizonY: DEFAULT_PHOTO_MATCH.horizonY,
                      leftCorner: DEFAULT_PHOTO_MATCH.leftCorner,
                      rightCorner: DEFAULT_PHOTO_MATCH.rightCorner,
                    };
                    const aligned = computePhotoMatchAlignment(nextPm);
                    change({
                      mode: "photo-match",
                      photoMatch: nextPm,
                      horizon: aligned.horizonDeg,
                      yaw: aligned.yawDeg,
                      enabled: true,
                    });
                  }}
                >
                  <RotateCcw />
                </button>
              </div>
              <div className="sv-light" role="group" aria-label="Active Photo Match alignment point">
                <button
                  type="button"
                  data-testid="site-photo-align-horizon"
                  aria-pressed={activeAlignHandle === "horizon"}
                  onClick={() => setActiveAlignHandle("horizon")}
                >
                  1. Horizon
                </button>
                <button
                  type="button"
                  data-testid="site-photo-align-left"
                  aria-pressed={activeAlignHandle === "left"}
                  onClick={() => setActiveAlignHandle("left")}
                >
                  2. Left corner
                </button>
                <button
                  type="button"
                  data-testid="site-photo-align-right"
                  aria-pressed={activeAlignHandle === "right"}
                  onClick={() => setActiveAlignHandle("right")}
                >
                  3. Right corner
                </button>
              </div>
              <small data-testid="site-photo-align-summary">
                Click the photo preview to place the selected handle · Tilt {photoAlign.horizonDeg}° · Bearing {photoAlign.yawDeg}° · Roll {photoAlign.baselineRollDeg}°
              </small>
              <Knob
                name="Photo opacity"
                value={Math.round((activePhotoMatch.opacity ?? 0.85) * 100)}
                min={0}
                max={100}
                unit="%"
                onChange={(pct) =>
                  change({
                    mode: "photo-match",
                    photoMatch: { ...activePhotoMatch, opacity: Math.max(0, Math.min(1, pct / 100)) },
                    enabled: true,
                  })
                }
              />
              <Knob
                name="Horizon height"
                value={Math.round((activePhotoMatch.horizonY ?? 0.48) * 100)}
                min={10}
                max={90}
                unit="%"
                onChange={(pct) => {
                  const nextPm: PhotoMatchState = {
                    ...activePhotoMatch,
                    horizonY: Math.max(0, Math.min(1, pct / 100)),
                  };
                  const aligned = computePhotoMatchAlignment(nextPm);
                  change({
                    mode: "photo-match",
                    photoMatch: nextPm,
                    horizon: aligned.horizonDeg,
                    yaw: aligned.yawDeg,
                    enabled: true,
                  });
                }}
              />
              <Knob
                name="Ground shadow strength"
                value={Math.round(activePhotoMatch.shadowOpacity * 100)}
                min={0}
                max={90}
                unit="%"
                onChange={(pct) =>
                  change({
                    mode: "photo-match",
                    photoMatch: { ...activePhotoMatch, shadowOpacity: pct / 100 },
                    enabled: true,
                  })
                }
              />
              <label className="sv-check">
                <input
                  type="checkbox"
                  data-testid="site-photo-mask-toggle"
                  checked={activePhotoMatch.maskOldHouse}
                  onChange={(e) =>
                    change({
                      mode: "photo-match",
                      photoMatch: { ...activePhotoMatch, maskOldHouse: e.target.checked },
                      enabled: true,
                    })
                  }
                />
                Mask out old house behind new model
              </label>
              {activePhotoMatch.maskOldHouse && (
                <>
                  <label className="sv-field">
                    Mask fill tone
                    <select
                      aria-label="Old house mask fill tone"
                      value={activePhotoMatch.maskTone}
                      onChange={(e) =>
                        change({
                          mode: "photo-match",
                          photoMatch: { ...activePhotoMatch, maskTone: e.target.value as "sky" | "foliage" | "turf" },
                        })
                      }
                    >
                      <option value="sky">Coastal sky blend</option>
                      <option value="foliage">Trees / foliage blend</option>
                      <option value="turf">Lawn / verge blend</option>
                    </select>
                  </label>
                  <Knob
                    name="Mask horizontal"
                    value={Math.round(activePhotoMatch.maskX * 100)}
                    min={0}
                    max={80}
                    unit="%"
                    onChange={(pct) => change({ mode: "photo-match", photoMatch: { ...activePhotoMatch, maskX: pct / 100 } })}
                  />
                  <Knob
                    name="Mask width"
                    value={Math.round(activePhotoMatch.maskW * 100)}
                    min={10}
                    max={95}
                    unit="%"
                    onChange={(pct) => change({ mode: "photo-match", photoMatch: { ...activePhotoMatch, maskW: pct / 100 } })}
                  />
                </>
              )}
            </div>
          )}
          {tab === "sky" && (
            <>
              <div className="sv-photo" data-photo={v.mode !== "photo-match" && v.mode !== "address-map" && !!source}>
                {v.mode !== "photo-match" && v.mode !== "address-map" && source ? (
                  <>
                    <img src={source} alt="Full panorama" />
                    <i />
                    <span>Centre · {bearing}°</span>
                  </>
                ) : (
                  <>
                    <ImagePlus />
                    <strong>Bring a 360° site panorama in</strong>
                    <small>Upload a 2:1 equirectangular panorama up to 24 MiB</small>
                  </>
                )}
              </div>
              {source && v.mode !== "photo-match" && v.mode !== "address-map" && (
                <div className="sv-file">
                  <span>{v.photo ? v.name : "Sample 360° Panorama"}</span>
                  <button
                    type="button"
                    aria-label="Remove panorama"
                    title="Remove panorama"
                    onClick={() => change({ photo: null, name: "", yaw: 0, horizon: 0 })}
                  >
                    <Trash2 />
                  </button>
                </div>
              )}
              <div className="sv-actions">
                <button type="button" className="sv-primary" onClick={() => file.current?.click()}>
                  <ImagePlus />
                  {v.photo ? "Replace 360° photo" : "Choose 360° photo"}
                </button>
              </div>
              {!source ? (
                <p>
                  Use a complete spherical JPEG, PNG or WebP. Flower Road is an example landscape.
                </p>
              ) : (
                <>
                  <div className="sv-row">
                    <strong>
                      <Compass /> Align to the plan
                    </strong>
                    <button
                      type="button"
                      aria-label="Reset alignment"
                      title="Reset alignment"
                      onClick={() => change({ yaw: 0, horizon: 0 })}
                    >
                      <RotateCcw />
                    </button>
                  </div>
                  <Knob
                    name="Centre bearing"
                    value={bearing}
                    min={0}
                    max={360}
                    onChange={(yaw) => change({ yaw })}
                  />
                  <div className="sv-compass">
                    {["Up", "Right", "Down", "Left", "Up"].map((d, i) => (
                      <button
                        type="button"
                        key={i}
                        onClick={() => change({ yaw: i * 90 })}
                        aria-label={d + " " + 90 * i + " degrees"}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <Knob
                    name="Tilt"
                    value={v.horizon}
                    min={-20}
                    max={20}
                    onChange={(horizon) => change({ horizon })}
                  />
                  <p>
                    Turn the centre of the photo toward the matching side of your plan. Bearings run
                    clockwise from plan up.
                  </p>
                  <strong>Lighting</strong>
                  <div className="sv-light">
                    {(
                      [
                        ["day", "Day", Sun],
                        ["dusk", "Dusk", Sunset],
                        ["night", "Night", Moon],
                      ] as const
                    ).map(([light, label, Icon]) => (
                      <button
                        type="button"
                        key={light}
                        aria-pressed={v.light === light}
                        onClick={() => change({ light })}
                      >
                        <Icon />
                        {label}
                      </button>
                    ))}
                  </div>
                  <p>Lighting affects the model. The photograph keeps its original time of day.</p>
                </>
              )}
            </>
          )}
          <div hidden={tab !== "land"}>
            <Measurements value={v} change={change} task={task} dirty={setUnsent} />
          </div>
          {ready && (
            <label className="sv-check">
              <input
                type="checkbox"
                checked={v.enabled}
                onChange={(e) => change({ enabled: e.target.checked })}
              />{" "}
              Show site in 3D
            </label>
          )}
          <p>
            Device only. Excluded from backups and project copies. Visible when you capture or
            export this view. Display only, outside takeoff and collision checks.
          </p>
        </section>
      </fieldset>
      {(message || warning || pending || stale || unsent || hasUnsavedDemChanges) && (
        <div role="status">
          {pending ||
            message ||
            warning ||
            (stale
              ? "Reopen this project before saving."
              : unsent
                ? "Preview your changed measurements first."
                : "Applied to live 3D preview — click Save and apply to store on this device.")}
        </div>
      )}
      <footer>
        <button type="button" onClick={onDiscard} disabled={!!pending}>
          Cancel
        </button>
        <button
          type="button"
          onClick={onPreview}
          disabled={!!pending || !ready || unsent}
          title="Inspect the unsaved site in 3D. Open Site preview again to save."
        >
          Preview in 3D
        </button>
        <button
          type="button"
          className={`sv-primary${hasUnsavedDemChanges && !pending && !unreadable && !stale && !unsent ? " is-pulsing" : ""}`}
          data-testid="site-save-apply-btn"
          onClick={save}
          disabled={!!pending || unreadable || stale || unsent || (!ready && !saved)}
        >
          {!ready && saved ? "Clear site" : "Save and apply"}
        </button>
      </footer>
    </dialog>
  );
}
function Knob({
  name,
  value,
  min,
  max,
  step = 1,
  unit = "°",
  onChange,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (n: number) => void;
}) {
  return (
    <div className="sv-knob">
      <div>
        {name} <output>{value}{unit}</output>
      </div>
      <div>
        <button
          type="button"
          aria-label={"Decrease " + name}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}
        >
          <ChevronLeft />
        </button>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={name}
          onChange={(e) => onChange(e.target.valueAsNumber)}
        />
        <button
          type="button"
          aria-label={"Increase " + name}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, Math.round((value + step) * 100) / 100))}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
function Measurements({
  value,
  change,
  task,
  dirty,
}: {
  value: SiteBackdrop;
  change: (patch: Partial<SiteBackdrop>) => void;
  task: (label: string, op: () => Promise<void>) => Promise<void>;
  dirty: (value: boolean) => void;
}) {
  const [text, set] = useState(() => {
    try {
      return writeFeatures(readFeatures(value.measurements));
    } catch {
      return "";
    }
  });
  const [kind, choose] = useState<Feature["kind"]>("fence");
  const [fields, fill] = useState(["", "", "", "", "", ""]);
  const edited = fields.some(Boolean);
  function mark(rows: string, input: boolean) {
    let unchanged = false;
    try {
      unchanged = JSON.stringify(parseRows(rows)) === (value.measurements || "[]");
    } catch {
      /* Show details on preview. */
    }
    dirty(input || !unchanged);
  }
  function update(next: string) {
    set(next);
    mark(next, edited);
  }
  function run() {
    void task("Building surroundings", async () => {
      if (edited && fields.some((x) => x.includes(",") || x.includes("\n")))
        throw Error("Use one number per coordinate field.");
      const row = [kind, ...fields.map((x, i) => (i === 4 && kind === "building" ? "0" : x))].join(
        ",",
      );
      const features = parseRows(edited ? [text, row].join("\n") : text);
      const measurements = JSON.stringify(features);
      if (measurements.length > 65536) throw Error("Use fewer measurements.");
      let boxes: SiteBackdrop["boxes"] = [];
      if (features.length) {
        if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname))
          throw Error("Use the local X-Ray server for measured features.");
        const response = await fetch("/api/site-context", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Xray-Client": "site-context" },
          body: JSON.stringify({ features }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !validSiteBoxes(data?.boxes) || data.boxes.length < features.length)
          throw Error(data?.error || "Start the local Python engine and try again.");
        boxes = data.boxes;
      }
      change({ boxes, measurements, enabled: true });
      set(writeFeatures(features));
      fill(["", "", "", "", "", ""]);
      dirty(false);
    });
  }
  return (
    <div className="sv-measures">
      <strong>Measured features · mm</strong>
      <p>
        Use drawing coordinates. X increases to the right, Y down. Heights start at the viewer’s
        ground plane.
      </p>
      <div className="sv-light">
        {(["fence", "path", "building"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => choose(k)}>
            {k === "building" ? "Building" : k === "path" ? "Path" : "Fence"}
          </button>
        ))}
      </div>
      <p>
        {kind === "building"
          ? "Use opposite corners of a rectangular footprint."
          : "Enter the two ends of the centreline."}
      </p>
      <div className="sv-inputs">
        {[
          "X1",
          "Y1",
          "X2",
          "Y2",
          kind === "fence" ? "Thickness" : "Width",
          kind === "path" ? "Depth" : "Height",
        ].map((title, i) =>
          i === 4 && kind === "building" ? null : (
            <label key={i}>
              {title}
              <input
                type="text"
                inputMode="decimal"
                value={fields[i]}
                onChange={(e) => {
                  const copy = fields.slice();
                  copy[i] = e.target.value;
                  fill(copy);
                  mark(text, copy.some(Boolean));
                }}
              />
            </label>
          ),
        )}
      </div>
      <button className="sv-primary" type="button" onClick={run}>
        {edited ? <Plus /> : <Eye />}
        {edited ? "Add and preview" : "Preview measurements"}
      </button>
      <label>
        Measured rows
        <textarea
          aria-label="Measured rows"
          rows={5}
          spellCheck={false}
          placeholder="fence, x1, y1, x2, y2, thickness, height"
          value={text}
          onChange={(e) => update(e.target.value)}
        />
      </label>
      <p>
        One row per fence, path or building. Use 0 for building width. Edit or remove a row and
        preview again. The local Python engine receives only these measurements.
      </p>
      {value.boxes.length > 0 && <strong>{value.boxes.length} display parts</strong>}
    </div>
  );
}
