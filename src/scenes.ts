export type SceneName =
  | "Arise"
  | "Shine"
  | "Storybook"
  | "Unwind"
  | "Nighttime";

export const SCENE_IDS: ReadonlyMap<SceneName, string> = new Map([
  ["Arise", "9dc8288b-b98b-4af6-b235-2f7996e77bc2"],
  ["Shine", "3ff0476a-0f34-496e-9111-c9853de579af"],
  ["Storybook", "b7bfcbe9-48e1-4380-bb8c-46eddd25ae01"],
  ["Unwind", "b50a789d-6590-4158-a91a-3fbaa7aecf27"],
  ["Nighttime", "313a5b68-0896-4389-9959-407da2f68205"],
]);
