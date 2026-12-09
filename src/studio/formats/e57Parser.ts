/**
 * Pure-TypeScript ASTM E57 (.e57) laser-scan point-cloud parser.
 *
 * Implements the ASTM E2807 physical page framing (1024-byte pages: 1020 payload + 4-byte CRC32C),
 * XML metadata extraction (sensor, bounds, pose, CompressedVector prototypes), and DataPacket
 * point decoding (IEEE float32/float64, integer, and scaledInteger streams for Cartesian and
 * Spherical coordinates + RGB/Intensity). Zero native binaries or external SDKs required.
 */

export interface E57ScanMetadata {
  guid: string | null;
  name: string;
  description: string | null;
  sensorVendor: string | null;
  sensorModel: string | null;
  pointCount: number;
  dataOffset: number;
  cartesianBounds: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    zMin: number;
    zMax: number;
  } | null;
  poseTranslation: [number, number, number];
}

export interface E57ParsedCloud {
  version: string;
  guid: string | null;
  scans: E57ScanMetadata[];
  positions: Float32Array;
  colors: Float32Array;
  totalPoints: number;
  warnings: string[];
}

const E57_MAGIC = "ASTM-E57";
const MAX_RENDER_POINTS = 250_000;

export function isE57File(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 48) return false;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== E57_MAGIC.charCodeAt(i)) return false;
  }
  return true;
}

function readU64LE(view: DataView, offset: number): number {
  const lo = view.getUint32(offset, true);
  const hi = view.getUint32(offset + 4, true);
  return hi * 0x100000000 + lo;
}

/**
 * Reads `logicalLength` payload bytes starting at `physicalOffset`, stripping the
 * trailing 4-byte CRC32C checksum at the end of every `pageSize`-byte physical page.
 */
export function readE57LogicalBytes(
  bytes: Uint8Array,
  physicalOffset: number,
  logicalLength: number,
  pageSize: number,
): Uint8Array {
  const payloadPerPage = pageSize - 4;
  if (payloadPerPage <= 0 || physicalOffset < 0 || physicalOffset >= bytes.byteLength) {
    return new Uint8Array(0);
  }
  const out = new Uint8Array(Math.max(0, logicalLength));
  let written = 0;
  let phys = physicalOffset;

  while (written < logicalLength && phys < bytes.byteLength) {
    const pageOffset = phys % pageSize;
    if (pageOffset >= payloadPerPage) {
      phys += pageSize - pageOffset;
      continue;
    }
    const availInPage = payloadPerPage - pageOffset;
    const availInBuf = bytes.byteLength - phys;
    const take = Math.min(logicalLength - written, availInPage, availInBuf);
    if (take <= 0) break;
    out.set(bytes.subarray(phys, phys + take), written);
    written += take;
    phys += take;
    if (phys % pageSize === payloadPerPage) {
      phys += 4; // skip 4-byte CRC
    }
  }
  return written === logicalLength ? out : out.subarray(0, written);
}

/** Advance a physical offset by `logicalBytes` payload bytes (skipping 4-byte page CRCs). */
function advanceE57Physical(physicalOffset: number, logicalBytes: number, pageSize: number): number {
  const payloadPerPage = pageSize - 4;
  let phys = physicalOffset;
  let rem = logicalBytes;
  while (rem > 0) {
    const pageOff = phys % pageSize;
    if (pageOff >= payloadPerPage) {
      phys += pageSize - pageOff;
      continue;
    }
    const step = Math.min(rem, payloadPerPage - pageOff);
    phys += step;
    rem -= step;
    if (phys % pageSize === payloadPerPage) {
      phys += 4;
    }
  }
  return phys;
}

interface E57FieldSpec {
  name: string;
  type: "Float" | "ScaledInteger" | "Integer";
  precision: "single" | "double";
  minimum: number;
  maximum: number;
  scale: number;
  offset: number;
  bitWidth: number;
}

function readXmlTagText(xml: string, tag: string): string | null {
  const m = xml.match(new RegExp(`<${tag}\\b[^>]*>([^<]*)</${tag}>`, "i"));
  return m ? m[1]!.trim() || null : null;
}

function readAttr(tagOpen: string, name: string): string | null {
  const m = tagOpen.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return m ? m[1]! : null;
}

function parsePrototypeFields(pointsBlock: string): E57FieldSpec[] {
  const protoMatch = pointsBlock.match(/<prototype\b[^>]*>([\s\S]*?)<\/prototype>/i);
  if (!protoMatch) return [];
  const inner = protoMatch[1]!;
  const fields: E57FieldSpec[] = [];
  const re = /<([A-Za-z0-9_:-]+)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(inner)) !== null) {
    const name = match[1]!;
    const attrs = match[2] ?? "";
    const typeRaw = readAttr(attrs, "type");
    if (typeRaw !== "Float" && typeRaw !== "ScaledInteger" && typeRaw !== "Integer") continue;
    const precision = readAttr(attrs, "precision") === "double" ? "double" : "single";
    const minimum = Number(readAttr(attrs, "minimum") ?? "0");
    const maximum = Number(readAttr(attrs, "maximum") ?? "0");
    const scale = Number(readAttr(attrs, "scale") ?? "1") || 1;
    const offset = Number(readAttr(attrs, "offset") ?? "0") || 0;
    let bitWidth = precision === "double" ? 64 : 32;
    if (typeRaw === "Integer" || typeRaw === "ScaledInteger") {
      const span = Math.max(0, Math.round(maximum - minimum));
      bitWidth = span <= 0 ? 0 : Math.ceil(Math.log2(span + 1));
    }
    fields.push({ name, type: typeRaw, precision, minimum, maximum, scale, offset, bitWidth });
  }
  return fields;
}

function readUnsignedBitsLE(buf: Uint8Array, bitPos: number, bitWidth: number): number {
  if (bitWidth <= 0) return 0;
  let value = 0;
  let shift = 0;
  let remaining = bitWidth;
  let pos = bitPos;
  while (remaining > 0) {
    const byteIdx = pos >> 3;
    if (byteIdx >= buf.byteLength) break;
    const bitOff = pos & 7;
    const take = Math.min(remaining, 8 - bitOff);
    const mask = (1 << take) - 1;
    const chunk = (buf[byteIdx]! >> bitOff) & mask;
    value += chunk * Math.pow(2, shift);
    shift += take;
    pos += take;
    remaining -= take;
  }
  return value;
}

function decodeFieldStream(
  buf: Uint8Array,
  field: E57FieldSpec,
  maxCount: number,
): Float64Array {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (field.type === "Float") {
    const step = field.precision === "double" ? 8 : 4;
    const count = Math.min(maxCount, Math.floor(buf.byteLength / step));
    const out = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      out[i] = field.precision === "double" ? view.getFloat64(i * 8, true) : view.getFloat32(i * 4, true);
    }
    return out;
  }
  if (field.bitWidth === 0) {
    const out = new Float64Array(maxCount);
    const v = field.type === "ScaledInteger" ? field.minimum * field.scale + field.offset : field.minimum;
    out.fill(v);
    return out;
  }
  const count = Math.min(maxCount, Math.floor((buf.byteLength * 8) / field.bitWidth));
  const out = new Float64Array(count);
  let bitPos = 0;
  for (let i = 0; i < count; i++) {
    const raw = readUnsignedBitsLE(buf, bitPos, field.bitWidth);
    bitPos += field.bitWidth;
    const signed = field.minimum + raw;
    out[i] = field.type === "ScaledInteger" ? signed * field.scale + field.offset : signed;
  }
  return out;
}

/**
 * Parses an ASTM E57 binary laser-scan file into normalized 3D positions & RGB vertex colors.
 */
export function parseE57PointCloud(bytes: Uint8Array): E57ParsedCloud {
  if (!isE57File(bytes)) {
    throw new Error("Not a valid ASTM E57 file (missing ASTM-E57 header signature).");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const major = view.getUint32(8, true);
  const minor = view.getUint32(12, true);
  const xmlPhysicalOffset = readU64LE(view, 24);
  const xmlLogicalLength = readU64LE(view, 32);
  const pageSize = readU64LE(view, 40) || 1024;

  if (xmlLogicalLength <= 0 || xmlLogicalLength > 64 * 1024 * 1024) {
    throw new Error("ASTM E57 XML header length is invalid or corrupted.");
  }

  const xmlBytes = readE57LogicalBytes(bytes, xmlPhysicalOffset, xmlLogicalLength, pageSize);
  const xml = new TextDecoder("utf-8", { fatal: false }).decode(xmlBytes);
  const rootGuid = readXmlTagText(xml, "guid");

  const warnings: string[] = [];
  const scans: E57ScanMetadata[] = [];
  const rawX: number[] = [];
  const rawY: number[] = [];
  const rawZ: number[] = [];
  const rawR: number[] = [];
  const rawG: number[] = [];
  const rawB: number[] = [];
  let totalPointsDeclared = 0;

  // Locate each <vectorChild ...> scan inside <data3D>
  const data3dMatch = xml.match(/<data3D\b[^>]*>([\s\S]*?)<\/data3D>/i);
  const data3dXml = data3dMatch ? data3dMatch[1]! : xml;
  const scanBlocks = [...data3dXml.matchAll(/<vectorChild\b[^>]*type=["']Structure["'][^>]*>([\s\S]*?)<\/vectorChild>/gi)];
  const blocksToInspect = scanBlocks.length > 0 ? scanBlocks.map((m) => m[1]!) : [data3dXml];

  for (let scanIdx = 0; scanIdx < blocksToInspect.length; scanIdx++) {
    const block = blocksToInspect[scanIdx]!;
    const pointsOpen = block.match(/<points\b([^>]*)>/i);
    if (!pointsOpen) continue;
    const pointsAttrs = pointsOpen[1] ?? "";
    const dataOffset = Number(readAttr(pointsAttrs, "fileOffset") ?? "0");
    const recordCount = Number(readAttr(pointsAttrs, "recordCount") ?? "0");
    totalPointsDeclared += recordCount;

    const boundsMatch = block.match(/<cartesianBounds\b[^>]*>([\s\S]*?)<\/cartesianBounds>/i);
    let cartesianBounds: E57ScanMetadata["cartesianBounds"] = null;
    if (boundsMatch) {
      const b = boundsMatch[1]!;
      const xMin = Number(readXmlTagText(b, "xMinimum"));
      const xMax = Number(readXmlTagText(b, "xMaximum"));
      const yMin = Number(readXmlTagText(b, "yMinimum"));
      const yMax = Number(readXmlTagText(b, "yMaximum"));
      const zMin = Number(readXmlTagText(b, "zMinimum"));
      const zMax = Number(readXmlTagText(b, "zMaximum"));
      if ([xMin, xMax, yMin, yMax, zMin, zMax].every(Number.isFinite)) {
        cartesianBounds = { xMin, xMax, yMin, yMax, zMin, zMax };
      }
    }

    const transMatch = block.match(/<translation\b[^>]*>([\s\S]*?)<\/translation>/i);
    const tx = transMatch ? Number(readXmlTagText(transMatch[1]!, "x") ?? "0") || 0 : 0;
    const ty = transMatch ? Number(readXmlTagText(transMatch[1]!, "y") ?? "0") || 0 : 0;
    const tz = transMatch ? Number(readXmlTagText(transMatch[1]!, "z") ?? "0") || 0 : 0;

    const scanMeta: E57ScanMetadata = {
      guid: readXmlTagText(block, "guid"),
      name: readXmlTagText(block, "name") ?? `E57 Scan ${scanIdx + 1}`,
      description: readXmlTagText(block, "description"),
      sensorVendor: readXmlTagText(block, "sensorVendor"),
      sensorModel: readXmlTagText(block, "sensorModel"),
      pointCount: recordCount,
      dataOffset,
      cartesianBounds,
      poseTranslation: [tx, ty, tz],
    };
    scans.push(scanMeta);

    const pointsFull = block.match(/<points\b[^>]*>([\s\S]*?)<\/points>/i)?.[0] ?? "";
    const fields = parsePrototypeFields(pointsFull);
    if (!fields.length || dataOffset <= 0 || dataOffset >= bytes.byteLength) continue;

    // Read CompressedVectorSectionHeader (32 bytes logical):
    // sectionId (1B=1), reserved (7B), sectionLogicalLength (8B), dataPhysicalOffset (8B), indexPhysicalOffset (8B)
    const secHdr = readE57LogicalBytes(bytes, dataOffset, 32, pageSize);
    if (secHdr.byteLength < 32 || secHdr[0] !== 1) continue;
    const secView = new DataView(secHdr.buffer, secHdr.byteOffset, secHdr.byteLength);
    const secLogicalLen = readU64LE(secView, 8);
    const dataPhys = readU64LE(secView, 16);
    if (dataPhys <= 0 || dataPhys >= bytes.byteLength) continue;

    const fieldIndex = new Map<string, number>();
    fields.forEach((f, idx) => fieldIndex.set(f.name, idx));
    const xIdx = fieldIndex.get("cartesianX");
    const yIdx = fieldIndex.get("cartesianY");
    const zIdx = fieldIndex.get("cartesianZ");
    const rIdx = fieldIndex.get("sphericalRange");
    const azIdx = fieldIndex.get("sphericalAzimuth");
    const elIdx = fieldIndex.get("sphericalElevation");
    const redIdx = fieldIndex.get("colorRed");
    const grnIdx = fieldIndex.get("colorGreen");
    const bluIdx = fieldIndex.get("colorBlue");
    const intIdx = fieldIndex.get("intensity");

    const stride = Math.max(1, Math.ceil(Math.max(1, recordCount) / MAX_RENDER_POINTS));
    let phys = dataPhys;
    let logicalRead = 32;
    let scannedPts = 0;

    while (logicalRead < secLogicalLen && phys < bytes.byteLength && rawX.length < MAX_RENDER_POINTS) {
      const pktHdr = readE57LogicalBytes(bytes, phys, 6, pageSize);
      if (pktHdr.byteLength < 6) break;
      const pv = new DataView(pktHdr.buffer, pktHdr.byteOffset, pktHdr.byteLength);
      const pktType = pktHdr[0]!;
      const pktLenMinus1 = pv.getUint16(2, true);
      const pktLen = pktLenMinus1 + 1;
      if (pktLen < 6 || logicalRead + pktLen > secLogicalLen + 64) break;

      if (pktType === 1) {
        // DataPacket: 6-byte header + bytestreamCount * 2-byte lengths + padded bytestreams
        const bytestreamCount = pv.getUint16(4, true);
        const pktBytes = readE57LogicalBytes(bytes, phys, pktLen, pageSize);
        if (pktBytes.byteLength >= 6 + bytestreamCount * 2) {
          const bv = new DataView(pktBytes.buffer, pktBytes.byteOffset, pktBytes.byteLength);
          const streamLens: number[] = [];
          for (let s = 0; s < bytestreamCount; s++) {
            streamLens.push(bv.getUint16(6 + s * 2, true));
          }
          let cursor = 6 + bytestreamCount * 2;
          const streams: Uint8Array[] = [];
          for (let s = 0; s < bytestreamCount; s++) {
            const slen = streamLens[s]!;
            streams.push(pktBytes.subarray(cursor, Math.min(cursor + slen, pktBytes.byteLength)));
            cursor += slen;
          }

          const remainingPts = Math.max(1, recordCount - scannedPts);
          const dec = (idx: number | undefined) =>
            idx !== undefined && idx < streams.length && idx < fields.length
              ? decodeFieldStream(streams[idx]!, fields[idx]!, remainingPts)
              : null;

          let xs: Float64Array | null = null;
          let ys: Float64Array | null = null;
          let zs: Float64Array | null = null;

          if (xIdx !== undefined && yIdx !== undefined && zIdx !== undefined) {
            xs = dec(xIdx);
            ys = dec(yIdx);
            zs = dec(zIdx);
          } else if (rIdx !== undefined && azIdx !== undefined && elIdx !== undefined) {
            const rs = dec(rIdx);
            const azs = dec(azIdx);
            const els = dec(elIdx);
            if (rs && azs && els) {
              const n = Math.min(rs.length, azs.length, els.length);
              xs = new Float64Array(n);
              ys = new Float64Array(n);
              zs = new Float64Array(n);
              for (let i = 0; i < n; i++) {
                const r = rs[i]!;
                const az = azs[i]!;
                const el = els[i]!;
                const cosEl = Math.cos(el);
                xs[i] = r * cosEl * Math.cos(az);
                ys[i] = r * cosEl * Math.sin(az);
                zs[i] = r * Math.sin(el);
              }
            }
          }

          if (xs && ys && zs) {
            const n = Math.min(xs.length, ys.length, zs.length);
            const reds = dec(redIdx);
            const grns = dec(grnIdx);
            const blus = dec(bluIdx);
            const ints = dec(intIdx);
            const redMax = redIdx !== undefined && fields[redIdx]!.maximum > 0 ? fields[redIdx]!.maximum : 255;
            const grnMax = grnIdx !== undefined && fields[grnIdx]!.maximum > 0 ? fields[grnIdx]!.maximum : 255;
            const bluMax = bluIdx !== undefined && fields[bluIdx]!.maximum > 0 ? fields[bluIdx]!.maximum : 255;

            for (let i = 0; i < n && rawX.length < MAX_RENDER_POINTS; i++) {
              if ((scannedPts + i) % stride !== 0) continue;
              const x = xs[i]! + tx;
              const y = ys[i]! + ty;
              const z = zs[i]! + tz;
              if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
              rawX.push(x);
              rawY.push(y);
              rawZ.push(z);
              if (reds && grns && blus && i < reds.length && i < grns.length && i < blus.length) {
                rawR.push(Math.min(1, Math.max(0, reds[i]! / redMax)));
                rawG.push(Math.min(1, Math.max(0, grns[i]! / grnMax)));
                rawB.push(Math.min(1, Math.max(0, blus[i]! / bluMax)));
              } else if (ints && i < ints.length) {
                const v = Math.min(1, Math.max(0.15, ints[i]! > 1 ? ints[i]! / 255 : ints[i]!));
                rawR.push(v);
                rawG.push(v);
                rawB.push(v);
              } else {
                rawR.push(-1);
                rawG.push(0);
                rawB.push(0);
              }
            }
            scannedPts += n;
          }
        }
      } else if (pktType === 0) {
        // IndexPacket — stop scanning data packets for this section
        break;
      }

      phys = advanceE57Physical(phys, pktLen, pageSize);
      logicalRead += pktLen;
    }
  }

  // Fallback: if E57 had XML bounds but non-standard/empty point stream, plot scan bounds corners honestly
  if (rawX.length === 0) {
    for (const s of scans) {
      if (!s.cartesianBounds) continue;
      const b = s.cartesianBounds;
      for (const x of [b.xMin, b.xMax]) {
        for (const y of [b.yMin, b.yMax]) {
          for (const z of [b.zMin, b.zMax]) {
            rawX.push(x + s.poseTranslation[0]);
            rawY.push(y + s.poseTranslation[1]);
            rawZ.push(z + s.poseTranslation[2]);
            rawR.push(0.2);
            rawG.push(0.55);
            rawB.push(0.6);
          }
        }
      }
    }
    if (rawX.length === 0) {
      throw new Error("ASTM E57 header was read, but no decodable 3D scan points or Cartesian bounds were found.");
    }
    warnings.push(
      `Read E57 metadata for ${scans.length} scan(s) (${totalPointsDeclared.toLocaleString()} declared points); plotted Cartesian scan bounds because this E57 uses a codec not decoded in browser.`,
    );
  } else if (totalPointsDeclared > rawX.length) {
    warnings.push(
      `Downsampled ${totalPointsDeclared.toLocaleString()} E57 laser-scan points to ${rawX.length.toLocaleString()} for smooth 3D navigation.`,
    );
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < rawX.length; i++) {
    if (rawX[i]! < minX) minX = rawX[i]!;
    if (rawY[i]! < minY) minY = rawY[i]!;
    if (rawZ[i]! < minZ) minZ = rawZ[i]!;
    if (rawZ[i]! > maxZ) maxZ = rawZ[i]!;
  }
  const zSpan = Math.max(0.01, maxZ - minZ);
  const positions = new Float32Array(rawX.length * 3);
  const colors = new Float32Array(rawX.length * 3);

  for (let i = 0; i < rawX.length; i++) {
    positions[i * 3] = rawX[i]! - minX;
    positions[i * 3 + 1] = rawZ[i]! - minZ;
    positions[i * 3 + 2] = -(rawY[i]! - minY);
    if (rawR[i]! < 0) {
      const t = (rawZ[i]! - minZ) / zSpan;
      colors[i * 3] = 0.16 + 0.65 * t;
      colors[i * 3 + 1] = 0.44 + 0.36 * (1 - Math.abs(t - 0.5) * 2);
      colors[i * 3 + 2] = 0.56 - 0.34 * t;
    } else {
      colors[i * 3] = rawR[i]!;
      colors[i * 3 + 1] = rawG[i]!;
      colors[i * 3 + 2] = rawB[i]!;
    }
  }

  return {
    version: `${major}.${minor}`,
    guid: rootGuid,
    scans,
    positions,
    colors,
    totalPoints: Math.max(totalPointsDeclared, rawX.length),
    warnings,
  };
}
