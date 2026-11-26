(function () {
  "use strict";

  function level(id, title, hint, layout, wishTarget = null) {
    const cols = layout[0].length;
    const rows = layout.length;
    const board = layout.flat().map((cell) => Object.freeze(
      cell === "." ? [] : cell.split("/").map((token) => {
        const [tileId, rotation = "0"] = token.split(":");
        return Object.freeze({ id: tileId, type: tileId[0], rotation: Number(rotation) });
      })
    ));
    return Object.freeze({ id, title, hint, cols, rows, board: Object.freeze(board), wishTarget });
  }

  globalThis.GardenLevels = Object.freeze([
    level(1, "第一口水", "从泉眼划过水渠，到花床松手。也可以依次点三格。", [
      [".",  ".",  "."],
      ["S1", "J1", "F1"],
      [".",  ".",  "."]
    ]),
    level(2, "石板下的小渠", "浇完一块花床，脚下可能还藏着下一条水路。", [
      ["F2",    ".",      "."],
      ["S1/J2", "J1/S2", "F1"],
      [".",     ".",      "."]
    ]),
    level(3, "两块花床抢同一条渠", "浇开两块花床。", [
      ["J1", "F1", "."],
      ["S1", "J2", "F2"],
      [".",  "S2", "."]
    ]),
    level(4, "把水弯过去", "点弯管可顺时针转动。让两个管口分别对准泉眼和花床。", [
      ["J1", "F1",   "."],
      ["S1", "K1:0", "F2"],
      [".",  "S2",   "."]
    ]),
    level(5, "两处转弯", "两块花床各有一根弯管。先看看花床在哪个管口方向。", [
      ["S1",   ".",  ".",  "."],
      ["K1:3", "F1", "F2", "K2:1"],
      [".",    ".",  ".",  "S2"]
    ]),
    level(6, "先修哪一段", "右边还有一块花床，先看看亮出的底牌能拼出哪段水路。", [
      ["J1", "F1",    ".",      "."],
      ["S1", "J2/S3", "F2/J3", "F3"],
      [".",  "S2",    ".",      "."]
    ]),
    level(7, "露出的弯管", "先把露在外面的水路接通，再看看下层管口的方向。", [
      ["S2",      ".",     ".",     "."],
      ["S1/K2:2", "J1/F2", "F1/J3", "F3"],
      [".",       ".",     "S3",    "."],
      [".",       ".",     ".",     "."]
    ]),
    level(8, "小院全开", "先找只有一条水路可用的花床，给它留着水渠。", [
      [".",  "J2",    "F2",   "."],
      ["S1", "J1/S2", "K1:3", "F3"],
      [".",  "F1",    "S3",   "."],
      [".",  ".",     ".",    "."]
    ])
  ]);

  function twinSprings(flowerUnderLeftSpring) {
    return [
      [".", "F1", "F2"],
      [flowerUnderLeftSpring ? "S1/F3" : "S1", "J1/S2", "J2"],
      ["J3", flowerUnderLeftSpring ? "S3" : "S3/F3", "."]
    ];
  }

  globalThis.GardenSideLevels = Object.freeze([
    level("twins-a", "双泉小院", "两眼泉都能浇开上方的花。看看石板下藏着什么。", twinSprings(true)),
    level("twins-b", "花床搬家了", "地下花床换了位置。刚才留下的那眼泉还合适吗？", twinSprings(false)),
    level("stone-bridge", "石桥花圃", "沿着桥边的渠看一圈，哪眼泉还得留给别处？", [
      [".", "S1", "J1", "."],
      ["F1", "S2/J2", "S3/F2", "."],
      ["F3", "F4/J3", "J4", "S4"]
    ]),
    level("return-stream", "回水廊", "中央的石渠有两层。浇开一朵花，再试一次同一段渠。", [
      [".", "S1", "."],
      ["S2", "J1/J2", "F1"],
      [".", "F2", "."]
    ]),
    level("turning-sluice", "转角石闸", "石闸上层四面通，下层只能拐弯。哪两个邻格该留给下层？", [
      [".", "S1", "."],
      ["S2", "J1/K1:0", "F1"],
      [".", "F2", "."]
    ])
  ]);

  function flowerPath(topSpring) {
    return [
      ["J1",    topSpring, "J2"],
      ["F1/S2", "J3",      "F2/S3"],
      ["J4",    "F3",      "J5"]
    ];
  }

  globalThis.GardenWishLevels = Object.freeze([
    level("wish-a", "借泉花径", "让三床花都开。花床下面也可能藏着下一眼泉。", flowerPath("S1")),
    level("wish-b", "暗泉花径", "上方泉眼下还有一眼备用泉。想赴花愿，就把萱草留到最后。", flowerPath("S1/S4"), "F1")
  ]);
})();
