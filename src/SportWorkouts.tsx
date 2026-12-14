import { useState } from "react";
import { ChevronRight, Play, Plus } from "lucide-react";
import { cardioActivities, decimal, id, number, sportOf } from "./domain";
import type { Row } from "./domain";
import { activities, block, blockName, simulation, stations } from "./sports";
import type { Block } from "./sports";
import { useStore } from "./store";
import { Delete, Field, Form, Menu, Modal, text } from "./ui";
export default function SportWorkouts({
  sport,
  onStart,
}: {
  sport: "cardio" | "hyrox";
  onStart: (r: Row<"routines">) => void;
}) {
  const { rows, save, batch } = useStore();
  const [edit, setEdit] = useState<Row<"routines"> | undefined>(),
    [steps, setSteps] = useState<Block[]>([]),
    [stationPicker, setStationPicker] = useState(false);
  const saved = rows.routines.filter((r) => sportOf(r) === sport);
  const draft = (
    name: string,
    activity?: keyof typeof activities,
    parts?: Block[],
  ): Row<"routines"> => ({
    id: id(),
    name,
    sport,
    items: [],
    ...(activity ? { activity, distanceKm: null } : {}),
    ...(parts ? { steps: parts } : {}),
  });
  function editor(r: Row<"routines">) {
    setEdit(r);
    setSteps(structuredClone(r.steps || []));
  }
  function move(i: number, delta: number) {
    const next = [...steps];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    setSteps(next);
  }
  return (
    <>
      {saved.length > 0 && (
        <section aria-label="Opgeslagen workouts" className="row-list">
          {saved.map((r) => (
            <div className="open-row" key={r.id}>
              <button className="row-main" onClick={() => onStart(r)}>
                <span>
                  <strong>{r.name}</strong>
                  <small>
                    {r.activity
                      ? activities[r.activity]
                      : `${r.steps?.length} onderdelen`}
                  </small>
                </span>
              </button>
              <button className="start-pill" onClick={() => onStart(r)}>
                <Play size={14} /> Start
              </button>
              <Menu>
                <button onClick={() => editor(r)}>Bewerken</button>
                <button
                  onClick={() =>
                    save("routines", {
                      ...r,
                      id: id(),
                      name: r.name + " (kopie)",
                    })
                  }
                >
                  Dupliceren
                </button>
                <Delete
                  onClick={() =>
                    batch([
                      ...rows.workouts
                        .filter((w) => w.routineId === r.id)
                        .map((w) => ({
                          kind: "workouts" as const,
                          id: w.id,
                          data: { ...w, routineId: null },
                        })),
                      { kind: "routines", id: r.id, data: null },
                    ])
                  }
                />
              </Menu>
            </div>
          ))}
        </section>
      )}
      {sport === "cardio" ? (
        <>
          <button className="add-row" onClick={() => editor(draft("", "run"))}>
            <Plus size={18} /> Cardioworkout opslaan
          </button>
          <h2 className="section-heading">Direct starten</h2>
          <section className="row-list">
            {cardioActivities.map((a) => (
              <button
                className="open-row row-main"
                key={a}
                onClick={() => onStart(draft(activities[a], a))}
              >
                {activities[a]}
                <span className="start-pill" aria-hidden="true">
                  <Play size={14} /> Start
                </span>
              </button>
            ))}
          </section>
        </>
      ) : (
        <>
          <div className="choice-grid hyrox-choices">
            <button
              onClick={() =>
                onStart(draft("Volledige simulatie", undefined, simulation()))
              }
            >
              <strong>Volledige simulatie</strong>
              <span>16 onderdelen</span>
              <ChevronRight size={18} />
            </button>
            <button
              aria-pressed={stationPicker}
              onClick={() => setStationPicker(!stationPicker)}
            >
              <strong>Los station</strong>
              <ChevronRight size={18} />
            </button>
            <button
              onClick={() => editor(draft("", undefined, [block("run")]))}
            >
              <strong>Eigen HYROX-workout</strong>
              <Plus size={18} />
            </button>
          </div>
          {stationPicker && (
            <section className="row-list" aria-label="HYROX-stations">
              {Object.entries(stations).map(([a, [name, target]]) => (
                <button
                  className="open-row row-main"
                  key={a}
                  onClick={() =>
                    onStart(
                      draft(name, undefined, [
                        block(a as keyof typeof stations),
                      ]),
                    )
                  }
                >
                  <span>
                    {name}
                    <small>
                      {number(target)}{" "}
                      {a === "wall_balls" ? "herhalingen" : "m"}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </section>
          )}
        </>
      )}
      {edit && (
        <Modal
          title={sport === "cardio" ? "Cardioworkout" : "HYROX-workout"}
          onClose={() => setEdit(undefined)}
        >
          <Form
            onSubmit={(f) => {
              save("routines", {
                ...edit,
                name: text(f, "name"),
                ...(sport === "cardio"
                  ? {
                      activity: text(f, "activity") as keyof typeof activities,
                      distanceKm: decimal(text(f, "distance")),
                    }
                  : { steps }),
              });
              setEdit(undefined);
            }}
          >
            <Field label="Workoutnaam">
              <input
                name="name"
                required
                maxLength={200}
                defaultValue={edit.name}
                autoFocus
              />
            </Field>
            {sport === "cardio" ? (
              <>
                <Field label="Activiteit">
                  <select name="activity" defaultValue={edit.activity}>
                    {cardioActivities.map((a) => (
                      <option key={a} value={a}>
                        {activities[a]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Afstand (km, optioneel)">
                  <input
                    name="distance"
                    inputMode="decimal"
                    defaultValue={edit.distanceKm ?? ""}
                  />
                </Field>
              </>
            ) : (
              <>
                {steps.map((b, i) => (
                  <section className="block-editor" key={b.id}>
                    <strong>
                      {i + 1}. {blockName(b)}
                    </strong>
                    <div className="two-fields">
                      <Field
                        label={
                          b.unit === "m" ? "Doel (m)" : "Doel (herhalingen)"
                        }
                      >
                        <input
                          inputMode="decimal"
                          required
                          aria-label={`Onderdeel ${i + 1} doel`}
                          value={b.target}
                          onChange={(e) =>
                            setSteps(
                              steps.map((s, j) =>
                                i === j
                                  ? {
                                      ...s,
                                      target: decimal(e.target.value) ?? 0,
                                    }
                                  : s,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label="Trainingsgewicht (kg)">
                        <input
                          inputMode="decimal"
                          aria-label={`Onderdeel ${i + 1} gewicht`}
                          value={b.weight ?? ""}
                          onChange={(e) =>
                            setSteps(
                              steps.map((s, j) =>
                                i === j
                                  ? { ...s, weight: decimal(e.target.value) }
                                  : s,
                              ),
                            )
                          }
                        />
                      </Field>
                    </div>
                    <div className="row">
                      <button
                        type="button"
                        disabled={!i}
                        aria-label={`Onderdeel ${i + 1} omhoog`}
                        onClick={() => move(i, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={i === steps.length - 1}
                        aria-label={`Onderdeel ${i + 1} omlaag`}
                        onClick={() => move(i, 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSteps(steps.filter((s) => s.id !== b.id))
                        }
                      >
                        Onderdeel weghalen
                      </button>
                    </div>
                  </section>
                ))}
                <Field label="Onderdeel toevoegen">
                  <select
                    value=""
                    onChange={(e) =>
                      setSteps([
                        ...steps,
                        block(e.target.value as Block["activity"]),
                      ])
                    }
                  >
                    <option value="" disabled>
                      Kies onderdeel
                    </option>
                    <option value="run">Hardlopen</option>
                    {Object.entries(stations).map(([a, [name]]) => (
                      <option key={a} value={a}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <button
              className="primary full"
              disabled={sport === "hyrox" && !steps.length}
            >
              Workout opslaan
            </button>
          </Form>
        </Modal>
      )}
    </>
  );
}
