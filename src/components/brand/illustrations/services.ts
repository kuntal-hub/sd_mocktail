import type { ServiceKey } from "@/core/service-types";
import type { Illustration } from "./event-types";

/** Service category illustrations, second set (SRV-01, AST-10). Same box and line rules as the first set. */
export const SERVICE_ILLUSTRATIONS: Record<ServiceKey, Illustration> = {
  // A brass handi on the boil.
  catering: {
    ink: [
      "M42 60Q34 104 80 106Q126 104 118 60",
      "M36 60H124M42 60V50H118V60",
      "M36 66Q24 66 24 76Q24 86 36 85M124 66Q136 66 136 76Q136 86 124 85",
    ].join(""),
    accent: ["M62 40q-7 -8 0 -15t0 -14M80 40q-7 -8 0 -15t0 -14M98 40q-7 -8 0 -15t0 -14", "M46 78Q80 88 114 78"].join(""),
  },
  // A stage arch with garlands hung across it.
  decoration: {
    ink: ["M28 106V54Q28 16 80 16Q132 16 132 54V106", "M40 106V56Q40 28 80 28Q120 28 120 56V106", "M18 106H142", "M58 106V92H102V106"].join(""),
    accent: [
      "M40 58Q60 78 80 58Q100 78 120 58",
      "M50 66v16M60 68v22M100 68v22M110 66v16",
      "M50 86l0 0M60 94l0 0M100 94l0 0M110 86l0 0M80 58l0 0M80 66l0 0M80 74l0 0",
    ].join(""),
  },
  // Festoon bulbs on two wires.
  lighting: {
    ink: [
      "M10 22Q54 52 80 32T150 22",
      "M10 62Q50 92 84 70T150 60",
      "M36 35v6M60 40v6M100 24v6M126 26v6M40 77v6M66 79v6M104 64v6M130 63v6",
    ].join(""),
    accent: [
      "M31 41h10l2 6a7 7 0 1 1 -14 0ZM55 46h10l2 6a7 7 0 1 1 -14 0ZM95 30h10l2 6a7 7 0 1 1 -14 0ZM121 32h10l2 6a7 7 0 1 1 -14 0Z",
      "M35 83h10l2 6a7 7 0 1 1 -14 0ZM61 85h10l2 6a7 7 0 1 1 -14 0ZM99 70h10l2 6a7 7 0 1 1 -14 0ZM125 69h10l2 6a7 7 0 1 1 -14 0Z",
    ].join(""),
  },
  // A camera with a strap.
  "photography-videography": {
    ink: ["M26 44H56L64 32H96L104 44H134V100H26Z", "M58 72a22 22 0 1 0 44 0a22 22 0 1 0 -44 0Z", "M34 44V38H46V44"].join(""),
    accent: ["M67 72a13 13 0 1 0 26 0a13 13 0 1 0 -26 0Z", "M120 56l0 0", "M26 52Q8 60 14 82T30 108", "M134 52Q152 60 146 82T130 108"].join(""),
  },
  // A hand mirror, a lipstick and a brush.
  "makeup-styling": {
    ink: [
      "M24 46a26 26 0 1 0 52 0a26 26 0 1 0 -52 0Z",
      "M46 72V104a4 4 0 0 0 8 0V72",
      "M92 106V78H110V106ZM95 78V64H107V78",
      "M126 106V62H134V106Q130 110 126 106Z",
    ].join(""),
    accent: ["M36 42q2 -10 13 -13", "M97 64V50Q98 42 105 38V64", "M124 62Q120 46 130 30Q140 46 136 62Z", "M50 88l0 0"].join(""),
  },
  // A tall mocktail with a citrus wheel on the rim.
  "mocktail-beverage": {
    ink: ["M54 32H106L99 106H61Z", "M57 56Q69 50 80 56T103 56", "M86 90L104 12L118 10"].join(""),
    accent: [
      "M38 30a16 16 0 1 0 32 0a16 16 0 1 0 -32 0Z",
      "M54 18V42M43.6 24L64.4 36M43.6 36L64.4 24",
      "M72 72l0 0M84 66l0 0M76 88l0 0M90 78l0 0M70 98l0 0",
    ].join(""),
  },
  // A speaker beside a turntable.
  "dj-sound": {
    ink: [
      "M22 16H68V106H22Z",
      "M29 78a16 16 0 1 0 32 0a16 16 0 1 0 -32 0Z",
      "M37 36a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z",
      "M80 58H142V106H80Z",
      "M86 82a18 18 0 1 0 36 0a18 18 0 1 0 -36 0Z",
    ].join(""),
    accent: ["M38 78a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z", "M97 82a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z", "M132 66V84L122 94", "M82 40q8 -10 0 -20M94 46q14 -16 0 -32"].join(""),
  },
  // A shamiana with chairs under it.
  "tent-furniture": {
    ink: [
      "M14 50L80 16L146 50Z",
      "M22 50V106M138 50V106",
      "M52 72V106M52 90H68V106M52 78H54",
      "M108 72V106M108 90H92V106M106 78H108",
    ].join(""),
    accent: ["M14 50q8.25 12 16.5 0q8.25 12 16.5 0q8.25 12 16.5 0q8.25 12 16.5 0q8.25 12 16.5 0q8.25 12 16.5 0q8.25 12 16.5 0q8.25 12 16.5 0", "M80 16V8L94 11L80 15"].join(""),
  },
  // A lotus over a marigold string.
  "flower-decoration": {
    ink: [
      "M80 86Q60 60 80 24Q100 60 80 86Z",
      "M80 86Q46 78 48 40Q64 46 72 58",
      "M80 86Q114 78 112 40Q96 46 88 58",
      "M80 86Q42 94 22 62Q36 56 50 62",
      "M80 86Q118 94 138 62Q124 56 110 62",
    ].join(""),
    accent: ["M18 92Q80 122 142 92", "M28 97l0 0M42 102l0 0M58 106l0 0M74 107l0 0M90 107l0 0M106 105l0 0M120 101l0 0M133 96l0 0"].join(""),
  },
  // A service bell.
  "hospitality-staff": {
    ink: ["M42 84Q42 42 80 42Q118 42 118 84Z", "M32 84H128V96H32Z", "M80 42V34M72 34H88"].join(""),
    accent: ["M80 24V12M56 30L48 20M104 30L112 20", "M54 76Q56 58 70 53"].join(""),
  },
  // A small van with a garland over the bonnet.
  transport: {
    ink: [
      "M14 92V40H98V92",
      "M98 54H124L146 74V92H137",
      "M14 92H26M50 92H101M125 92H137",
      "M26 92a12 12 0 1 0 24 0a12 12 0 1 0 -24 0Z",
      "M101 92a12 12 0 1 0 24 0a12 12 0 1 0 -24 0Z",
    ].join(""),
    accent: ["M106 62H121L133 74H106Z", "M14 52Q35 70 56 52T98 52", "M35 61l0 0M77 43l0 0M38 92l0 0M113 92l0 0"].join(""),
  },
  // A notebook and pencil: something made to your own idea.
  custom: {
    ink: ["M32 16H102V106H32Z", "M44 16V106", "M124 26L136 34L106 86L94 92L94 78Z", "M94 78L106 86"].join(""),
    accent: ["M56 36H90M56 50H90M56 64H82M56 78H76", "M38 28l0 0M38 46l0 0M38 64l0 0M38 82l0 0"].join(""),
  },
};
