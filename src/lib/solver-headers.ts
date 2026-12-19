// Headers for calls from the web app to the Python solver. The solver refuses
// any POST without this bearer secret (solver/api/index.py::_authorized), so
// only this app can start solver jobs.
export function solverHeaders(): Record<string, string> {
  const secret = process.env.SOLVER_SHARED_SECRET ?? '';
  if (!secret) {
    throw new Error('SOLVER_SHARED_SECRET is not configured. Set the same value on the web app and the solver.');
  }
  return { 'content-type': 'application/json', authorization: `Bearer ${secret}` };
}
