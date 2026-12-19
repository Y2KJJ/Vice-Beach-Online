import { POIS, type Territory, type VehicleState } from './constants';

export interface RadarPlayerDot {
  x: number;
  z: number;
  color: string;
}

export interface RadarDrawOptions {
  canvas: HTMLCanvasElement;
  isMini: boolean;
  selfX: number;
  selfZ: number;
  selfYaw: number;
  territories: Territory[];
  vehicles: Iterable<VehicleState>;
  remotePlayers: RadarPlayerDot[];
  waypoint: { x: number; z: number } | null;
}

const ROAD_COORDS = [-240, -160, -80, 0, 80, 160, 240];

function nearestRoad(val: number): number {
  let best = ROAD_COORDS[0];
  let minD = Math.abs(val - best);
  for (const r of ROAD_COORDS) {
    const d = Math.abs(val - r);
    if (d < minD) {
      minD = d;
      best = r;
    }
  }
  return best;
}

/**
 * Computes a clean street-grid GPS route from (sx, sz) to (tx, tz)
 * following Vice Beach's road network so navigation guides you along actual streets.
 */
export function computeGpsRoute(
  sx: number,
  sz: number,
  tx: number,
  tz: number
): Array<{ x: number; z: number }> {
  const dist = Math.hypot(tx - sx, tz - sz);
  if (dist < 42) {
    return [
      { x: sx, z: sz },
      { x: tx, z: tz },
    ];
  }
  const rx1 = nearestRoad(sx);
  const rz1 = nearestRoad(sz);
  const rx2 = nearestRoad(tx);
  const rz2 = nearestRoad(tz);

  const pts: Array<{ x: number; z: number }> = [{ x: sx, z: sz }];

  // Snap smoothly onto the closest street axis first
  const dToX = Math.abs(sx - rx1);
  const dToZ = Math.abs(sz - rz1);
  if (dToX < dToZ) {
    pts.push({ x: rx1, z: sz });
    pts.push({ x: rx1, z: rz2 });
    pts.push({ x: rx2, z: rz2 });
  } else {
    pts.push({ x: sx, z: rz1 });
    pts.push({ x: rx2, z: rz1 });
    pts.push({ x: rx2, z: rz2 });
  }
  pts.push({ x: tx, z: tz });
  return pts;
}

export function getGpsSummary(
  sx: number,
  sz: number,
  waypoint: { x: number; z: number } | null
): { distanceM: number; cardinal: string; streetHint: string } | null {
  if (!waypoint) return null;
  const dx = waypoint.x - sx;
  const dz = waypoint.z - sz;
  const distanceM = Math.round(Math.hypot(dx, dz));
  if (distanceM < 8) return { distanceM, cardinal: 'HERE', streetHint: 'Arrived' };

  const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const normalized = (deg + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = dirs[Math.round(normalized / 45) % 8];

  const streetNames: Record<number, string> = {
    [-240]: 'Coral Way',
    [-160]: 'Harbor Blvd',
    [-80]: 'Vice Ave',
    0: 'Central Main',
    80: 'Bayshore Dr',
    160: 'Palm Pkwy',
    240: 'Ocean Dr',
  };
  const nr = nearestRoad(waypoint.x);
  const streetHint = streetNames[nr] || 'City Grid';
  return { distanceM, cardinal, streetHint };
}

export function drawRadarMap(opts: RadarDrawOptions) {
  const { canvas, isMini, selfX, selfZ, selfYaw, territories, vehicles, remotePlayers, waypoint } = opts;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#09111f';
  ctx.fillRect(0, 0, W, H);

  const scale = isMini ? 0.44 : Math.min(W, H) / 610;
  const cx = isMini ? W / 2 : W / 2 - 28;
  const cy = H / 2;
  const tx = (wx: number) => (isMini ? cx + (wx - selfX) * scale : cx + wx * scale);
  const tz = (wz: number) => (isMini ? cy + (wz - selfZ) * scale : cy + wz * scale);

  // City sidewalk blocks for crisp visual structure
  ctx.fillStyle = '#182438';
  for (const bx of [-200, -120, -40, 40, 120, 200]) {
    for (const bz of [-200, -120, -40, 40, 120, 200]) {
      if (bz === 40) continue; // canal
      ctx.fillRect(tx(bx - 32), tz(bz - 32), 64 * scale, 64 * scale);
    }
  }

  // Vice Palm Park (green landmark)
  ctx.fillStyle = '#14532d';
  ctx.fillRect(tx(11), tz(-69), 58 * scale, 58 * scale);

  // Ocean & beach
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(tx(295), 0, W, H);
  ctx.fillStyle = '#c9a962';
  ctx.fillRect(tx(248), 0, 48 * scale, H);
  ctx.fillStyle = '#785d3a';
  ctx.fillRect(tx(246), 0, 8 * scale, H);

  // Canal
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(tx(-450), tz(39), 900 * scale, 32 * scale);

  // Roads (asphalt ribbon + subtle center stripe)
  for (const g of ROAD_COORDS) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = isMini ? 7 : 8;
    ctx.beginPath();
    ctx.moveTo(tx(g), tz(-265));
    ctx.lineTo(tx(g), tz(265));
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tx(-265), tz(g));
    ctx.lineTo(tx(265), tz(g));
    ctx.stroke();

    if (!isMini) {
      ctx.strokeStyle = 'rgba(250,204,21,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(tx(g), tz(-260));
      ctx.lineTo(tx(g), tz(260));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tx(-260), tz(g));
      ctx.lineTo(tx(260), tz(g));
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // District labels on full map
  if (!isMini) {
    ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(148,163,184,0.62)';
    ctx.fillText('DOWNTOWN', tx(-225), tz(-215));
    ctx.fillText('ART DECO', tx(85), tz(-215));
    ctx.fillText('VICE BEACH', tx(262), tz(-140));
    ctx.fillText('LITTLE PALMS', tx(-225), tz(225));
    ctx.fillText('CORAL SUBURBS', tx(82), tz(225));
    ctx.fillText('PALM PARK', tx(17), tz(-36));
  }

  // Gang neighborhood & street territories (Claimed vs Unclaimed separated clearly)
  for (const t of territories) {
    const cxT = tx(t.x);
    const czT = tz(t.z);
    const radT = t.radius * scale;
    const claimed = Boolean(t.owner_gang_name && t.owner_color);

    ctx.save();
    if (claimed && t.owner_color) {
      // Claimed turf: bold translucent gang color fill + solid bright border
      ctx.fillStyle = `${t.owner_color}3c`;
      ctx.beginPath();
      ctx.arc(cxT, czT, radT, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = t.owner_color;
      ctx.lineWidth = isMini ? 2.2 : 2.8;
      ctx.setLineDash([]);
      ctx.stroke();

      if (!isMini) {
        const badgeText = `${t.owner_gang_name!.toUpperCase()} TURF`;
        ctx.font = 'bold 9px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(badgeText).width;
        const bx = cxT - tw / 2 - 5;
        const by = czT - 8;
        ctx.fillStyle = 'rgba(9,13,22,0.9)';
        ctx.fillRect(bx, by, tw + 10, 15);
        ctx.strokeStyle = t.owner_color;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, tw + 10, 15);
        ctx.fillStyle = t.owner_color;
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, cxT, by + 10.5);

        ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = 'rgba(241,245,249,0.78)';
        ctx.fillText(t.name, cxT, by + 24);
        ctx.textAlign = 'left';
      }
    } else {
      // Unclaimed territory: faint neutral wash + dashed slate ring
      ctx.fillStyle = 'rgba(148,163,184,0.07)';
      ctx.beginPath();
      ctx.arc(cxT, czT, radT, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.52)';
      ctx.lineWidth = isMini ? 1.2 : 1.6;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!isMini) {
        ctx.font = 'bold 8.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const label = 'UNCLAIMED';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.fillRect(cxT - tw / 2 - 4, czT - 7, tw + 8, 13);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(label, cxT, czT + 2.5);
        ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = 'rgba(148,163,184,0.7)';
        ctx.fillText(t.name, cxT, czT + 15);
        ctx.textAlign = 'left';
      }
    }
    ctx.restore();
  }

  // Road-snapped GPS route line!
  if (waypoint) {
    const route = computeGpsRoute(selfX, selfZ, waypoint.x, waypoint.z);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer glow stroke
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = isMini ? 6 : 8;
    ctx.beginPath();
    route.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(tx(p.x), tz(p.z));
      else ctx.lineTo(tx(p.x), tz(p.z));
    });
    ctx.stroke();

    // Inner bright GPS path with animated dashes
    const dashOffset = -(performance.now() * 0.025) % 16;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = isMini ? 2.5 : 3.5;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = dashOffset;
    ctx.beginPath();
    route.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(tx(p.x), tz(p.z));
      else ctx.lineTo(tx(p.x), tz(p.z));
    });
    ctx.stroke();
    ctx.restore();
  }

  // POIs with high-contrast badges
  for (const p of POIS) {
    const px = tx(p.x);
    const pz = tz(p.z);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(px, pz, isMini ? 5.2 : 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, pz, isMini ? 3.8 : 5.8, 0, Math.PI * 2);
    ctx.fill();

    if (!isMini) {
      ctx.font = 'bold 9px "Plus Jakarta Sans", sans-serif';
      const label = p.tag;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(9,13,22,0.86)';
      ctx.fillRect(px + 8, pz - 7, tw + 6, 13);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, px + 11, pz + 3);
    }
  }

  // Vehicles
  ctx.fillStyle = '#cbd5e1';
  for (const v of vehicles) {
    ctx.fillRect(tx(v.x) - 2, tz(v.z) - 2, 4, 4);
  }

  // Remote players
  for (const rp of remotePlayers) {
    ctx.fillStyle = rp.color;
    ctx.beginPath();
    ctx.arc(tx(rp.x), tz(rp.z), isMini ? 3.5 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // GPS Waypoint Destination Pin
  if (waypoint) {
    const wx = tx(waypoint.x);
    const wz = tz(waypoint.z);
    const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.2;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(wx, wz, (isMini ? 7 : 11) * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(wx, wz, isMini ? 3 : 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Self directional arrow + FOV cone
  const sx = tx(selfX);
  const sz = tz(selfZ);
  ctx.save();
  ctx.translate(sx, sz);
  ctx.rotate(-selfYaw + Math.PI);
  ctx.fillStyle = 'rgba(6,182,212,0.2)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, isMini ? 18 : 22, -Math.PI * 0.72, -Math.PI * 0.28);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#06b6d4';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5.5, 6.5);
  ctx.lineTo(0, 3.8);
  ctx.lineTo(-5.5, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
