"use client";
import SelectControl from "./select-control";
import { catalogueYearGroups, originalLanguages, type ExtraFilters } from "../../lib/catalogue-filters";

const years = catalogueYearGroups();

export default function ExtraFilterFields({ value, onChange, series, genre, genres, onGenre }: {
  value: ExtraFilters;
  onChange: (next: ExtraFilters) => void;
  series: boolean;
  genre: string;
  genres: string[];
  onGenre: (genre: string) => void;
}) {
  function numberField(key: Exclude<keyof ExtraFilters, "language">, raw: string) {
    onChange({ ...value, [key]: raw ? Number(raw) : null });
  }

  return <>
    <div className="filters-pair">
      <label>Genre
        <SelectControl value={genre} data-set={genre !== "all"} onChange={e => onGenre(e.target.value)}>
          <option value="all">All genres</option>
          {genre !== "all" && !genres.includes(genre) && <option>{genre}</option>}
          {genres.map(g => <option key={g}>{g}</option>)}
        </SelectControl>
      </label>
      <label>Minimum score
        <SelectControl value={value.minRating ?? ""} data-set={!!value.minRating}
          onChange={e => numberField("minRating", e.target.value)}>
          <option value="">Any score</option>
          {[5, 6, 7, 8, 9].map(n => <option key={n} value={n}>{n}+ / 10 · 50+ votes</option>)}
        </SelectControl>
      </label>
    </div>
    <div className="filters-pair">
      {(["yearFrom", "yearTo"] as const).map(key => (
        <label key={key}>
          {key === "yearFrom" ? "From year" : "To year"}
          <SelectControl value={value[key] ?? ""} data-set={!!value[key]}
            onChange={e => numberField(key, e.target.value)}>
            <option value="">Any year</option>
            {years.map(group => (
              <optgroup key={group.label} label={group.label}>
                {group.years.map(year => (
                  <option key={year} value={year} disabled={key === "yearFrom"
                    ? !!value.yearTo && year > value.yearTo
                    : !!value.yearFrom && year < value.yearFrom}>{year}</option>
                ))}
              </optgroup>
            ))}
          </SelectControl>
        </label>
      ))}
    </div>
    {!series && <label>
      Film length
      <SelectControl value={value.runtimeMax ?? ""} data-set={!!value.runtimeMax}
        onChange={e => numberField("runtimeMax", e.target.value)}>
        <option value="">Any length</option>
        <option value="90">90 minutes or less</option>
        <option value="100">100 minutes or less</option>
        <option value="120">2 hours or less</option>
        <option value="150">2½ hours or less</option>
      </SelectControl>
    </label>}
    <label>
      Original language
      <SelectControl value={value.language} data-set={!!value.language}
        onChange={e => onChange({ ...value, language: e.target.value })}>
        <option value="">Any language</option>
        {originalLanguages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </SelectControl>
    </label>
  </>;
}
