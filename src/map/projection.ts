/**
 * The single projection shared by every layer (plan 10.1): the Pixi ember
 * field, the climax silhouette, and the DOM explorer markers all call this
 * same project() so they register pixel-perfectly.
 */
import { geoMercator, type GeoProjection } from "d3-geo";
import { feature } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";
import topo from "../data/geo/bangladesh.json";

type Topo = {
  type: "Topology";
  objects: { national: object; divisions: object };
};

const topology = topo as unknown as Topo;

export const national = feature(
  topology as never,
  topology.objects.national as never,
) as unknown as FeatureCollection<Geometry>;

export const divisions = feature(
  topology as never,
  topology.objects.divisions as never,
) as unknown as FeatureCollection<Geometry, { Division: string }>;

/** Fit the country into a box (with padding) and return the projection. */
export function fitProjection(width: number, height: number, padding = 24): GeoProjection {
  return geoMercator().fitExtent(
    [
      [padding, padding],
      [width - padding, height - padding],
    ],
    national as never,
  );
}

export type ProjectFn = (lng: number, lat: number) => [number, number];

export function makeProject(proj: GeoProjection): ProjectFn {
  return (lng, lat) => {
    const p = proj([lng, lat]);
    return p ? [p[0], p[1]] : [-9999, -9999];
  };
}
