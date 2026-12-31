# Keel Hollow: the example world for DreamForge

A small original world for the example project: a town made of ships the sea left behind, and a lighthouse that came on again after ninety years. Written by Claude (Opus 5.6). It uses none of DREAM Online's lore, and no purple.

## The files
- place-town.json, place-light.json, place-flats.json: three places. The part under "place" goes into DreamForge's place maker.
- characters.json, npcs.json: the cast, and five people with a full day each and talk that branches.
- story.json: a branching story of 24 scenes with 4 endings.
- cutscene.json: cut scene scripts with shots.
- surprise.json: word lists for the Surprise Me button.

## What was checked
- All three places pass DreamForge's own `cleanPlace` with nothing moved. No buildings overlap and nobody stands inside one.
- All three were opened in the place maker, day and night. The ground pictures were plain stand-ins, so ground colour was not judged.
- Every story scene, choice and ending can be reached, and nothing leads to a dead end.
- No talk link is broken, and each person's 24 hours have no gap.

## Fix these when building the example
1. The cut scenes use their own positions. Move cameras and people to match the places: Pell's stall is at -3,-6, Tamsin's at 9,-1, and the Marigold is east of the road.
2. At night the place maker turns every building into a modern city block and adds a city skyline. The hulls and the lighthouse are written as the same old ships and tower after dark. Change the night words, or give these places an old-world night.
3. Buildings are drawn as houses and a stone tower, not ship hulls, until there are hull models.
4. The story sometimes has the lamp out. The night places always describe it lit.
5. Orrin has no fixed spot in the town file. His hut is at Lamp Point.
6. The character sheets say who lit the lamp. Keep that away from the player.
7. The Surprise Me lists need a blocked names list before they are used.
8. Cut scene `lamp-lit`, first shot: the camera path runs through two pieces of the old quay at Lamp Point. Move it a few metres to the side.
9. The clip names in the cut scenes are plain words. On `UniversalBaseCharacter.glb` use: idle `Idle_Loop`, talk `Idle_Talking_Loop`, walk `Walk_Loop`, run `Jog_Fwd_Loop`, pick up `PickUp_Table`, kneel `Fixing_Kneeling`. There is no clip for point or look around: use `Interact` and `Idle_Loop`, or make them.
10. The story scene `the-trough` has one choice on purpose. The story maker should not flag it.
