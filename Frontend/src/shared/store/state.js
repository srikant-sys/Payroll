// The engine, workflow, cycle and report modules read the current data through `S`.
// StoreProvider binds S to the React state on every render, and to the working copy inside mutate(),
// so the same functions serve both rendering (read) and actions (write on the draft).
export let S = null;
export function bindState(db) { S = db; }
