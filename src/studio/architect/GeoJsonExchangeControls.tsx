import { useState } from "react";
import type { ArchitectProject, Point } from "./model";
import type { GeoJsonAnchor } from "./geoJsonExchange";
import { geoJsonReport } from "./exchangeReports";
import { ExchangeReportDetails } from "./ExchangeReportDetails";

export function GeoJsonExchangeControls({
  project,
  disabled,
  onExport,
  onImportFile,
}: {
  project: ArchitectProject;
  disabled: boolean;
  onExport: (anchor: GeoJsonAnchor) => void;
  onImportFile: (file: File, targetOrigin: Point) => void;
}) {
  const [longitude, setLongitude] = useState("");
  const [latitude, setLatitude] = useState("");
  const [originX, setOriginX] = useState("0");
  const [originY, setOriginY] = useState("0");
  const parsedLongitude = longitude.trim() ? Number(longitude) : Number.NaN;
  const parsedLatitude = latitude.trim() ? Number(latitude) : Number.NaN;
  const parsedOriginX = originX.trim() ? Number(originX) : Number.NaN;
  const parsedOriginY = originY.trim() ? Number(originY) : Number.NaN;
  const anchorValid =
    Number.isFinite(parsedLongitude) &&
    parsedLongitude >= -180 &&
    parsedLongitude <= 180 &&
    Number.isFinite(parsedLatitude) &&
    parsedLatitude >= -89.9 &&
    parsedLatitude <= 89.9;
  const targetOriginValid =
    Number.isFinite(parsedOriginX) &&
    Number.isFinite(parsedOriginY) &&
    Math.abs(parsedOriginX) <= 1e6 &&
    Math.abs(parsedOriginY) <= 1e6;

  return (
    <details className="arch-geojson-exchange">
      <summary>GeoJSON reference lines</summary>
      <p>
        X-Ray plans use local millimetres and have no location. This profile treats plan +X as east
        and +Y as north. Enter a known WGS84 longitude and latitude anchor for the local origin
        before export. Import accepts this anchored profile and adds its lines to the current
        design; it does not replace it.
      </p>
      <p>Only straight reference lines are exported. Polylines and splines are not exported.</p>
      <ExchangeReportDetails title="What GeoJSON export keeps and does not carry" reports={[geoJsonReport(project)]} />
      <div className="arch-geojson-anchor">
        <label>
          Anchor longitude (degrees)
          <input
            aria-label="Anchor longitude (WGS84 degrees)"
            type="number"
            min="-180"
            max="180"
            step="any"
            value={longitude}
            onChange={(event) => setLongitude(event.currentTarget.value)}
          />
        </label>
        <label>
          Anchor latitude (degrees)
          <input
            aria-label="Anchor latitude (WGS84 degrees)"
            type="number"
            min="-89.9"
            max="89.9"
            step="any"
            value={latitude}
            onChange={(event) => setLatitude(event.currentTarget.value)}
          />
        </label>
      </div>
      <p>On import, the file anchor maps to this X/Y point in the current project. Geometry is not rotated:</p>
      <div className="arch-geojson-anchor">
        <label>
          Target origin X (mm)
          <input
            aria-label="Target origin X (millimetres)"
            type="number"
            min="-1000000"
            max="1000000"
            step="any"
            value={originX}
            onChange={(event) => setOriginX(event.currentTarget.value)}
          />
        </label>
        <label>
          Target origin Y (mm)
          <input
            aria-label="Target origin Y (millimetres)"
            type="number"
            min="-1000000"
            max="1000000"
            step="any"
            value={originY}
            onChange={(event) => setOriginY(event.currentTarget.value)}
          />
        </label>
      </div>
      <div className="arch-geojson-actions">
        <button
          type="button"
          disabled={disabled || !project.lines.length || !anchorValid}
          onClick={() => onExport({ longitude: parsedLongitude, latitude: parsedLatitude })}
        >
          Export GeoJSON
        </button>
        <label className="arch-file-button">
          Import X-Ray GeoJSON
          <input
            type="file"
            accept=".geojson,.json,application/geo+json,application/json"
            hidden
            disabled={disabled || !targetOriginValid}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file && targetOriginValid) onImportFile(file, [parsedOriginX, parsedOriginY]);
            }}
          />
        </label>
      </div>
      <p className="arch-geojson-limit">
        Imports require the X-Ray profile, its explicit anchor, and use the target origin above.
        General GIS features, rotated plan axes, point clouds, LAS and E57 are not included in this
        exchange.
      </p>
    </details>
  );
}
