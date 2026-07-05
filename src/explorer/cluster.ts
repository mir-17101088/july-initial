/** Grid clustering for the explorer map (Dhaka holds ~60% of deaths). */

export interface ClusterItem {
  id: string;
  x: number;
  y: number;
  fatalities: number;
}

export interface Cluster {
  x: number;
  y: number;
  count: number;
  deaths: number;
  items: ClusterItem[];
}

export function clusterize(items: ClusterItem[], cellSize: number): Cluster[] {
  const buckets = new Map<string, Cluster>();
  for (const it of items) {
    const key = `${Math.floor(it.x / cellSize)}:${Math.floor(it.y / cellSize)}`;
    let c = buckets.get(key);
    if (!c) {
      c = { x: 0, y: 0, count: 0, deaths: 0, items: [] };
      buckets.set(key, c);
    }
    c.items.push(it);
    c.count++;
    c.deaths += it.fatalities;
  }
  for (const c of buckets.values()) {
    // deaths-weighted centroid keeps heavy clusters anchored where people died
    let wsum = 0;
    for (const it of c.items) {
      const w = 1 + it.fatalities;
      c.x += it.x * w;
      c.y += it.y * w;
      wsum += w;
    }
    c.x /= wsum;
    c.y /= wsum;
  }
  return [...buckets.values()];
}
