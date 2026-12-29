/**
 * Shared React binding. The DSH module loader supplies React through
 * factory(require); index.jsx binds it here before any module renders JSX.
 */
export let React = null;

export function setReact(next) {
  React = next;
}
