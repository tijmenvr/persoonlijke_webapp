import fs from "node:fs";
const meta = JSON.parse(
  fs.readFileSync("src/data/exercises-source.meta.json", "utf8"),
);
if (!/^[a-f0-9]{40}$/.test(meta.version))
  throw Error("Verwacht een vastgelegde commit-SHA");
const base = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${meta.version}`;
const response = await fetch(`${base}/dist/exercises.json`);
if (!response.ok) throw Error(`Download mislukt: ${response.status}`);
const source = await response.json();
const compact = source.map(
  ({ id, name, primaryMuscles, equipment, category }) => {
    if (!id || !name || !Array.isArray(primaryMuscles))
      throw Error("Ongeldig bronrecord");
    return { id, name, primaryMuscles, equipment, category };
  },
);
if (
  compact.length !== meta.count ||
  new Set(compact.map((e) => e.id)).size !== compact.length
)
  throw Error("Bronversie/aantal wijkt af");
const license = await fetch(`${base}/LICENSE.md`);
if (!license.ok) throw Error("Licentie ontbreekt");
fs.writeFileSync("src/data/exercises-source.json", JSON.stringify(compact));
fs.writeFileSync("src/data/EXERCISES-LICENSE.txt", await license.text());
console.log(
  `${compact.length} oefeningen uit ${meta.version}; bestaande IDs worden bij starten herkend.`,
);
