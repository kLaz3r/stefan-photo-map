"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { AtlasLayout } from "@/types/photo";

type Props = {
  path: AtlasLayout["path"];
};

export function TimelineThread({ path }: Props) {
  const line = useMemo(() => {
    const points = path.map(
      (point) => new THREE.Vector3(point.x, -point.y, -1.2),
    );
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: "#c99a5b",
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      toneMapped: false,
    });

    return new THREE.Line(geometry, material);
  }, [path]);

  if (path.length < 2) return null;

  return <primitive object={line} />;
}
