"use client";
import { ChevronDown, Globe2 } from "lucide-react";
import { regions, type Region } from "../../lib/region";

export default function RegionSelect({ value, onChange, entry = false }: {
  value: Region; onChange: (value: Region) => void; entry?: boolean;
}) {
  const select = (
    <select value={value} onChange={e => onChange(e.target.value as Region)}>
      {regions.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
    </select>
  );
  return (
    <label className="region-setting">
      <span>Country / region</span>
      {entry ? <span className="entry-field"><Globe2 size={20} aria-hidden="true" />{select}<ChevronDown className="region-arrow" size={18} aria-hidden="true" /></span> : select}
      {!entry && <small>Service options and film &amp; TV availability follow this country. You can change it anytime.</small>}
    </label>
  );
}
