"use client";

// patch-photo-progress: starts the photo loader once (photos from the API show a donut with the percentage while they load)
import { useEffect } from "react";
import { installPhotoProgress } from "@/lib/photoProgress";

export default function PhotoProgress() {
  useEffect(() => { installPhotoProgress(); }, []);
  return null;
}
