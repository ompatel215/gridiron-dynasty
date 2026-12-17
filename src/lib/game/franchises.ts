// Fictional league. Cities are real; team names, colors and identities are made up.
export type Conference = "AC" | "NC";
export type Division = "East" | "North" | "South" | "West";

export interface Franchise {
  id: string; // short code
  city: string;
  name: string;
  conference: Conference;
  division: Division;
  primary: string;
  secondary: string;
}

export const CONFERENCE_NAMES: Record<Conference, string> = {
  AC: "American Conference",
  NC: "National Conference",
};

export const FRANCHISES: Franchise[] = [
  // American Conference
  { id: "BUF", city: "Buffalo", name: "Bison", conference: "AC", division: "East", primary: "#1d3f8f", secondary: "#d62e2e" },
  { id: "MIA", city: "Miami", name: "Porpoises", conference: "AC", division: "East", primary: "#0b9a9a", secondary: "#f4812a" },
  { id: "NE", city: "New England", name: "Minutemen", conference: "AC", division: "East", primary: "#0d2346", secondary: "#c8102e" },
  { id: "NYR", city: "New York", name: "Rockets", conference: "AC", division: "East", primary: "#1b5e3f", secondary: "#ffffff" },
  { id: "BAL", city: "Baltimore", name: "Crows", conference: "AC", division: "North", primary: "#2a1a5e", secondary: "#c9a227" },
  { id: "CIN", city: "Cincinnati", name: "Stripes", conference: "AC", division: "North", primary: "#f25c1e", secondary: "#111111" },
  { id: "CLE", city: "Cleveland", name: "Hounds", conference: "AC", division: "North", primary: "#4b2e1a", secondary: "#ff5a1f" },
  { id: "PIT", city: "Pittsburgh", name: "Ironmen", conference: "AC", division: "North", primary: "#111111", secondary: "#f5b800" },
  { id: "HOU", city: "Houston", name: "Wranglers", conference: "AC", division: "South", primary: "#0b1f3a", secondary: "#b3202b" },
  { id: "IND", city: "Indianapolis", name: "Stallions", conference: "AC", division: "South", primary: "#0a3d91", secondary: "#c0c0c0" },
  { id: "JAX", city: "Jacksonville", name: "Leopards", conference: "AC", division: "South", primary: "#0b6e6e", secondary: "#d4a017" },
  { id: "TEN", city: "Tennessee", name: "Goliaths", conference: "AC", division: "South", primary: "#0c2340", secondary: "#4b92db" },
  { id: "DEN", city: "Denver", name: "Mustangs", conference: "AC", division: "West", primary: "#fb4f14", secondary: "#002244" },
  { id: "KC", city: "Kansas City", name: "Sovereigns", conference: "AC", division: "West", primary: "#d71a28", secondary: "#f0b323" },
  { id: "LV", city: "Las Vegas", name: "Marauders", conference: "AC", division: "West", primary: "#1f1f1f", secondary: "#a5acaf" },
  { id: "LAV", city: "Los Angeles", name: "Volts", conference: "AC", division: "West", primary: "#0080c6", secondary: "#ffc20e" },
  // National Conference
  { id: "DAL", city: "Dallas", name: "Bullboys", conference: "NC", division: "East", primary: "#0b2a5b", secondary: "#9aa5b1" },
  { id: "NYC", city: "New York", name: "Colossus", conference: "NC", division: "East", primary: "#0b2265", secondary: "#a71930" },
  { id: "PHI", city: "Philadelphia", name: "Seagulls", conference: "NC", division: "East", primary: "#004c54", secondary: "#a5acaf" },
  { id: "WAS", city: "Washington", name: "Admirals", conference: "NC", division: "East", primary: "#5a1414", secondary: "#ffb612" },
  { id: "CHI", city: "Chicago", name: "Grizzlies", conference: "NC", division: "North", primary: "#0b162a", secondary: "#c83803" },
  { id: "DET", city: "Detroit", name: "Roar", conference: "NC", division: "North", primary: "#0076b6", secondary: "#b0b7bc" },
  { id: "GB", city: "Green Bay", name: "Shippers", conference: "NC", division: "North", primary: "#203731", secondary: "#ffb612" },
  { id: "MIN", city: "Minnesota", name: "Norsemen", conference: "NC", division: "North", primary: "#4f2683", secondary: "#ffc62f" },
  { id: "ATL", city: "Atlanta", name: "Kestrels", conference: "NC", division: "South", primary: "#a71930", secondary: "#111111" },
  { id: "CAR", city: "Carolina", name: "Pumas", conference: "NC", division: "South", primary: "#0085ca", secondary: "#101820" },
  { id: "NO", city: "New Orleans", name: "Halos", conference: "NC", division: "South", primary: "#101820", secondary: "#d3bc8d" },
  { id: "TB", city: "Tampa Bay", name: "Corsairs", conference: "NC", division: "South", primary: "#d50a0a", secondary: "#34302b" },
  { id: "ARI", city: "Arizona", name: "Redbirds", conference: "NC", division: "West", primary: "#97233f", secondary: "#ffb612" },
  { id: "LAB", city: "Los Angeles", name: "Bighorns", conference: "NC", division: "West", primary: "#003594", secondary: "#ffd100" },
  { id: "SF", city: "San Francisco", name: "Prospectors", conference: "NC", division: "West", primary: "#aa0000", secondary: "#b3995d" },
  { id: "SEA", city: "Seattle", name: "Ospreys", conference: "NC", division: "West", primary: "#002244", secondary: "#69be28" },
];

export const FRANCHISE_BY_ID = Object.fromEntries(FRANCHISES.map((f) => [f.id, f])) as Record<string, Franchise>;

export const franchiseName = (id: string) => {
  const f = FRANCHISE_BY_ID[id];
  return f ? `${f.city} ${f.name}` : id;
};

export const divisionKey = (f: Franchise) => `${f.conference} ${f.division}`;
