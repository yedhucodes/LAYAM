import { expect, test } from "@playwright/test";

function wav(seconds: number, frequency: number): Buffer {
  const sampleRate = 44_100;
  const samples = Math.round(sampleRate * seconds);
  const data = Buffer.alloc(44 + samples * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(sampleRate, 24);
  data.writeUInt32LE(sampleRate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index++) {
    data.writeInt16LE(Math.round(Math.sin(index * 2 * Math.PI * frequency / sampleRate) * 6000), 44 + index * 2);
  }
  return data;
}

test("a prepared local track starts without reloading at the handoff", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => document.querySelectorAll("audio").length >= 2);
  await page.evaluate(() => {
    const events: Array<{ type: string; deck: number; at: number }> = [];
    (window as Window & { __layamPlaybackEvents?: typeof events }).__layamPlaybackEvents = events;
    document.querySelectorAll("audio").forEach((element, deck) => {
      for (const type of ["loadstart", "loadeddata", "playing", "ended"]) {
        element.addEventListener(type, () => events.push({ type, deck, at: performance.now() }));
      }
    });
  });

  await page.locator('input[type="file"]').setInputFiles([
    { name: "first.wav", mimeType: "audio/wav", buffer: wav(2, 440) },
    { name: "second.wav", mimeType: "audio/wav", buffer: wav(2, 660) },
  ]);

  const getEvents = () => page.evaluate(() =>
    (window as Window & { __layamPlaybackEvents?: Array<{ type: string; deck: number; at: number }> })
      .__layamPlaybackEvents ?? []
  );
  await expect.poll(async () => (await getEvents()).filter((event) => event.type === "ended").length, {
    timeout: 15_000,
  }).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await getEvents()).filter((event) => event.type === "playing").length, {
    timeout: 5_000,
  }).toBeGreaterThanOrEqual(2);

  const events = await getEvents();
  const firstPlaying = events.find((event) => event.type === "playing")!;
  const firstEnd = events.find((event) => event.type === "ended" && event.deck === firstPlaying.deck)!;
  const secondPlaying = events.find((event) => event.type === "playing" && event.deck !== firstPlaying.deck)!;
  const secondLoaded = events.find((event) => event.type === "loadeddata" && event.deck === secondPlaying.deck)!;
  expect(secondLoaded.at).toBeLessThan(firstEnd.at);
  expect(events.some((event) => event.type === "loadstart" && event.deck === secondPlaying.deck &&
    event.at > firstEnd.at && event.at < secondPlaying.at)).toBe(false);
  expect(secondPlaying.at - firstEnd.at).toBeLessThan(100);
});
