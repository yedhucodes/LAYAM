import { describe, expect, it } from "vitest";
import { getLargeCoverArtUrl } from "./coverArt";

describe("getLargeCoverArtUrl", () => {
  it("requests a large Google album image for the player", () => {
    expect(getLargeCoverArtUrl("https://yt3.googleusercontent.com/art=w120-h120-l90-rj"))
      .toBe("https://yt3.googleusercontent.com/art=w640-h640-l90-rj");
  });

  it("leaves other image providers and unrecognized URLs unchanged", () => {
    expect(getLargeCoverArtUrl("https://i.ytimg.com/vi/abc/hqdefault.jpg"))
      .toBe("https://i.ytimg.com/vi/abc/hqdefault.jpg");
    expect(getLargeCoverArtUrl("/layam-logo.svg")).toBe("/layam-logo.svg");
  });
});
