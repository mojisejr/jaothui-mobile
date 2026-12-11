import { validMicrochip } from "@/photos/contract";

export function parentChip(value: string | null, current: string) {
  const chip = value?.trim();
  return validMicrochip(chip) && !/^0+$/.test(chip) && chip !== current.trim() ? chip : null;
}

// Both legacy registry files and operation-bound uploads are public JPEG/PNG reports.
const storage = "https://wtnqjxerhmdnqszkhbvs.supabase.co/storage/v1/object/public/slipstorage/";
const reportPath = /^(?:dna\/[\w-]+\.(?:jpe?g|png|webp)|operations\/[a-f0-9]{64}\/[a-f0-9-]{36}\/dna\.jpg)$/i;

export function chromosomeReportUrl(value: string | null) {
  const url = value?.trim();
  if (!url || !url.startsWith(storage) || /[\s\\#]/.test(url)) return null;
  return reportPath.test(url.slice(storage.length).split("?")[0]) ? url : null;
}
