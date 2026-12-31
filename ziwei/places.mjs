import regions from "./vendor/cn-places.mjs";

const places = regions.map(([label, longitude]) => {
  const parents = label.split(" ");
  const name = parents.pop();
  let prefixes = [""];
  for (const parent of parents) {
    const short = parent.replace(/(?:特别行政区|(?:壮族|回族|维吾尔)?自治区|自治州|地区|省|市)$/, "");
    prefixes = [...new Set(prefixes.flatMap(text => [text, text + parent, text + short]))];
  }
  return { label, longitude, name, depth: parents.length, keys: prefixes.map(prefix => prefix + name) };
});

export function searchPlaces(text) {
  const query = text.normalize("NFKC").replace(/[\s/·、,\-]+/g, "");
  if (!query) return [];
  const exact = [], cities = [], local = [], districts = [], partial = [];
  for (const place of places) {
    if (place.keys.includes(query)) exact.push(place);
    else if (place.depth < 2 && place.keys.some(key => key.startsWith(query))) cities.push(place);
    else if (place.name.startsWith(query)) local.push(place);
    else if (place.keys.some(key => key.startsWith(query))) districts.push(place);
    else if (place.name.includes(query)) partial.push(place);
  }
  return exact.concat(cities, local, districts, partial);
}
