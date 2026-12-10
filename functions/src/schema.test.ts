import test from "node:test";
import assert from "node:assert/strict";
import { preferences, snapshot, InputError } from "./schema";

test("legacy autoplay is normalized for the current client", () => {
  assert.deepEqual(preferences({ selectedGenres: ["rock"], autoplay: false }), { selectedGenres: ["rock"], autoplayEnabled: false });
});
test("sync rejects device paths and blob URLs", () => {
  const base = { preferences: { selectedGenres: [], autoplayEnabled: true }, playlists: [], tracks: [] as unknown[] };
  for (const uri of ["C:\\Music\\song.mp3", "blob:http://localhost/123"]) {
    assert.throws(() => snapshot({ ...base, tracks: [{ id: "one", source: "local", sourceUri: uri }] }), InputError);
  }
});
