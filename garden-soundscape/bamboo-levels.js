(function () {
  "use strict";

  // For each orientation, flowers lists the bed and tails lists the tube receiving the second drop.
  const node = (name, fill, dir, flowers, tails = [-1, -1]) => ({ name, fill, dir, flowers, tails });
  const flowers = ["山茶", "鸢尾", "金桂"];

  globalThis.BambooLevels = [
    {
      id: "bamboo-first",
      title: "试听一滴",
      intro: "两只竹筒都存了一滴雨。任选一道檐，听竹筒翻响，看哪朵花开。",
      flowers: flowers.slice(0, 2),
      goals: [],
      anyBloom: true,
      rain: [1, 1],
      beats: 1,
      inlets: [0, 1],
      nodes: [
        node("左筒", 1, 0, [0, 1]),
        node("右筒", 1, 1, [0, 1])
      ]
    },
    {
      id: "bamboo-store",
      title: "先存一滴",
      intro: "空筒先存一滴，第二滴才翻响。看看哪只竹筒的尾水能帮另一只蓄满。",
      flowers: flowers.slice(0, 2),
      goals: [1, 1],
      anyBloom: false,
      rain: [2, 2],
      beats: 2,
      inlets: [0, 1],
      nodes: [
        node("左筒", 0, 0, [0, 1]),
        node("右筒", 1, 1, [0, 1], [-1, 0])
      ]
    },
    {
      id: "bamboo-turn",
      title: "翻筒换向",
      intro: "竹筒每响一次，朝向就换到另一边。鸢尾要等哪只筒翻过第二次？",
      flowers: flowers.slice(0, 2),
      goals: [2, 1],
      anyBloom: false,
      rain: [3, 2],
      beats: 4,
      inlets: [0, 1],
      nodes: [
        node("左筒", 1, 0, [0, 1], [1, -1]),
        node("右筒", 0, 0, [0, 1])
      ]
    },
    {
      id: "bamboo-branch",
      title: "尾水分岔",
      intro: "左筒换向后，尾水也改道。留意从两只筒流向尾筒的水，各在第几次翻响时抵达。",
      flowers: [...flowers],
      goals: [1, 1, 1],
      anyBloom: false,
      rain: [4, 4],
      beats: 5,
      inlets: [0, 1],
      nodes: [
        node("左筒", 1, 0, [0, 2], [1, 2]),
        node("右筒", 1, 1, [2, 0], [2, -1]),
        node("尾筒", 0, 0, [1, 2])
      ]
    },
    {
      id: "bamboo-duet",
      title: "一滴双花",
      intro: "山茶和鸢尾要由同一滴雨浇开，才算合响。尾筒里的存水该留给哪一边？",
      flowers: [...flowers],
      goals: [1, 1, 1],
      anyBloom: false,
      rain: [3, 3],
      beats: 5,
      chord: [0, 1],
      inlets: [0, 1],
      nodes: [
        node("左筒", 0, 1, [0, 2], [1, 2]),
        node("右筒", 1, 1, [0, 1], [2, -1]),
        node("尾筒", 1, 1, [0, 1])
      ]
    },
    {
      id: "bamboo-trio",
      title: "满庭合响",
      intro: "让三种花随同一滴雨开出新花。先看尾筒，再想上游两只筒该怎样存水、换向。",
      flowers: [...flowers],
      goals: [2, 1, 2],
      anyBloom: false,
      rain: [5, 5],
      beats: 7,
      chord: [0, 1, 2],
      inlets: [0, 1],
      nodes: [
        node("左筒", 1, 1, [1, 2], [1, 2]),
        node("右筒", 1, 0, [2, 0], [2, -1]),
        node("尾筒", 1, 1, [0, 2])
      ]
    }
  ];
})();
