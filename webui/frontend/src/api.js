export async function api(path) {
  const r = await fetch(path);
  if (r.status === 401) { window.location = "/login"; throw new Error("auth"); }
  return r.json();
}
